// Suggests the smallest hueShift / actionShift for each game so that no two games look alike.
// Games are placed in file order; each is tried with no shift first, then increasing shifts.
// Usage: node scripts/design/tune-briefs.mjs   (prints suggested brief lines; does not write files)
import { BRIEFS } from "./briefs.mjs";
import { contrast, deriveTheme, distance } from "./derive-theme.mjs";

const LIMIT_SEED = 60; // keep the background hue near what the setting means
const SHIFTS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 90, -90, 120, -120, 150, 180];
const similar = (a, b) => distance(a.bg, b.bg) <= 0.08 && distance(a.primary, b.primary) <= 0.12;
const ok = (t) => contrast(t.text, t.bg) >= 4.5 && contrast(t.onPrimary, t.primary) >= 4.5 && contrast(t.accent, t.bg) >= 3;

const placed = [];
for (const [folder, { title, brief }] of Object.entries(BRIEFS)) {
  let best = null;
  for (const a of SHIFTS) for (const s of SHIFTS) {
    if (Math.abs(s) > LIMIT_SEED) continue;
    const cost = Math.abs(a) * 0.5 + Math.abs(s);
    if (best && cost >= best.cost) continue;
    const t = deriveTheme({ ...brief, hueShift: s, actionShift: a });
    if (ok(t) && placed.every((p) => !similar(t, p.t))) best = { cost, s, a, t };
  }
  if (!best) { console.log(folder.padEnd(15), "NO SOLUTION within limits; change setting, mood or mode"); continue; }
  placed.push({ folder, t: best.t });
  console.log(folder.padEnd(15), `hueShift ${best.s}, actionShift ${best.a}`.padEnd(32), best.t.bg, best.t.primary);
}
