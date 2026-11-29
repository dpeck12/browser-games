// Source-level design checks (#136). Exit code 1 on any failure.
//  1. Each game's index.html page background equals its theme's background (the canvas letterbox bars must match).
//  2. Each game's generated src/theme.ts matches what its brief derives (no hand edits, no stale type scale).
//  3. Raw hex colours in game code may not grow: the count per game must not exceed scripts/design/hex-baseline.json.
//     Colours belong in the theme. #000000 (shadows) is not counted. Lower a baseline by re-running with --update
//     after removing colours; never raise it by hand without a documented reason.
// Usage: node scripts/design/check-source.mjs [--update]
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BRIEFS } from "./briefs.mjs";
import { deriveTheme, TYPE_SCALE } from "./derive-theme.mjs";

const root = process.cwd();
const update = process.argv.includes("--update");
let failures = 0;
const fail = (msg) => { failures++; console.log("FAIL", msg); };

// 1 and 2: page background and generated theme
for (const [folder, { brief }] of Object.entries(BRIEFS)) {
  const dir = join(root, "games", folder);
  if (!existsSync(dir)) continue;
  const t = deriveTheme(brief);
  const html = join(dir, "index.html");
  if (existsSync(html)) {
    const m = readFileSync(html, "utf8").match(/html, body[^}]*?background:\s*(#[0-9a-fA-F]{3,8})/);
    if (!m) fail(`${folder}: index.html has no "html, body { background: #... }" rule`);
    else if (m[1].toLowerCase() !== t.bg.toLowerCase()) fail(`${folder}: index.html background ${m[1]} is not the theme background ${t.bg} (run apply-briefs)`);
  }
  const themeFile = join(dir, "src", "theme.ts");
  if (existsSync(themeFile)) {
    const src = readFileSync(themeFile, "utf8");
    // The brief's own scale: the shared one, or the art direction's (Pixel has smaller title, heading and button sizes).
    const sc = t.font.scale;
    const want = `scale: { title: ${sc.title}, heading: ${sc.heading}, button: ${sc.button}, body: ${sc.body}, caption: ${sc.caption}, legal: ${sc.legal} }`;
    if (sc.caption < TYPE_SCALE.caption || sc.body < TYPE_SCALE.body) fail(`${folder}: art direction type scale goes below the readable minimum (caption ${TYPE_SCALE.caption}, body ${TYPE_SCALE.body})`);
    if (!src.includes(want)) fail(`${folder}: theme.ts type scale is not ${want} (run apply-briefs)`);
    if (!src.includes(`bg: "${t.bg}"`)) fail(`${folder}: theme.ts background is not ${t.bg}, the brief's (run apply-briefs)`);
  } else fail(`${folder}: no src/theme.ts`);
}

// 3: raw hex colours
function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const HEX = /(["'`])#[0-9a-fA-F]{3,8}\1/g;
const counts = {};
for (const folder of readdirSync(join(root, "games"))) {
  const src = join(root, "games", folder, "src");
  if (!existsSync(src)) continue;
  let n = 0;
  for (const f of walk(src)) {
    if (!f.endsWith(".ts") || f.endsWith(".test.ts") || f.endsWith("theme.ts")) continue;
    for (const m of readFileSync(f, "utf8").matchAll(HEX)) if (!/^["'`]#0{3,6}["'`]$/.test(m[0])) n++;
  }
  counts[folder] = n;
}
const baselinePath = join(root, "scripts", "design", "hex-baseline.json");
if (update) {
  writeFileSync(baselinePath, JSON.stringify(counts, null, 2) + "\n");
  console.log("wrote", baselinePath);
} else {
  const base = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, "utf8")) : {};
  for (const [folder, n] of Object.entries(counts)) {
    const allowed = base[folder] ?? 0;
    if (n > allowed) fail(`${folder}: ${n} raw hex colours in game code, baseline ${allowed}. Use theme colours (or the theme's materials).`);
    else if (n < allowed) console.log(`note: ${folder} is down to ${n} raw hex colours (baseline ${allowed}); run with --update to lock it in`);
  }
}
console.log(failures === 0 ? "\nSource checks pass." : `\n${failures} problem(s).`);
process.exit(failures === 0 ? 0 : 1);
