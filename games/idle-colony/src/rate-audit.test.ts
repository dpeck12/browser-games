import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { advance, buy, newColony, stepEvent, type ColonyEvent, type ColonyState } from "./sim/economy";
import { simulate } from "./sim/player";

// #159 / #29: Pebble Colony has no fixed step: the scene calls advance(state, dt) once per frame. This audit checks
// that what a player gets does not depend on how often that happens. Core's game loop already caps dt at 0.1 s
// (packages/core/src/game.ts: Math.min(ticker.deltaMS / 1000, 0.1)), so a hidden tab or a stall cannot hand the
// economy one giant step, and the longest step the scene can see is 0.1 s.
//
//   1. production is linear in time: the same seconds at any step size make the same ore and metal,
//   2. the simulated player's pacing (first drone, launch) does not move with the step size,
//   3. ore events come at the same moments and in the same order at any step size.
//
// Not a browser test: docs/performance.md still says real-browser frame rates are unmeasured for this game.
const STEPS = [1 / 30, 1 / 60, 1 / 144, 1 / 240, 0.1];

/** A colony with some buildings, so production is not zero. */
function withBuildings(): ColonyState {
  const s = newColony();
  s.ore = 1e9; // enough to buy, not enough to matter for the rock's size
  for (const [index, count] of [[0, 12], [1, 4], [2, 1]] as const) for (let i = 0; i < count; i++) buy(s, index);
  s.ore = 0;
  s.mined = 0;
  return s;
}

describe("refresh-rate audit (frame step sizes from 30 Hz to 240 Hz, and the 0.1 s cap)", () => {
  it("production is linear in time: the same seconds make the same ore and metal at every step size", () => {
    const run = (step: number) => {
      const s = withBuildings();
      let t = 0;
      while (t < 120 - 1e-9) {
        advance(s, step);
        t += step;
      }
      return { ore: s.ore, metal: s.metal, t };
    };
    const base = run(1 / 60);
    for (const step of STEPS) {
      const r = run(step);
      // Compare per second of simulated time, because the last step can overshoot 120 s by part of a step.
      const label = `step ${step.toFixed(4)} s`;
      expect(r.ore / r.t, `${label}: ore per second`).toBeCloseTo(base.ore / base.t, 6);
      expect(r.metal / r.t, `${label}: metal per second`).toBeCloseTo(base.metal / base.t, 6);
    }
  });

  it("one long step equals many short ones (offline time and a stalled frame use the same code)", () => {
    const a = withBuildings();
    const b = withBuildings();
    advance(a, 90);
    for (let i = 0; i < 90 * 240; i++) advance(b, 1 / 240);
    expect(b.ore).toBeCloseTo(a.ore, 4);
    expect(b.metal).toBeCloseTo(a.metal, 4);
  });

  it("the simulated player's pacing does not move with the step size", () => {
    const base = simulate(newColony(), { step: 1 / 60, tapsPerSecond: 3 });
    expect(base.launchAt, "baseline launches").toBeLessThan(3 * 3600);
    for (const step of STEPS) {
      const r = simulate(newColony(), { step, tapsPerSecond: 3 });
      const label = `step ${step.toFixed(4)} s`;
      // The player acts once per step, so a coarse step buys a little later: allow one step plus 1.5%.
      expect(Math.abs(r.firstDrone - base.firstDrone), `${label}: first drone ${r.firstDrone.toFixed(1)} vs ${base.firstDrone.toFixed(1)}`).toBeLessThanOrEqual(0.35 + step);
      expect(Math.abs(r.launchAt - base.launchAt), `${label}: launch ${r.launchAt.toFixed(0)} vs ${base.launchAt.toFixed(0)}`).toBeLessThanOrEqual(base.launchAt * 0.015 + step);
      expect(Math.abs(r.purchases.length - base.purchases.length), `${label}: purchases`).toBeLessThanOrEqual(Math.max(3, base.purchases.length * 0.03));
    }
  });

  it("ore events start at the same moments, in the same order, at every step size", () => {
    const events = (step: number) => {
      const s = newColony();
      const rng = new Rng(7);
      const seen: { t: number; kind: ColonyEvent["kind"] }[] = [];
      for (let t = 0; t < 1800; t += step) {
        const started = stepEvent(s, step, rng);
        if (started) seen.push({ t, kind: started.kind });
      }
      return seen;
    };
    const base = events(1 / 60);
    expect(base.length, "events in half an hour").toBeGreaterThan(5);
    for (const step of STEPS) {
      const e = events(step);
      const label = `step ${step.toFixed(4)} s`;
      // Counts can differ by one where an event falls at the very end of the window.
      expect(Math.abs(e.length - base.length), `${label}: ${e.length} events vs ${base.length}`).toBeLessThanOrEqual(1);
      const n = Math.min(e.length, base.length);
      for (let i = 0; i < n; i++) {
        expect(e[i]!.kind, `${label}: event ${i} kind`).toBe(base[i]!.kind);
        // Each event's start drifts by at most about two steps per event before it: the clock counts down in whole steps and
        // restarts from a fresh gap when an event ends and again when the next one starts, losing the overshoot each time.
        // At the 0.1 s cap that is a fraction of a second after a dozen events, and none of it grows with frame rate.
        expect(Math.abs(e[i]!.t - base[i]!.t), `${label}: event ${i} start`).toBeLessThanOrEqual((i + 1) * 2 * (step + 1 / 60));
      }
    }
  });
});
