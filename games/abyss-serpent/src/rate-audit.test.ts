import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { chooseDir } from "./sim/bot";
import { advance, newRun, turn, type SerpentState } from "./sim/serpent";

// #188: the scene calls advance(run, frameDt) every frame; advance() keeps its own tick accumulator, so the audit runs in
// "variable" loop mode. The bot (the expert BFS driver) picks a direction every frame, as the scene's autopilot does.
const adapter: SimAdapter<{ s: SerpentState; t: number }> = {
  init: (seed) => ({ s: newRun(seed), t: 0 }),
  tick: (w, dt) => {
    const d = chooseDir(w.s);
    if (d) turn(w.s, d);
    advance(w.s, dt);
    w.t += dt;
  },
  over: (w) => w.s.status !== "playing" || w.t >= 30,
  summary: (w) => ({ status: w.s.status, floor: w.s.floor, foods: w.s.foodEaten, score: w.s.score, length: w.s.body.length }),
  progress: (w) => w.s.foodEaten,
};

describe("abyss-serpent refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  it("plays the same at every rate", () => {
    expect(rateAudit(adapter, [1, 2, 3], { loop: "variable" })).toEqual([]);
  });
});
