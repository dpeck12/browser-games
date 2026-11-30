import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { aimBot } from "./sim/bots";
import { STEP, canDrop, drop, newJar, step, type Jar } from "./sim/jar";

// #188: the scene adds frame time to an accumulator capped at 5 steps and runs step(j) per STEP (play.ts), so the sim only
// sees fixed steps. The bot decides once per fixed step, so a run must not depend on the display refresh rate.
const MAX_DROPS = 60;

const adapter: SimAdapter<Jar> = {
  init: (seed) => newJar(seed),
  tick: (j) => {
    if (canDrop(j)) {
      const x = aimBot(j);
      if (x !== null) drop(j, x);
    }
    step(j);
    j.events.length = 0;
    j.merged.length = 0;
  },
  over: (j) => j.over || j.drops >= MAX_DROPS,
  summary: (j) => ({ over: j.over, drops: j.drops, score: j.score, pieces: j.pieces.size }),
};

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  it("aimBot plays the same run at every rate", () => {
    expect(rateAudit(adapter, [1, 2, 3], { loop: "fixed", step: STEP, maxCatchUp: 5 })).toEqual([]);
  });
});
