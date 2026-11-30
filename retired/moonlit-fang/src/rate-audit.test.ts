import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { command, initialRun, step, type RunState } from "./sim/run";
import { wantedLane } from "./sim/persona";

// #188: the scene feeds the frame dt straight into step() (no FixedStep), so the audit runs in "variable" loop mode.
// The bot decides every 0.1 s of game time (not every frame), so a faster refresh rate does not buy it extra moves.
const adapter: SimAdapter<{ s: RunState; slot: number }> = {
  init: (seed) => ({ s: initialRun(seed), slot: -1 }),
  tick: (w, dt) => {
    const slot = Math.floor(w.s.time / 0.1);
    if (slot !== w.slot) {
      w.slot = slot;
      const want = wantedLane(w.s, Math.floor(w.s.x), w.s.lane, 4);
      if (want < w.s.lane) command(w.s, -1);
      else if (want > w.s.lane) command(w.s, 1);
    }
    step(w.s, dt);
  },
  over: (w) => w.s.status !== "playing" || w.s.time >= 40,
  summary: (w) => ({ status: w.s.status, cause: w.s.cause ?? "none", moons: w.s.moons, score: w.s.score, columns: Math.floor(w.s.x) }),
  progress: (w) => w.s.x,
};

describe("moonlit-fang refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  it("plays the same at every rate", () => {
    expect(rateAudit(adapter, [1, 2, 3], { loop: "variable" })).toEqual([]);
  });
});
