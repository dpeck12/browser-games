import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { STOCK } from "./sim/car";
import { Run, normalizeAngle } from "./sim/run";
import { COURSES } from "./sim/terrain";

// #188: play.ts feeds Run.step through `new FixedStep()` (1/60, max 5 steps per frame), so the run must come out the
// same at 60, 144 and 240 Hz, with and without frame-time jitter. Seeds pick the course.
const adapter: SimAdapter<Run> = {
  init: (seed) => new Run(COURSES[seed % COURSES.length]!, STOCK),
  tick: (run, dt) => {
    const tilt = normalizeAngle(run.car.chassis.getAngle());
    run.step(dt, run.grounded ? { gas: tilt > -0.75, brake: false } : { gas: tilt > 0.25, brake: tilt < -0.35 });
  },
  over: (run) => run.status !== "driving" || run.time > 20,
  summary: (run) => ({ status: run.status, best: Math.round(run.best * 1000) / 1000, x: Math.round(run.car.position.x * 1000) / 1000 }),
};

describe("Scrapyard Climb refresh-rate audit (#188)", () => {
  it("plays the same at 60 / 144 / 240 Hz, exact and jittered", () => {
    expect(rateAudit(adapter, [1, 2, 3], { loop: "fixed", step: 1 / 60, maxCatchUp: 5 })).toEqual([]);
  });
});
