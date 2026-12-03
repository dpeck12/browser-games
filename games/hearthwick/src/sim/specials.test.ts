import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEVELS } from "../levels";
import { BELL, COLS, HEARTH, ROPE_COL, ROPE_ROW, ROWS, applySwap, findRuns, idx, newLevel, xOf, yOf, type Bonus, type State } from "./board";
import { BOTS, greedy, playOut, playRecorded, plain, random, smart } from "./bots";

/** A 7 x 7 board with no run of three: kind (x + 2y) mod 4. Bonus tiles are put on top. */
function board(bonuses: Array<[number, number, Bonus]>): State {
  const s = newLevel(LEVELS[0]!);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) s.kind[idx(x, y)] = (x + 2 * y) % 4;
  s.bonus.fill(0);
  for (const [x, y, b] of bonuses) s.bonus[idx(x, y)] = b;
  expect(findRuns(s)).toEqual([]);
  return s;
}

const cellsOf = (pred: (x: number, y: number) => boolean): number[] => {
  const out: number[] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (pred(x, y)) out.push(idx(x, y));
  return out;
};

describe("two bonus tiles swapped together", () => {
  it("rope and rope clear a cross through the swap", () => {
    const s = board([[2, 3, ROPE_ROW], [3, 3, ROPE_COL]]);
    const r = applySwap(s, idx(2, 3), idx(3, 3));
    expect(r.valid).toBe(true);
    expect(r.steps[0]!.combo).toBe("Cross blast");
    expect(r.delta.combos).toBe(1);
    const cross = cellsOf((x, y) => x === 2 || y === 3 || x === 3);
    for (const c of cross) expect(r.steps[0]!.cleared).toContain(c);
  });

  it("rope and bell clear a band three rows and three columns wide", () => {
    const s = board([[2, 3, ROPE_ROW], [3, 3, BELL]]);
    const r = applySwap(s, idx(2, 3), idx(3, 3));
    expect(r.steps[0]!.combo).toBe("Triple band");
    const band = cellsOf((x, y) => Math.abs(x - xOf(idx(3, 3))) <= 1 || Math.abs(y - yOf(idx(3, 3))) <= 1);
    for (const c of band) expect(r.steps[0]!.cleared).toContain(c);
    expect(r.steps[0]!.cleared.length).toBeGreaterThanOrEqual(band.length);
  });

  it("bell and bell clear a 5 x 5 block", () => {
    const s = board([[2, 3, BELL], [3, 3, BELL]]);
    const r = applySwap(s, idx(2, 3), idx(3, 3));
    expect(r.steps[0]!.combo).toBe("Big blast");
    for (const c of cellsOf((x, y) => Math.abs(x - 3) <= 2 && Math.abs(y - 3) <= 2)) expect(r.steps[0]!.cleared).toContain(c);
  });

  it("a hearth swapped with a rope turns every tile of that colour into ropes that all go off", () => {
    const s = board([[2, 3, HEARTH], [3, 3, ROPE_ROW]]);
    const kind = s.kind[idx(3, 3)]!;
    const ofKind = cellsOf((_x, _y) => false);
    for (let i = 0; i < s.kind.length; i++) if (s.kind[i] === kind) ofKind.push(i);
    const r = applySwap(s, idx(2, 3), idx(3, 3));
    expect(r.steps[0]!.combo).toBe("Colour storm");
    // Every tile of the colour fired, so the step cleared far more than the colour alone.
    expect(r.steps[0]!.cleared.length).toBeGreaterThan(ofKind.length * 1.5);
    expect(r.steps[0]!.fired.length).toBeGreaterThan(5);
  });

  it("two hearths clear the board, and a bonus swapped with a plain tile is not a combo", () => {
    const s = board([[2, 3, HEARTH], [3, 3, HEARTH]]);
    const r = applySwap(s, idx(2, 3), idx(3, 3));
    expect(r.steps[0]!.combo).toBe("Clean sweep");
    const t = board([[2, 3, ROPE_ROW]]);
    const r2 = applySwap(t, idx(2, 3), idx(3, 3));
    expect(r2.valid).toBe(true);
    expect(r2.steps[0]!.combo).toBe("");
    expect(r2.delta.combos).toBe(0);
  });

  it("level 12 teaches it: the planted rope and bell, side by side, make the band when swapped", () => {
    const def = LEVELS[11]!;
    expect(def.plant).toBe("combo");
    const s = newLevel(def);
    expect(s.bonus[idx(2, 5)]).toBe(ROPE_ROW);
    expect(s.bonus[idx(3, 5)]).toBe(BELL);
    const r = applySwap(s, idx(2, 5), idx(3, 5));
    expect(r.valid).toBe(true);
    expect(r.steps[0]!.combo).toBe("Triple band");
  });
});

