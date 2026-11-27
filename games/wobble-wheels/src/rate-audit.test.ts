import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { levelAt } from "./levels";
import { STEP, WobbleSim } from "./sim";

// #188: main.ts adds frame time (capped at 0.1 s) to acc and runs sim.step per STEP with no step cap, so the cannon world only
// ever sees fixed steps. The bot is the one from bot.test.ts: hold on the ground, release in the air. A run must not depend on
// the display refresh rate.
function adapterFor(index: number): SimAdapter<WobbleSim> {
  return {
    init: () => new WobbleSim(levelAt(index)),
    tick: (sim) => {
      const grounded = sim.vehicle.wheelInfos.some((w) => w.isInContact);
      sim.step({ held: grounded });
    },
    over: (sim) => sim.finished || sim.crashed || sim.time > 25,
    summary: (sim) => ({ finished: sim.finished, crashed: sim.crashed, x: sim.x, flips: sim.flips, time: sim.time }),
  };
}

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  for (const index of [0, 1]) {
    it(`${levelAt(index).name}: the same run at every rate`, () => {
      expect(rateAudit(adapterFor(index), [1], { loop: "fixed", step: STEP, maxCatchUp: 100 })).toEqual([]);
    });
  }
});
