import { rateAudit, type SimAdapter } from "@bg/core";
import { describe, expect, it } from "vitest";
import { MAP, MAP_SWITCHBACK, MAP_ENDLESS } from "./map";
import { initialState, startWave, stepBattle, type BattleState, type MapDef } from "./sim/battle";
import { botBuild, botTurn } from "./sim/bot";

// #188: play.ts feeds stepBattle through `new FixedStep(1/60, 10)` (scaled by game speed and hit-stop, which are 1 here).
const MAPS: MapDef[] = [MAP, MAP_SWITCHBACK, MAP_ENDLESS];
interface St { map: MapDef; s: BattleState }

const adapter: SimAdapter<St> = {
  init: (seed) => ({ map: MAPS[seed % MAPS.length]!, s: initialState() }),
  tick: ({ map, s }, dt) => {
    if (s.phase === "build") {
      botBuild(s);
      startWave(map, s);
    }
    stepBattle(map, s, botTurn(s, dt), dt);
  },
  over: ({ s }) => s.phase === "won" || s.phase === "lost" || s.wave >= 2,
  summary: ({ s }) => ({ phase: s.phase, wave: s.wave, keep: s.keep, gold: s.goldSpent, ring: Math.round(s.ring * 1e6) / 1e6 }),
  progress: ({ s }) => s.wave,
};

describe("Ring Keep refresh-rate audit (#188)", () => {
  it("plays the same at 60 / 144 / 240 Hz, exact and jittered", () => {
    expect(rateAudit(adapter, [0, 1, 2], { loop: "fixed", step: 1 / 60, maxCatchUp: 10 })).toEqual([]);
  });
});
