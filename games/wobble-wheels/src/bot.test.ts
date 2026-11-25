import { describe, expect, it } from "vitest";
import { LEVELS, levelAt, rateRun } from "./levels";
import { STEP, WobbleSim } from "./sim";

/**
 * Hold the throttle on the ground and let go in the air, so the buggy lands
 * level. Returns the finished sim, or the last state if it stopped early.
 */
function holdOnGround(levelIndex: number, maxSeconds = 120): WobbleSim {
  const sim = new WobbleSim(levelAt(levelIndex));
  const steps = Math.ceil(maxSeconds / STEP);
  for (let i = 0; i < steps && !sim.finished && !sim.crashed; i++) {
    const grounded = sim.vehicle.wheelInfos.some((w) => w.isInContact);
    sim.step({ held: grounded });
  }
  return sim;
}

describe("bot run, throttle on the ground, released in the air", () => {
  LEVELS.forEach((level, i) => {
    it(`${level.name} can be finished without a crash`, () => {
      const sim = holdOnGround(i);
      expect(sim.crashed, `crashed at x=${sim.x.toFixed(1)}`).toBe(false);
      expect(sim.finished, `stopped at x=${sim.x.toFixed(1)} of ${level.length}`).toBe(true);
    });
  });
});

describe("rateRun", () => {
  const level = levelAt(0);
  it("gives nothing for an unfinished run", () => {
    expect(rateRun(level, false, 10, 5).stars).toBe(0);
  });
  it("gives 1 star for finishing only", () => {
    expect(rateRun(level, true, level.par + 5, 0).stars).toBe(1);
  });
  it("gives 3 stars for beating par and the flip target", () => {
    expect(rateRun(level, true, level.par - 1, level.flipTarget).stars).toBe(3);
  });
});

describe("stunts", () => {
  it("holding in the air spins the buggy and counts a flip", () => {
    const sim = new WobbleSim(levelAt(1));
    let maxFlips = 0;
    for (let i = 0; i < 60 * 60 && !sim.finished && !sim.crashed; i++) {
      const grounded = sim.vehicle.wheelInfos.some((w) => w.isInContact);
      // Drive on the ground; in the air, keep the finger down to spin.
      sim.step({ held: true });
      maxFlips = Math.max(maxFlips, sim.flips);
      if (!grounded && maxFlips >= 1) break;
    }
    expect(maxFlips).toBeGreaterThanOrEqual(1);
  });
});
