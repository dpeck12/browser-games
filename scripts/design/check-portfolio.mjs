// Derives a theme for every brief in briefs.mjs and checks the whole portfolio:
// contrast per theme, material colours, and how close any two games' looks are.
// Usage: node scripts/design/check-portfolio.mjs   (exit code 1 if any check fails)
import { contrast, deriveTheme, distance } from "./derive-theme.mjs";
import { BRIEFS } from "./briefs.mjs";

const themes = Object.entries(BRIEFS).map(([folder, { title, brief }]) => ({ folder, title, ...deriveTheme(brief) }));
let failures = 0;
const fail = (msg) => { failures++; console.log("FAIL", msg); };

for (const t of themes) {
  const pairs = [["text/bg", t.text, t.bg, 4.5], ["text/surface", t.text, t.surface, 4.5], ["muted/bg", t.textMuted, t.bg, 4.5], ["muted/surface", t.textMuted, t.surface, 4.5], ["onPrimary/primary", t.onPrimary, t.primary, 4.5], ["text/secondary", t.text, t.secondary, 4.5], ["accent/bg", t.accent, t.bg, 3]];
  for (const [n, f, b, min] of pairs) if (contrast(f, b) < min) fail(`${t.folder}: ${n} ${contrast(f, b).toFixed(2)} < ${min}`);
  for (let i = 0; i < t.entities.length; i++) if (contrast(t.entities[i], t.bg) < 3) fail(`${t.folder}: material ${t.entityNames[i]} below 3:1`);
  // The four materials a game uses must stay apart in `materials` too, overrides included (#136).
  const used = t.brief.materials ?? t.entityNames;
  for (let i = 0; i < used.length; i++) for (let j = i + 1; j < used.length; j++) if (distance(t.materials[used[i]], t.materials[used[j]]) < 0.07) fail(`${t.folder}: materials ${used[i]} and ${used[j]} are too close`);
  if (t.font.scale.caption < 31 || t.font.scale.legal < 31 || t.font.scale.body < 31) fail(`${t.folder}: type scale below 31 design px (14 px on a 852x393 phone)`);
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (distance(t.entities[i], t.entities[j]) < 0.07) fail(`${t.folder}: materials ${t.entityNames[i]}/${t.entityNames[j]} too close`);
}

// Two games look alike when their backgrounds AND their main buttons are close, or they share mood, mode and background family.
const near = [];
for (let i = 0; i < themes.length; i++) for (let j = i + 1; j < themes.length; j++) {
  const a = themes[i], b = themes[j];
  const db = distance(a.bg, b.bg), dp = distance(a.primary, b.primary);
  const tooSimilar = db <= 0.08 && dp <= 0.12;
  if (tooSimilar) fail(`${a.folder} vs ${b.folder}: bg ${db.toFixed(3)}, primary ${dp.toFixed(3)}`);
  near.push({ pair: `${a.folder} / ${b.folder}`, db, dp, score: Math.max(db / 0.08, dp / 0.12) });
}
near.sort((x, y) => x.score - y.score);
console.log("Closest five pairs (score 1.0 = at the limit; below 1.0 fails):");
for (const n of near.slice(0, 5)) console.log(" ", n.pair.padEnd(40), "bg", n.db.toFixed(3), "primary", n.dp.toFixed(3), "score", n.score.toFixed(2));
console.log("");
console.log("folder".padEnd(15), "setting/mood/mode/energy".padEnd(30), "bg", "      primary", " font");
for (const t of themes) console.log(t.folder.padEnd(15), `${t.brief.setting}/${t.brief.mood}/${t.brief.mode}/${t.brief.energy}`.padEnd(30), t.bg, t.primary, t.font.display.family);
console.log(failures === 0 ? `\nAll ${themes.length} pass.` : `\n${failures} problem(s).`);
process.exit(failures === 0 ? 0 : 1);
