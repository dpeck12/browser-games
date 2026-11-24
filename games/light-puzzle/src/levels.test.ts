import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { TUNING, initialBoard, isSolved } from "./sim/board";
import { replay, solve } from "./sim/solver";

describe("levels", () => {
  it("has 20 levels with unique ids", () => {
    expect(LEVELS).toHaveLength(20);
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
