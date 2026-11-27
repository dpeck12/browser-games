import { Rng, rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACTIONS, RIVALS, createRivalAI, observe } from "./sim/ai";
import { Match } from "./sim/match";

// #188: play.ts feeds Match.step through `new FixedStep()` (1/60, max 5 steps per frame). Both sides use the rival AI.
interface St { m: Match; a: ReturnType<typeof createRivalAI>; b: ReturnType<typeof createRivalAI> }

const adapter: SimAdapter<St> = {
  init: (seed) => {
    const rng = new Rng(seed);
    return { m: new Match(), a: createRivalAI(RIVALS[2]!, rng.fork()), b: createRivalAI(RIVALS[0]!, rng.fork()) };
  },
  tick: ({ m, a, b }, dt) => m.step(dt, [ACTIONS[a.act(observe(m, 0))]!, ACTIONS[b.act(observe(m, 1))]!]),
  over: ({ m }) => m.result !== null,
  summary: ({ m }) => ({
    winner: m.result?.winner ?? -1,
    how: m.result?.how ?? "none",
    time: Math.round(m.roundTime * 1000) / 1000,
    x0: Math.round(m.fighters[0].position.x * 1000) / 1000,
    x1: Math.round(m.fighters[1].position.x * 1000) / 1000,
  }),
};

describe("Floppy Knights refresh-rate audit (#188)", () => {
  it("plays the same at 60 / 144 / 240 Hz, exact and jittered", () => {
    expect(rateAudit(adapter, [1, 2, 3], { loop: "fixed", step: 1 / 60, maxCatchUp: 5 })).toEqual([]);
  });
});
