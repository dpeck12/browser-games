import { Rng, rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { RIVALS, RivalController } from "./sim/ai";
import { MAPS } from "./sim/maps";
import { World } from "./sim/world";

// #188: play.ts feeds the autopilot, rival and World.step through `new FixedStep(1 / 30)` (max 5 steps per frame).
interface St { w: World; p: RivalController; q: RivalController }

const adapter: SimAdapter<St> = {
  init: (seed) => {
    const rng = new Rng(seed);
    return { w: new World(MAPS[seed % MAPS.length]!), p: new RivalController(RIVALS[2]!, 0, rng.fork()), q: new RivalController(RIVALS[1]!, 1, rng.fork()) };
  },
  tick: ({ w, p, q }, dt) => {
    p.update(w, dt);
    q.update(w, dt);
    w.step(dt);
  },
  over: ({ w }) => w.winner !== null || w.time > 120,
  summary: ({ w }) => ({ winner: w.winner ?? -1, time: Math.round(w.time * 1000) / 1000, troops: Math.round(w.towns.reduce((n, t) => n + t.troops, 0) * 1000) / 1000, owners: w.towns.map((t) => t.owner).join(",") }),
};

describe("Isle Rivals refresh-rate audit (#188)", () => {
  it("plays the same at 60 / 144 / 240 Hz, exact and jittered", () => {
    expect(rateAudit(adapter, [1, 2, 3], { loop: "fixed", step: 1 / 30, maxCatchUp: 5 })).toEqual([]);
  });
});
