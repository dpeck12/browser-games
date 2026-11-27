import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { advance, buy, canFestival, festival, newFarm, tap, type Farm } from "./sim/farm";
import { autopilotAction } from "./sim/player";

// #188: the scene calls advance(farm, frameDt) every frame (no FixedStep), so the audit runs in "variable" loop mode.
// The bot is the scene's autopilot: every frame it festivals, buys and taps a ready plot, then the farm advances.
const adapter: SimAdapter<Farm> = {
  init: () => newFarm(),
  tick: (f, dt) => {
    const a = autopilotAction(f);
    if (a.festival) festival(f);
    if (a.buy) buy(f, a.buy);
    if (a.tapPlot !== null) tap(f, a.tapPlot);
    advance(f, dt);
  },
  over: (f) => f.time >= 120,
  summary: (f) => ({ season: f.season, plots: f.plots.length, barns: f.barns, sprinklers: f.sprinklers, markets: f.markets, harvests: f.harvests, coins: Math.round(f.coins) }),
  progress: (f) => f.harvests,
};

describe("sprout-empire refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  it("plays the same at every rate", () => {
    expect(rateAudit(adapter, [1], { loop: "variable" })).toEqual([]);
  });
});
