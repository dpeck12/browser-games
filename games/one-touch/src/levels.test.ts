import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { replay, solve } from "./sim/solver";

describe("levels", () => {
  it("has 15 levels with unique ids", () => {
    expect(LEVELS).toHaveLength(15);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  });

  it("keeps hazards inside each level", () => {
    for (const lv of LEVELS) {
      for (const h of lv.hazards) expect(h.x, `${lv.id} hazard at ${h.x}`).toBeLessThan(lv.length);
    }
  });

  describe.each(LEVELS.map((l, i) => [i + 1, l] as const))("level %i", (_n, lv) => {
    it(`${lv.name} can be finished`, () => {
      const result = solve(lv);
      expect(result.solvable, `${lv.id} has no winning path`).toBe(true);
      // The solver's own path must finish when replayed through the simulation.
      expect(replay(lv, result.path).status).toBe("finished");
    });
  });

  // minWidth ~154 means the level is never tighter than open sky; tight
  // gaps bring it down to ~110. Rough, but enough to catch a hard opener.
  it("starts gently: the first three levels never squeeze the player", () => {
    for (const lv of LEVELS.slice(0, 3)) {
      expect(solve(lv).minWidth, lv.id).toBeGreaterThanOrEqual(140);
    }
  });

  // Tuning aid: LEVEL_REPORT=1 npx vitest run games/one-touch/src/levels.test.ts
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  it.runIf(env?.LEVEL_REPORT)("prints a difficulty report", () => {
    console.table(
      LEVELS.map((lv) => {
        const r = solve(lv);
        return { id: lv.id, name: lv.name, minWidth: r.minWidth, tightestAtX: Math.round(r.minWidthAtX) };
      }),
    );
  });
});
