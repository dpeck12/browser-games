import { describe, expect, it } from "vitest";
import { rateAudit, runAtRate, simulate, simulateOne, type SimAdapter } from "./sim-harness";

interface Counter {
  n: number;
  seed: number;
}

const counter = (limit: number): SimAdapter<Counter> => ({
  init: (seed) => ({ n: 0, seed }),
  tick: (s) => void (s.n += 1),
  over: (s) => s.n >= limit,
  summary: (s) => ({ n: s.n, seed: s.seed }),
  progress: (s) => s.n,
});

describe("simulate (#210)", () => {
  it("runs every seed to the end and reports the median length", () => {
    const r = simulate(counter(100), [1, 2, 3]);
    expect(r.runs.map((x) => x.steps)).toEqual([100, 100, 100]);
    expect(r.softLocks).toEqual([]);
    expect(r.medianSteps).toBe(100);
  });

  it("flags a run that never ends as capped", () => {
    const r = simulate(counter(1e9), [7], { maxSteps: 500, stallSteps: 0 });
    expect(r.softLocks).toEqual([{ seed: 7, reason: "capped", steps: 500 }]);
  });

  it("flags a run whose progress stops as stalled, well before the cap", () => {
    const stuck: SimAdapter<Counter> = { ...counter(1e9), progress: () => 5 };
    const r = simulateOne(stuck, 1, { maxSteps: 100000, stallSteps: 300 });
    expect(r.stalled).toBe(true);
    expect(r.steps).toBe(300);
  });
});

describe("runAtRate and rateAudit (#210)", () => {
  it("runs the same number of fixed steps at 60, 144 and 240 Hz", () => {
    for (const hz of [60, 144, 240]) expect(runAtRate(counter(600), 1, hz).steps).toBe(600);
  });

  it("passes a game that only moves on fixed steps", () => {
    expect(rateAudit(counter(900), [1, 2])).toEqual([]);
  });

  it("catches a game that feeds frame time straight in (the variable-dt bug)", () => {
    // The game moves 60 units per second and ends at 600 units, but it is stepped once per frame with the frame time and
    // trips on an obstacle at a fixed point only if a frame lands in it: results depend on the rate.
    const game: SimAdapter<{ x: number; hit: boolean; t: number }> = {
      init: () => ({ x: 0, hit: false, t: 0 }),
      tick: (s, dt) => {
        s.x += 300 * dt;
        s.t += dt;
        if (s.x > 100 && s.x < 100.5) s.hit = true; // a thin hazard: only some frame rates land inside it
      },
      over: (s) => s.x >= 600,
      summary: (s) => ({ hit: s.hit, t: Math.round(s.t * 1000) }),
    };
    expect(rateAudit(game, [1], { loop: "variable" }).length).toBeGreaterThan(0);
    // The same game stepped on a fixed step is rate-independent.
    expect(rateAudit(game, [1], { loop: "fixed" })).toEqual([]);
  });

  it("jitter never changes the step count when nothing is dropped", () => {
    const a = runAtRate(counter(1200), 1, 144, 0.4);
    expect(a.steps).toBe(1200);
  });

  it("is deterministic: the same call twice gives the same frames", () => {
    expect(runAtRate(counter(500), 3, 240, 0.4)).toEqual(runAtRate(counter(500), 3, 240, 0.4));
  });
});
