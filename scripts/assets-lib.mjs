// Shared logic for `npm run assets`: scan what ships in each game's public/ folder, match every file to a rule in
// docs/asset-manifest.json (who made it, which licence, where that was checked), and measure sizes.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const KINDS = { ".woff2": "font", ".ogg": "audio", ".mp3": "audio", ".wav": "audio", ".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".avif": "image", ".gif": "image", ".svg": "image", ".json": "data", ".txt": "data", ".md": "doc" };

/** Files over this many bytes are listed as worth a look in the size report. */
export const BIG_FILE = 300 * 1024;

/** Glob to RegExp: ** crosses folders, * does not, ? is one character. Paths use forward slashes. */
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      re += ".*";
      i++;
      if (glob[i + 1] === "/") i++;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

export function kindOf(path) {
  const dot = path.lastIndexOf(".");
  return KINDS[dot < 0 ? "" : path.slice(dot).toLowerCase()] ?? "other";
}

/** Everything under games/<game>/public, as { path (relative to root, forward slashes), game, bytes, kind }. */
export function scanAssets(root) {
  const out = [];
  const gamesDir = join(root, "games");
  for (const g of readdirSync(gamesDir, { withFileTypes: true })) {
    if (!g.isDirectory()) continue;
    const pub = join(gamesDir, g.name, "public");
    if (!existsSync(pub)) continue;
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else out.push({ path: relative(root, p).split(sep).join("/"), game: g.name, bytes: statSync(p).size, kind: kindOf(e.name) });
      }
    };
    walk(pub);
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** First rule whose glob matches, or null. A rule: { id, match, author, source, licence, evidence, status }. */
export function matchRule(manifest, path) {
  return manifest.rules.find((r) => (Array.isArray(r.match) ? r.match : [r.match]).some((m) => globToRegExp(m).test(path))) ?? null;
}

/** Sibling licence file a font needs: nunito-600.woff2 needs nunito-OFL.txt in the same folder. */
export function fontLicenceFile(path) {
  return fontLicenceCandidates(path)[0] ?? null;
}

/** Names that count, most specific first: barlow-semi-condensed-700.woff2 accepts barlow-semi-condensed-OFL.txt and barlow-OFL.txt (one family project). */
export function fontLicenceCandidates(path) {
  const m = /^(.*\/)([a-z0-9-]+?)-\d+\.woff2$/.exec(path);
  if (!m) return [];
  const parts = m[2].split("-");
  const out = [];
  for (let n = parts.length; n >= 1; n--) out.push(`${m[1]}${parts.slice(0, n).join("-")}-OFL.txt`);
  return out;
}

/** Problems a person must fix: unmatched files, rules with no files, fonts without their licence text, unknown status. */
export function checkAssets(manifest, files, exists) {
  const problems = [];
  const used = new Set();
  for (const f of files) {
    const rule = matchRule(manifest, f.path);
    if (!rule) {
      problems.push(`${f.path}: no rule in docs/asset-manifest.json (who made it, and under which licence?)`);
      continue;
    }
    used.add(rule.id);
    if (!rule.licence || !rule.evidence) problems.push(`${f.path}: rule "${rule.id}" has no licence or evidence`);
    if (f.kind === "font") {
      const options = fontLicenceCandidates(f.path);
      if (!options.some(exists)) problems.push(`${f.path}: licence text ${options[0] ?? "(unknown)"} is not next to it`);
    }
  }
  for (const r of manifest.rules) if (!used.has(r.id)) problems.push(`rule "${r.id}" matches no file (stale? remove it)`);
  return problems;
}

/** Totals per game and per kind, and the biggest files. */
export function sizeReport(files, top = 10) {
  const perGame = new Map();
  const perKind = new Map();
  for (const f of files) {
    const g = perGame.get(f.game) ?? { bytes: 0, files: 0 };
    g.bytes += f.bytes;
    g.files++;
    perGame.set(f.game, g);
    perKind.set(f.kind, (perKind.get(f.kind) ?? 0) + f.bytes);
  }
  return {
    perGame: [...perGame.entries()].map(([game, v]) => ({ game, ...v })).sort((a, b) => b.bytes - a.bytes),
    perKind: [...perKind.entries()].map(([kind, bytes]) => ({ kind, bytes })).sort((a, b) => b.bytes - a.bytes),
    biggest: [...files].sort((a, b) => b.bytes - a.bytes).slice(0, top),
    total: files.reduce((n, f) => n + f.bytes, 0),
  };
}

export const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

/** Markdown table of every rule with the files it covers, for docs/asset-licences.md. */
export function licenceMarkdown(manifest, files) {
  let md = "# Asset licences\n\nGenerated by `npm run assets -- --write` from `docs/asset-manifest.json`. Do not edit by hand: edit the manifest and re-run.\n\n";
  md += "Everything a game ships in its `public/` folder. Rows with status `claimed` rest on a comment in the game's code or a note in its docs, not on a licence file checked against the source; verify before relying on them for a portal that asks.\n\n";
  md += "| Assets | Files | Author | Licence | Status | Evidence |\n|---|---:|---|---|---|---|\n";
  for (const r of manifest.rules) {
    const n = files.filter((f) => matchRule(manifest, f.path) === r).length;
    md += `| ${r.id} | ${n} | ${r.author} | ${r.licence} | ${r.status} | ${r.evidence} |\n`;
  }
  return md;
}
