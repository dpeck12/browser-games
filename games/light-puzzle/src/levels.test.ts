import { describeRamp, rampReport } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { TUNING, initialBoard, isSolved } from "./sim/board";
import { replay, solve } from "./sim/solver";

describe("levels", () => {
  it("has 40 levels with unique ids", () => {
    expect(LEVELS).toHaveLength(40);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  });

  it("never starts solved", () => {
    for (const lv of LEVELS) expect(isSolved(lv, initialBoard(lv)), lv.id).toBe(false);
  });

  describe.each(LEVELS.map((l, i) => [i + 1, l] as const))("level %i", (_n, lv) => {
    it(`${lv.name} is solvable in exactly par (${lv.par}) moves`, () => {
      const r = solve(lv);
      expect(r.solvable, `${lv.id} has no solution`).toBe(true);
      expect(r.minMoves, `${lv.id} par`).toBe(lv.par);
      // The solver's own path must solve the level when replayed.
      expect(isSolved(lv, replay(lv, r.path))).toBe(true);
    });
  });

  it(`starts gently: the first ${TUNING.easyLevels} levels take at most ${TUNING.easyMaxMoves} moves and have no loose tiles`, () => {
    for (const lv of LEVELS.slice(0, TUNING.easyLevels)) {
      expect(lv.par, lv.id).toBeLessThanOrEqual(TUNING.easyMaxMoves);
      expect(lv.pieces.some((p) => p.mobility === "loose"), lv.id).toBe(false);
    }
  });

  // Tuning aid: LEVEL_REPORT=1 npx vitest run games/light-puzzle/src/levels.test.ts
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  it.runIf(env?.LEVEL_REPORT)("prints a difficulty report", () => {
    console.table(
      LEVELS.map((lv) => {
        const r = solve(lv);
        return { id: lv.id, par: lv.par, minMoves: r.minMoves, states: r.states, branching: +r.branching.toFixed(1) };
      }),
    );
  });
});

describe("levels 21-40", () => {
  const late = LEVELS.slice(20);
  it("are hard but short: proved par 4 to 10, at most 3 loose tiles, solver search small enough for the in-game hint", () => {
    for (const lv of late) {
      const r = solve(lv);
      expect(r.minMoves, lv.id).toBeGreaterThanOrEqual(4);
      expect(r.minMoves, lv.id).toBeLessThanOrEqual(10);
      expect(r.states, lv.id).toBeLessThanOrEqual(60_000);
      expect(lv.pieces.filter((p) => p.mobility === "loose").length, lv.id).toBeLessThanOrEqual(3);
    }
  });

  it("introduce colour filters", () => {
    expect(late.some((lv) => lv.filters.length > 0)).toBe(true);
    expect(LEVELS.slice(0, 20).every((lv) => lv.filters.length === 0)).toBe(true);
  });
});

describe("difficulty ramp (#149)", () => {
  const pars = LEVELS.map((l) => l.par);
  it("par climbs across the 40 levels with no wall and no dip (windows of 5)", () => {
    const r = rampReport(pars, { window: 5, maxRatio: 1.6 });
    expect(r.ok, describeRamp(r)).toBe(true);
  });

  it("levels 21-40 never get easier by par from one level to the next", () => {
    for (let i = 21; i < 40; i++) expect(pars[i]!, LEVELS[i]!.id).toBeGreaterThanOrEqual(pars[i - 1]!);
  });

  it("the first level of world 3 is no easier than the last of world 2 by more than one move", () => {
    expect(pars[20]!).toBeGreaterThanOrEqual(pars[19]! - 1);
    expect(pars[20]! - pars[19]!).toBeLessThanOrEqual(1);
  });
});
