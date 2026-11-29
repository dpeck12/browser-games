// Posts the next due items from scripts/social/queue.json to Bluesky and Mastodon.
//
//   node scripts/social/post.mjs            dry run: shows what would go out, sends nothing
//   node scripts/social/post.mjs --send     really posts (needs credentials, see docs/social-plan.md)
//   node scripts/social/post.mjs --check    validates the whole queue and exits non-zero on problems
//
// Credentials come from the environment or `.env.social.local` in the main checkout (untracked):
//   BLUESKY_HANDLE, BLUESKY_APP_PASSWORD, MASTODON_INSTANCE (e.g. https://mastodon.gamedev.place), MASTODON_TOKEN
// The sent log lives outside the repo (SOCIAL_LOG, default ~/social-log.json) so it survives worktrees.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePost, pickDue, linkFacets, blueskyCanEmbed } from "./social-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const args = new Set(process.argv.slice(2));
const send = args.has("--send");

function loadEnvFile() {
  // Worktrees sit elsewhere; the secrets file lives in the main checkout.
  const candidates = [join(repo, ".env.social.local"), "<home>/browser-games/.env.social.local"];
  for (const f of candidates) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
    }
    return;
  }
}

// release/ is untracked, so worktrees read media from the main checkout.
const MAIN = "<home>/browser-games";
const asset = (p) => (existsSync(resolve(repo, p)) ? resolve(repo, p) : resolve(MAIN, p));

const queue = JSON.parse(readFileSync(join(here, "queue.json"), "utf8"));
const logPath = process.env.SOCIAL_LOG ?? join(homedir(), "social-log.json");
const readLog = () => (existsSync(logPath) ? JSON.parse(readFileSync(logPath, "utf8")) : []);

if (args.has("--check")) {
  let bad = 0;
  const ids = new Set();
  for (const p of queue) {
    const errs = validatePost(p);
    if (ids.has(p.id)) errs.push("duplicate id");
    ids.add(p.id);
    if (p.image && !existsSync(asset(p.image))) errs.push(`image not found: ${p.image}`);
    if (errs.length) { bad++; console.log(`${p.id ?? "(no id)"}: ${errs.join("; ")}`); }
  }
  console.log(bad ? `${bad} of ${queue.length} posts have problems` : `${queue.length} posts OK`);
  process.exit(bad ? 1 : 0);
}

loadEnvFile();
const enabled = [];
if (process.env.BLUESKY_HANDLE && process.env.BLUESKY_APP_PASSWORD) enabled.push("bluesky");
if (process.env.MASTODON_INSTANCE && process.env.MASTODON_TOKEN) enabled.push("mastodon");
// A dry run shows everything that would be due even without credentials.
const platforms = send ? enabled : ["bluesky", "mastodon"];
const now = new Date().toISOString();
const due = pickDue(queue, readLog(), now, platforms);

if (!due.length) { console.log(`Nothing due (${now.slice(0, 10)}).${send && !enabled.length ? " No credentials found: no platform is enabled." : ""}`); process.exit(0); }

const mime = (p) => ({ ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" })[extname(p).toLowerCase()] ?? "application/octet-stream";

async function json(res, what) {
  if (!res.ok) throw new Error(`${what}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function postBluesky(post) {
  const base = "https://bsky.social/xrpc";
  const s = await json(await fetch(`${base}/com.atproto.server.createSession`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: process.env.BLUESKY_HANDLE, password: process.env.BLUESKY_APP_PASSWORD }) }), "bluesky login");
  const auth = { authorization: `Bearer ${s.accessJwt}` };
  const record = { $type: "app.bsky.feed.post", text: post.text, createdAt: new Date().toISOString(), langs: ["en"] };
  const facets = linkFacets(post.text);
  if (facets.length) record.facets = facets;
  if (post.image && blueskyCanEmbed(post.image)) {
    const blob = await json(await fetch(`${base}/com.atproto.repo.uploadBlob`, { method: "POST", headers: { ...auth, "content-type": mime(post.image) }, body: readFileSync(asset(post.image)) }), "bluesky upload");
    record.embed = { $type: "app.bsky.embed.images", images: [{ image: blob.blob, alt: post.alt }] };
  }
  const r = await json(await fetch(`${base}/com.atproto.repo.createRecord`, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ repo: s.did, collection: "app.bsky.feed.post", record }) }), "bluesky post");
  return `https://bsky.app/profile/${s.did}/post/${r.uri.split("/").pop()}`;
}

async function postMastodon(post) {
  const base = process.env.MASTODON_INSTANCE.replace(/\/$/, "");
  const auth = { authorization: `Bearer ${process.env.MASTODON_TOKEN}` };
  const body = { status: post.text, visibility: "public", language: "en" };
  const media = post.gif ?? post.image;
  if (media) {
    const form = new FormData();
    form.append("file", new Blob([readFileSync(asset(media))], { type: mime(media) }), media.split("/").pop());
    form.append("description", post.alt);
    const m = await json(await fetch(`${base}/api/v2/media`, { method: "POST", headers: auth, body: form }), "mastodon upload");
    body.media_ids = [m.id];
  }
  const r = await json(await fetch(`${base}/api/v1/statuses`, { method: "POST", headers: { ...auth, "content-type": "application/json", "idempotency-key": `${post.id}` }, body: JSON.stringify(body) }), "mastodon post");
  return r.url;
}

const adapters = { bluesky: postBluesky, mastodon: postMastodon };
let failed = 0;
for (const { post, platform } of due) {
  if (!send) { console.log(`[dry run] ${platform} <- ${post.id} (${post.game}): ${post.text.replace(/\n/g, " ")}${post.image ? ` [${post.image}]` : ""}`); continue; }
  try {
    const url = await adapters[platform](post);
    const log = readLog();
    log.push({ id: post.id, platform, at: new Date().toISOString(), url });
    writeFileSync(logPath, JSON.stringify(log, null, 2));
    console.log(`posted ${platform} ${post.id}: ${url}`);
  } catch (e) {
    failed++;
    console.error(`FAILED ${platform} ${post.id}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
