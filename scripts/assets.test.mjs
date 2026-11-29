// Run with: node --test scripts/assets.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkAssets, fontLicenceCandidates, fontLicenceFile, globToRegExp, kindOf, matchRule, scanAssets, sizeReport } from "./assets-lib.mjs";

const manifest = {
  rules: [
    { id: "a", match: "games/x/public/sfx/*.ogg", licence: "CC0", evidence: "e" },
    { id: "b", match: "games/*/public/fonts/*.woff2", licence: "OFL", evidence: "e" },
    { id: "unused", match: "games/none/**", licence: "x", evidence: "e" },
  ],
};

test("globs: * stays in a folder, ** crosses folders", () => {
  assert.ok(globToRegExp("games/*/public/a.txt").test("games/x/public/a.txt"));
  assert.ok(!globToRegExp("games/*/a.txt").test("games/x/y/a.txt"));
  assert.ok(globToRegExp("games/**/a.txt").test("games/x/y/a.txt"));
  assert.ok(globToRegExp("a.b").test("a.b") && !globToRegExp("a.b").test("axb"));
});

test("kinds and the font licence file name", () => {
  assert.equal(kindOf("a/b.WOFF2"), "font");
  assert.equal(kindOf("a/b.ogg"), "audio");
  assert.equal(kindOf("a/b.xyz"), "other");
  assert.equal(fontLicenceFile("games/g/public/fonts/baloo-2-700.woff2"), "games/g/public/fonts/baloo-2-OFL.txt");
  assert.equal(fontLicenceFile("games/g/public/fonts/nunito-600.woff2"), "games/g/public/fonts/nunito-OFL.txt");
  // A family with several widths shares one project licence.
  assert.deepEqual(fontLicenceCandidates("g/f/barlow-semi-condensed-700.woff2"), ["g/f/barlow-semi-condensed-OFL.txt", "g/f/barlow-semi-OFL.txt", "g/f/barlow-OFL.txt"]);
});

test("checkAssets reports unmatched files, missing font licences and stale rules", () => {
  const files = [
    { path: "games/x/public/sfx/hit.ogg", game: "x", bytes: 10, kind: "audio" },
    { path: "games/x/public/fonts/nunito-600.woff2", game: "x", bytes: 10, kind: "font" },
    { path: "games/x/public/img/logo.png", game: "x", bytes: 10, kind: "image" },
  ];
  const problems = checkAssets(manifest, files, () => false);
  assert.ok(problems.some((p) => p.includes("logo.png") && p.includes("no rule")));
  assert.ok(problems.some((p) => p.includes("nunito-OFL.txt")));
  assert.ok(problems.some((p) => p.includes('"unused"')));
  assert.equal(matchRule(manifest, "games/x/public/sfx/hit.ogg").id, "a");
  assert.equal(checkAssets({ rules: [manifest.rules[0]] }, [files[0]], () => true).length, 0);
});

test("sizeReport totals and orders", () => {
  const r = sizeReport([
    { path: "a", game: "g1", bytes: 100, kind: "audio" },
    { path: "b", game: "g2", bytes: 300, kind: "font" },
    { path: "c", game: "g1", bytes: 50, kind: "audio" },
  ]);
  assert.equal(r.total, 450);
  assert.equal(r.perGame[0].game, "g2");
  assert.equal(r.perKind.find((k) => k.kind === "audio").bytes, 150);
  assert.equal(r.biggest[0].path, "b");
});

test("the real repo: every shipped asset has a rule (same check as verify tier 1)", () => {
  const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const real = JSON.parse(readFileSync(new URL("../docs/asset-manifest.json", import.meta.url), "utf8"));
  const files = scanAssets(root);
  assert.ok(files.length > 50);
  const unmatched = files.filter((f) => !matchRule(real, f.path)).map((f) => f.path);
  assert.deepEqual(unmatched, []);
});
