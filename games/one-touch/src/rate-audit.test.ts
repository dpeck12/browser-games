import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { initialState, stepFlight, type FlightState } from "./sim/flight";
import { solve } from "./sim/solver";

// #188: the scene runs stepFlight inside FixedStep (default 1/60 s, 5 steps per frame) and, on autopilot, picks the hold from a
// solver path one entry per 6 fixed steps (play.ts). This replays that, so the flight must not depend on the refresh rate.
interface Run {
  s: FlightState;
  steps: number;
}

function adapterFor(index: number): SimAdapter<Run> {
  const level = LEVELS[index]!;
  const path = solve(level).path;
  return {
    init: () => ({ s: initialState(level), steps: 0 }),
    tick: (r, dt) => {
      stepFlight(level, r.s, path[Math.floor(r.steps++ / 6)] ?? false, dt);
    },
    over: (r) => r.s.status !== "flying",
    summary: (r) => ({ status: r.s.status, x: r.s.x, y: r.s.y, vy: r.s.vy, steps: r.steps }),
  };
}

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  for (const index of [0, 2, 6, LEVELS.length - 1]) {
    it(`${LEVELS[index]!.id}: the flight is the same at every rate`, () => {
      const a = adapterFor(index);
      expect(rateAudit(a, [1], { loop: "fixed", step: 1 / 60, maxCatchUp: 5 })).toEqual([]);
      expect(a.summary(a.init(1)).status).toBe("flying");
    });
  }
});
