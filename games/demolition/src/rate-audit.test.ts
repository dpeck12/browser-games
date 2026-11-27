import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { solve } from "./sim/solver";
import { DT, Demolition } from "./sim/world";

// #188: in the blast phase the scene adds frame time to stepAcc and runs site.step() per 1/60 s with no cap (play.ts), until
// site.settled. The sim only sees fixed steps, so the display refresh rate must not change the outcome. The charges come
// from the level solver, so the blast is a real one.
function adapterFor(index: number): SimAdapter<Demolition> {
  const level = LEVELS[index]!;
  const sol = solve(level);
  const charges = sol?.charges ?? [{ x: level.blocks[0]!.x, y: level.blocks[0]!.y }];
  return {
    init: () => {
      const d = new Demolition(level);
      for (let i = 0; i < 20; i++) d.step();
      d.detonate(charges);
      d.time = 0;
      return d;
    },
    tick: (d) => d.step(),
    over: (d) => d.settled,
    summary: (d) => {
      const r = d.result(charges.length);
      return { onTarget: r.onTarget, total: r.total, cleared: r.cleared, cottageSafe: r.cottageSafe, stars: r.stars, time: Math.round(d.time * 1e6) / 1e6 };
    },
  };
}

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  for (const index of [0, 3, 7]) {
    it(`${LEVELS[index]!.id}: the blast settles the same at every rate`, () => {
      expect(rateAudit(adapterFor(index), [1], { loop: "fixed", step: DT, maxCatchUp: 1000 })).toEqual([]);
    });
  }
});
