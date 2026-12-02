import { describe, expect, it } from "vitest";
import { currentGoal, formatPercent, GOALS, isPurchaseMilestone, totalBuildings, visibleGoals } from "./goals";
import { advance, buy, newColony, tap } from "./sim/economy";
import { simulate } from "./sim/player";

/** Goals completed after `seconds` of the simulated best-value player. */
function goalsDoneAt(seconds: number, tapsPerSecond: number): number {
  const s = newColony();
  simulate(s, { tapsPerSecond, maxSeconds: seconds });
  return currentGoal(s);
}

describe("first-session goals", () => {
  it("starts on the first drone with two more goals visible", () => {
    const s = newColony();
    const v = visibleGoals(s);
    expect(v.map((g) => g.goal.label)).toEqual([GOALS[0]!.label, GOALS[1]!.label, GOALS[2]!.label]);
  });

  it("progress toward the first drone follows the ore saved", () => {
    const s = newColony();
    expect(visibleGoals(s)[0]!.progress).toBe(0);
    s.ore = 5;
    expect(visibleGoals(s)[0]!.progress).toBeCloseTo(0.5);
    s.ore = 10;
    buy(s, 0);
    expect(currentGoal(s)).toBeGreaterThan(0);
  });

  it("every goal's progress stays between 0 and 1", () => {
    const s = newColony();
    for (let i = 0; i < 400; i++) {
      tap(s);
      advance(s, 1);
      buy(s, i % 4);
      for (const g of GOALS) {
        const p = g.progress(s);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
  });

  it("gives three goals in the first 5 minutes to a casual and to a light tapper", () => {
    expect(goalsDoneAt(300, 3)).toBeGreaterThanOrEqual(3);
    expect(goalsDoneAt(300, 1)).toBeGreaterThanOrEqual(3);
    expect(goalsDoneAt(300, 0.5)).toBeGreaterThanOrEqual(3);
  });

  it("never leaves the player more than 3 minutes between goals before the first launch", () => {
    const s = newColony();
    let last = 0;
    let lastGoal = 0;
    let longest = 0;
    for (let t = 60; t <= 1800; t += 60) {
      simulate(s, { tapsPerSecond: 1, maxSeconds: 60 });
      const g = currentGoal(s);
      if (g > lastGoal) {
        longest = Math.max(longest, t - last);
        last = t;
        lastGoal = g;
      }
    }
    expect(longest).toBeLessThanOrEqual(180);
  });

  it("fires a milestone every 5 machines", () => {
    const s = newColony();
    const hits: number[] = [];
    s.ore = 1e12;
    for (let i = 1; i <= 25; i++) {
      // The board has 20 tiles, so the last five buys find it full.
      if (buy(s, 0) && isPurchaseMilestone(totalBuildings(s))) hits.push(i);
    }
    expect(hits).toEqual([5, 10, 15, 20]);
    expect(isPurchaseMilestone(0)).toBe(false);
  });

  it("formats small percentages with a decimal", () => {
    expect(formatPercent(0.004)).toBe("0.4%");
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(0.37)).toBe("37%");
    expect(formatPercent(1)).toBe("100%");
  });
});
