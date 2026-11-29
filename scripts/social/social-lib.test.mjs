// Run with: node --test scripts/social/social-lib.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { validatePost, pickDue, linkFacets, blueskyCanEmbed, textLength } from "./social-lib.mjs";

const ok = { id: "a", game: "G", text: "hi https://x.io/a", platforms: ["bluesky", "mastodon"], after: "2026-12-01", image: "i.png", alt: "alt" };

test("valid post has no problems", () => assert.deepEqual(validatePost(ok), []));
test("over-long text fails for bluesky only when it targets bluesky", () => {
  const long = "x".repeat(350);
  assert.match(validatePost({ ...ok, text: long }).join(), /bluesky: 350 > 300/);
  assert.deepEqual(validatePost({ ...ok, text: long, platforms: ["mastodon"] }), []);
});
test("image needs alt text, bad date and unknown platform are reported", () => {
  assert.match(validatePost({ ...ok, alt: "" }).join(), /alt text/);
  assert.match(validatePost({ ...ok, after: "soon" }).join(), /after/);
  assert.match(validatePost({ ...ok, platforms: ["myspace"] }).join(), /unknown platform/);
});
test("pickDue skips future, already sent, and invalid posts", () => {
  const q = [ok, { ...ok, id: "future", after: "2027-01-01" }, { ...ok, id: "bad", text: "" }];
  const due = pickDue(q, [{ id: "a", platform: "mastodon", at: "2026-11-30T09:00:00Z" }], "2026-12-02T09:00:00Z");
  assert.deepEqual(due.map((d) => `${d.post.id}:${d.platform}`), ["a:bluesky"]);
});
test("pickDue sends at most one post per platform per day", () => {
  const q = [ok, { ...ok, id: "b" }];
  const due = pickDue(q, [], "2026-12-02T09:00:00Z");
  assert.deepEqual(due.map((d) => `${d.post.id}:${d.platform}`), ["a:bluesky", "a:mastodon"]);
  const next = pickDue(q, [{ id: "a", platform: "bluesky", at: "2026-12-02T09:00:00Z" }], "2026-12-02T18:00:00Z", ["bluesky"]);
  assert.deepEqual(next, []);
});
test("link facets use byte offsets (emoji before the link)", () => {
  const t = "🚀 go https://a.io/x ok";
  const [f] = linkFacets(t);
  const bytes = new TextEncoder().encode(t);
  assert.equal(new TextDecoder().decode(bytes.slice(f.index.byteStart, f.index.byteEnd)), "https://a.io/x");
});
test("bluesky embeds images but not gifs; grapheme length counts emoji once", () => {
  assert.equal(blueskyCanEmbed("a.PNG"), true);
  assert.equal(blueskyCanEmbed("a.gif"), false);
  assert.equal(textLength("👍🏽"), 1);
});
