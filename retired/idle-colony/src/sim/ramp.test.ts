import { describe, expect, it } from "vitest";
import { GOALS, currentGoal, visibleGoals } from "../goals";
import { newColony } from "./economy";
import { simulate } from "./player";

/** Longest stretch with no purchase (building or upgrade), counting from t = 0 up to `until` seconds. */
function longestGap(r: ReturnType<typeof simulate>, until: number): number {
  const ts = [0, ...r.purchases.map((p) => p.t), ...r.upgradeTimes.filter((t) => Number.isFinite(t))].filter((t) => t <= until).sort((a, b) => a - b);
  return Math.max(...ts.slice(1).map((t, i) => t - ts[i]!), until - ts[ts.length - 1]!);
}

// #147 (rebalanced for the factory grid, #305): the first ten minutes always offer something to place or decide, for a light, normal and heavy tapper.
// With a 20-tile board there are about 6 actions a minute rather than 10 or more, so the longest quiet stretch is 90 s, not 60 s.
describe("Pebble Colony first ten minutes (#147)", () => {
  for (const tps of [0.5, 1, 3]) {
    it(`${tps} taps/s: no stretch of 90 s or more without placing or buying something`, () => {
      const r = simulate(newColony(), { tapsPerSecond: tps, maxSeconds: 600, upgrades: true });
      expect(longestGap(r, 600), `${tps} taps/s`).toBeLessThan(90);
    });
  }

  it("with upgrades, doctrine and ore events on, the whole first rock has no gap over 3 minutes at any tapping speed", () => {
    for (const tps of [0.5, 1, 3]) {
      const r = simulate(newColony(), { tapsPerSecond: tps, upgrades: true, events: { attention: 0.7, seed: 5 }, doctrine: [0, 0, 0] });
      expect(Number.isFinite(r.launchAt), `${tps} taps/s reaches the launch`).toBe(true);
      expect(longestGap(r, r.launchAt), `${tps} taps/s`).toBeLessThan(180);
    }
  });

  it("there is always a next goal on the board while the first rock is being mined", () => {
    const s = newColony();
    for (let minute = 0; minute < 20; minute++) {
      simulate(s, { tapsPerSecond: 1, maxSeconds: 60, upgrades: true });
      expect(currentGoal(s), `after ${minute + 1} min`).toBeLessThan(GOALS.length);
      expect(visibleGoals(s).length, `after ${minute + 1} min`).toBeGreaterThan(0);
    }
  });
});
