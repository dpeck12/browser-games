// Run with: node --test scripts/new-game.test.mjs
// The end-to-end proof (a scaffolded game typechecks, builds and passes the shared e2e) is in docs/testing-strategy.md.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { addBrief, addDevScript, gameFiles, scaffold, titleFromFolder, validFolder } from "./new-game.mjs";

test("folder names", () => {
  assert.equal(validFolder("tap-tempo"), true);
  assert.equal(validFolder("tempo"), true);
  for (const bad of ["Tap-Tempo", "tap_tempo", "-x", "x-", "1game", "a--b", "", undefined, "../x"]) assert.equal(validFolder(bad), false, String(bad));
  assert.equal(titleFromFolder("tap-tempo"), "Tap Tempo");
});

test("addBrief inserts before the closing brace and keeps line endings", () => {
  const src = 'export const BRIEFS = {\r\n  "a": { title: "A", brief: {} },\r\n};\r\n';
  const out = addBrief(src, "tap-tempo", "Tap Tempo");
  assert.match(out, /"tap-tempo": \{ title: "Tap Tempo"/);
  assert.ok(out.endsWith("};\r\n"));
  assert.ok(!out.replace(/\r\n/g, "").includes("\n"), "no bare LF added to a CRLF file");
  assert.throws(() => addBrief(out, "tap-tempo", "x"), /already has/);
});

test("addDevScript goes after the last dev: script", () => {
  const src = '{\n  "scripts": {\n    "dev:a": "x",\n    "dev:b": "y",\n    "build": "z"\n  }\n}\n';
  const out = addDevScript(src, "tap-tempo");
  const lines = out.split("\n");
  assert.equal(lines.findIndex((l) => l.includes("dev:tap-tempo")), lines.findIndex((l) => l.includes("dev:b")) + 1);
  JSON.parse(out);
  assert.throws(() => addDevScript(out, "tap-tempo"), /already has/);
});

test("the generated files name the game and avoid raw colours and Math.random", () => {
  const files = Object.fromEntries(gameFiles("tap-tempo", "Tap Tempo"));
  assert.ok(files["src/main.ts"].includes('id: "tap-tempo"'));
  assert.ok(files["index.html"].includes("<title>Tap Tempo</title>"));
  assert.equal(JSON.parse(files["package.json"]).name, "@bg/tap-tempo");
  for (const [name, text] of Object.entries(files)) {
    if (name.startsWith("src/")) {
      assert.ok(!/Math\.random/.test(text), name);
      assert.ok(!/#[0-9a-fA-F]{6}\b/.test(text), name + " has a raw hex colour");
    }
  }
});

test("scaffold writes everything, edits the two shared files, and refuses to overwrite", () => {
  const dir = mkdtempSync(join(tmpdir(), "bg-newgame-test-"));
  try {
    mkdirSync(join(dir, "scripts", "design"), { recursive: true });
    mkdirSync(join(dir, "docs", "design-docs"), { recursive: true });
    writeFileSync(join(dir, "scripts", "design", "briefs.mjs"), "export const BRIEFS = {\n};\n");
    writeFileSync(join(dir, "package.json"), '{\n  "scripts": {\n    "dev:a": "x"\n  }\n}\n');
    writeFileSync(join(dir, "docs", "design-docs", "_template.md"), "# <Game title> design doc\n\n- **Folder:** `games/<folder>`\n");
    const r = scaffold("tap-tempo", "Tap Tempo", { dir, runApplyBriefs: false });
    for (const rel of ["package.json", "vite.config.ts", "index.html", "src/main.ts", "src/play.ts", "src/sim/run.ts", "src/sim/run.test.ts"]) assert.ok(existsSync(join(r.gameDir, rel)), rel);
    assert.match(readFileSync(r.designDoc, "utf8"), /^# Tap Tempo design doc[\s\S]*games\/tap-tempo/);
    assert.match(readFileSync(join(dir, "scripts", "design", "briefs.mjs"), "utf8"), /"tap-tempo"/);
    assert.match(readFileSync(join(dir, "package.json"), "utf8"), /"dev:tap-tempo"/);
    assert.throws(() => scaffold("tap-tempo", "Tap Tempo", { dir, runApplyBriefs: false }), /already exists/);
    assert.throws(() => scaffold("Bad Name", "x", { dir, runApplyBriefs: false }), /Folder must be/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
