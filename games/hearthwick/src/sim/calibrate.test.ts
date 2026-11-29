// Tuning script, not a test: skipped unless CAL_TUNE=1 (search a goal size or move count per level for a target greedy
// clear rate), CAL_SWEEP=1 (levels 1 to 3), or CAL_REPORT=1,2,3 (greedy rate for those levels; CAL_SKILL=1 adds random).
// It writes C:/tmp/hw-*.txt. The numbers it found are in LEVEL_SPECS (src/levels.ts); levels.test.ts is the real check.
import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { LEVEL_SPECS, buildLevel, type Spec } from "../levels";
import { newLevel } from "./board";
import { greedy, playOut, random } from "./bots";

const N = Number(process.env.CAL_N ?? 60);
const RUN_TUNE = process.env.CAL_TUNE === "1";

function rate(id: number, spec: Spec, bot: typeof greedy): number {
  const def = buildLevel(id, spec);
  let w = 0;
  for (let k = 0; k < N; k++) if (playOut(newLevel(def, def.seed + k), bot, k).status === "won") w++;
  return w / N;
}

const target = (id: number): number => (id <= 3 ? 0.92 : id <= 12 ? 0.86 - (id - 4) * 0.01 : id <= 24 ? 0.76 - (id - 13) * 0.007 : id <= 32 ? 0.68 - (id - 25) * 0.007 : 0.6);

const collectOnlyOf = (spec: Spec): boolean => spec.goals.split("+").length === 1 && spec.goals.startsWith("c");

it.skipIf(!RUN_TUNE)("tune", () => {
  const out: string[] = [];
  const only = process.env.CAL_ONLY ? process.env.CAL_ONLY.split(",").map(Number) : null;
  LEVEL_SPECS.forEach((spec, i) => {
    const id = i + 1;
    if (only && !only.includes(id)) return;
    if (!only && collectOnlyOf(spec)) return;
    const collectOnly = spec.goals.split("+").length === 1 && spec.goals.startsWith("c");
    let lo = collectOnly ? 4 : 18;
    let hi = collectOnly ? 80 : 34;
    const t = target(id);
    const thawOnly = spec.goals === "t";
    if (thawOnly) { lo = 5; hi = 16; }
    const make = (v: number): Spec => (collectOnly ? { ...spec, goals: `c${v}` } : thawOnly ? { ...spec, frost: v } : { ...spec, moves: v });
    // Win rate falls as n rises (collect) and rises as moves rise.
    let best = collectOnly ? Number(spec.goals.slice(1)) : spec.goals === "t" ? (spec.frost ?? 10) : spec.moves;
    let bestGap = 9;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = rate(id, make(mid), greedy);
      const gap = Math.abs(r - t);
      if (gap < bestGap) { bestGap = gap; best = mid; }
      if (collectOnly || thawOnly ? r > t : r < t) lo = mid + 1; else hi = mid - 1;
    }
    const final = make(best);
    out.push(`L${id} ${collectOnly ? "n" : thawOnly ? "frost" : "moves"} ${best} greedy ${Math.round(rate(id, final, greedy) * 100)}% random ${Math.round(rate(id, final, random) * 100)}% (target ${Math.round(t * 100)})`);
    writeFileSync("C:/tmp/hw-cal.txt", out.join("\n"));
  });
}, 3_000_000);

it.skipIf(process.env.CAL_SWEEP !== "1")("sweep first levels", () => {
  const out: string[] = [];
  for (const id of [1, 2, 3]) {
    const spec = LEVEL_SPECS[id - 1]!;
    for (let n = 26; n <= 40; n += 2) {
      const sp = { ...spec, goals: `c${n}` };
      out.push(`L${id} n${n} greedy ${Math.round(rate(id, sp, greedy) * 100)}% random ${Math.round(rate(id, sp, random) * 100)}%`);
    }
  }
  writeFileSync("C:/tmp/hw-sweep.txt", out.join(String.fromCharCode(10)));
}, 3_000_000);

it.skipIf(!process.env.CAL_REPORT)("report", () => {
  const ids = (process.env.CAL_REPORT ?? "").split(",").filter(Boolean).map(Number);
  const out: string[] = [];
  for (const id of ids) out.push(`L${id} greedy ${Math.round(rate(id, LEVEL_SPECS[id - 1]!, greedy) * 100)}%`);
  if (process.env.CAL_SKILL === "1") {
    out.push(`L1 random ${Math.round(rate(1, LEVEL_SPECS[0]!, random) * 100)}% greedy ${Math.round(rate(1, LEVEL_SPECS[0]!, greedy) * 100)}%`);
    out.push(`L12 random ${Math.round(rate(12, LEVEL_SPECS[11]!, random) * 100)}% greedy ${Math.round(rate(12, LEVEL_SPECS[11]!, greedy) * 100)}%`);
  }
  writeFileSync("C:/tmp/hw-report.txt", out.join(String.fromCharCode(10)));
}, 3_000_000);
