import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { sensiblePolicy, simulateDayAtRate } from "./sim/bots";

// #145 / #29: Merge Dock applies a player's drop immediately, between fixed 60 Hz steps, so no input waits for a
// step and none can be dropped on a frame that runs zero steps (which happens at 144 and 240 Hz). This audit
// plays every day with the sensible bot at several refresh rates, with and without frame-time jitter, and checks
// that what the player can do does not depend on the rate: same win, same ships, coins within 1%.
const RATES: [number, number][] = [[60, 0], [144, 0], [240, 0], [60, 0.4], [144, 0.4], [240, 0.4]];
const SEEDS = [1, 2, 3];

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  for (const day of DAYS) {
    it(`${day.id} ${day.name}: same result at every rate`, () => {
      for (const seed of SEEDS) {
        const base = simulateDayAtRate(day, sensiblePolicy, 1.5, 60, 0, seed);
        expect(base.won, `${day.id} baseline`).toBe(true);
        for (const [hz, jitter] of RATES) {
          const r = simulateDayAtRate(day, sensiblePolicy, 1.5, hz, jitter, seed);
          const label = `${day.id} seed ${seed} at ${hz} Hz${jitter ? ` +/-${jitter * 100}%` : ""}`;
          expect(r.won, label).toBe(true);
          expect(r.shipsDone, label).toBe(base.shipsDone);
          expect(Math.abs(r.coins - base.coins), `${label}: coins ${r.coins} vs ${base.coins}`).toBeLessThanOrEqual(Math.max(1, base.coins * 0.01));
          expect(Math.abs(r.actions - base.actions), `${label}: actions`).toBeLessThanOrEqual(2);
        }
      }
    });
  }
});

describe("the first day is short and winnable (#145)", () => {
  const d1 = DAYS[0]!;
  it("a slow, careful player (3 s per move) still wins day 1, and the whole day is under two and a half minutes", () => {
    const r = simulateDayAtRate(d1, sensiblePolicy, 3, 60, 0, 1);
    expect(r.won).toBe(true);
    expect(r.time).toBeLessThan(150);
  });

  it("the first ship asks for exactly what one merge of the two starting crates makes", () => {
    expect(d1.startCrates).toEqual([1, 1]);
    expect(d1.fixedOrders?.[0]?.lines).toEqual([{ tier: 2, count: 1 }]);
  });
});
