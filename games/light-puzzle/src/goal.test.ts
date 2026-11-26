import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { endGoal } from "./goal";
import { LEVELS } from "./levels";
import { loadProgress } from "./progress";
import { WORLD_GATES } from "./stars";

const fresh = () => loadProgress(new SafeStorage("t", null));

describe("result-screen goal", () => {
  it("starts at world 2's gate with no stars", () => {
    const g = endGoal(fresh(), LEVELS)!;
    expect(g.label).toContain(`World 2 opens at ${WORLD_GATES[1]} stars`);
    expect(g.fraction).toBe(0);
  });

  it("moves forward with stars, and to the next gate once one is reached", () => {
    const p = fresh();
    // Three stars each on the first three levels: par moves or fewer.
    for (const lv of LEVELS.slice(0, 3)) p.best[lv.id] = lv.par;
    const g = endGoal(p, LEVELS)!;
    expect(g.fraction).toBeCloseTo(9 / WORLD_GATES[1]!, 5);
    // 30 stars clears the gates at 10 and 25; the next is world 4's.
    for (const lv of LEVELS.slice(0, 10)) p.best[lv.id] = lv.par;
    const g2 = endGoal(p, LEVELS)!;
    expect(g2.label).toContain(`World 4 opens at ${WORLD_GATES[3]} stars`);
  });
});