// Report, not a test: HW_REPORT=1 writes win rates of every bot on every level, and the specials they make, to C:/tmp/hw-specials.txt.
it.skipIf(process.env.HW_REPORT !== "1")("report: bots on all 36 levels", () => {
  const SEEDS_ALL = Number(process.env.HW_N ?? 100);
  const rows: string[] = ["level  random  plain  greedy  smart  | plain made/fired  smart made/fired/combos  | smart moves left (won)"];
  const tot = { random: 0, plain: 0, greedy: 0, smart: 0, runs: 0 };
  for (let id = 1; id <= 36; id++) {
    const def = LEVELS[id - 1]!;
    const w = { random: 0, plain: 0, greedy: 0, smart: 0 };
    const spec = { plainMade: 0, plainFired: 0, smartMade: 0, smartFired: 0, smartCombos: 0, left: 0, smartWon: 0 };
    for (let k = 0; k < SEEDS_ALL; k++) {
      const seed = def.seed + k;
      if (playOut(newLevel(def, seed), random, k).status === "won") w.random++;
      if (playOut(newLevel(def, seed), greedy, k).status === "won") w.greedy++;
      for (const [name, bot] of [["plain", plain], ["smart", smart]] as const) {
        const { state, moves } = playRecorded(newLevel(def, seed), bot, k);
        if (state.status === "won") {
          w[name]++;
          if (name === "smart") {
            spec.left += state.movesLeft;
            spec.smartWon++;
          }
        }
        for (const m of moves) for (const st of m.steps) {
          if (name === "plain") {
            spec.plainMade += st.made.length;
            spec.plainFired += st.fired.length;
          } else {
            spec.smartMade += st.made.length;
            spec.smartFired += st.fired.length;
          }
        }
        if (name === "smart") for (const m of moves) spec.smartCombos += m.delta.combos;
      }
    }
    for (const key of ["random", "plain", "greedy", "smart"] as const) tot[key] += w[key];
    tot.runs += SEEDS_ALL;
    const p = (n: number): string => String(Math.round((n / SEEDS_ALL) * 100)).padStart(4);
    const per = (n: number): string => (n / SEEDS_ALL).toFixed(1);
    rows.push(`L${String(id).padStart(2)}  ${p(w.random)}  ${p(w.plain)}  ${p(w.greedy)}  ${p(w.smart)}   | ${per(spec.plainMade)}/${per(spec.plainFired)}  ${per(spec.smartMade)}/${per(spec.smartFired)}/${per(spec.smartCombos)}  | ${spec.smartWon ? (spec.left / spec.smartWon).toFixed(1) : "-"}`);
  }
  const pc = (n: number): string => `${((n / tot.runs) * 100).toFixed(1)}%`;
  rows.push(`ALL    random ${pc(tot.random)}  plain ${pc(tot.plain)}  greedy ${pc(tot.greedy)}  smart ${pc(tot.smart)}  (${tot.runs} runs each)`);
  writeFileSync("C:/tmp/hw-specials.txt", rows.join("\n"));
}, 3_000_000);

describe("specials are made and used, and a bot that uses them does better", () => {
  const LEVEL_SAMPLE = [4, 8, 12, 16, 20, 24, 28, 32, 36];
  const SEEDS = 40;

  function sweep(bot: typeof plain): { won: number; runs: number; made: number; fired: number; combos: number; movesLeft: number } {
    const out = { won: 0, runs: 0, made: 0, fired: 0, combos: 0, movesLeft: 0 };
    for (const id of LEVEL_SAMPLE) {
      const def = LEVELS[id - 1]!;
      for (let k = 0; k < SEEDS; k++) {
        const { state, moves } = playRecorded(newLevel(def, def.seed + k), bot, k);
        out.runs++;
        if (state.status === "won") {
          out.won++;
          out.movesLeft += state.movesLeft;
        }
        for (const m of moves) {
          out.combos += m.delta.combos;
          for (const st of m.steps) {
            out.made += st.made.length;
            out.fired += st.fired.length;
          }
        }
      }
    }
    return out;
  }

  const plainRes = sweep(plain);
  const smartRes = sweep(smart);

  it("both bots create and fire bonus tiles on real levels", () => {
    expect(plainRes.made).toBeGreaterThan(0);
    expect(smartRes.made).toBeGreaterThan(0);
    expect(smartRes.fired).toBeGreaterThan(0);
  });

  it("the smart bot makes more bonus tiles than the plain one", () => {
    expect(smartRes.made).toBeGreaterThan(plainRes.made);
  });

  it("the smart bot clears levels more often than the plain one, over nine levels of every kind", () => {
    const plainRate = plainRes.won / plainRes.runs;
    const smartRate = smartRes.won / smartRes.runs;
    expect(smartRate, `smart ${smartRate} plain ${plainRate}`).toBeGreaterThanOrEqual(plainRate + 0.03);
  });

  it("every bot kind still finishes a level", () => {
    for (const bot of Object.values(BOTS)) {
      const { state } = playRecorded(newLevel(LEVELS[14]!), bot, 3);
      expect(state.status === "won" || state.status === "lost").toBe(true);
    }
  });
});
