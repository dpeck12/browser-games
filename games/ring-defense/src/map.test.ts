import { describe, expect, it } from "vitest";
import { MAP, MAP_QUICK, QUICK_WAVES, mapFor } from "./map";
import { botBuild, runMap } from "./sim/bot";
import { initialState, startWave, stepBattle } from "./sim/battle";

// MAP_REPORT=1 prints the runs (wave reached, keep left, gold spent).
const REPORT = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MAP_REPORT;

describe("Crossroads map", () => {
  it("has 10 waves using only lanes that exist", () => {
    expect(MAP.waves).toHaveLength(10);
    for (const wave of MAP.waves) {
      for (const g of wave) expect(MAP.lanes[g.lane]).toBeDefined();
    }
  });

  it("is won by the bot that spins toward the most enemies", () => {
    const r = runMap(MAP, "bot");
    if (REPORT) console.log("bot", r);
    expect(r.won).toBe(true);
    expect(r.wavesCleared).toBe(10);
  });

  it("is won with a safety margin, not on a knife edge", () => {
    const r = runMap(MAP, "bot");
    expect(r.keep).toBeGreaterThanOrEqual(5);
  });

  it("is lost by doing nothing", () => {
    const r = runMap(MAP, "idle");
    if (REPORT) console.log("idle", r);
    expect(r.won).toBe(false);
  });

  it("has a 5-wave quick run that is the first five waves of the full map, same seeds", () => {
    expect(MAP_QUICK.waves).toHaveLength(QUICK_WAVES);
    expect(MAP_QUICK.waves).toEqual(MAP.waves.slice(0, QUICK_WAVES));
    expect(MAP_QUICK.id).toBe(MAP.id);
    expect(mapFor(true)).toBe(MAP_QUICK);
    expect(mapFor(false)).toBe(MAP);
  });

  it("quick run: won by the bot with margin, lost by doing nothing, shorter than the full run", () => {
    const quick = runMap(MAP_QUICK, "bot");
    const full = runMap(MAP, "bot");
    if (REPORT) console.log("quick bot", quick);
    expect(quick.won).toBe(true);
    expect(quick.wavesCleared).toBe(QUICK_WAVES);
    expect(quick.keep).toBeGreaterThanOrEqual(5);
    expect(quick.steps).toBeLessThan(full.steps * 0.6);
    expect(runMap(MAP_QUICK, "idle").won).toBe(false);
  });

  it("quick run: a bot that builds but never spins still loses", () => {
    const s = initialState();
    while (s.phase !== "won" && s.phase !== "lost") {
      if (s.phase === "build") {
        botBuild(s);
        startWave(MAP_QUICK, s);
      }
      stepBattle(MAP_QUICK, s, 0, 1 / 60);
    }
    expect(s.phase).toBe("lost");
  });

  it("is lost by a bot that builds but never spins (spinning matters)", () => {
    const s = initialState();
    while (s.phase !== "won" && s.phase !== "lost") {
      if (s.phase === "build") {
        botBuild(s);
        startWave(MAP, s);
      }
      stepBattle(MAP, s, 0, 1 / 60);
    }
    if (REPORT) console.log("no-spin", s.wave, s.keep);
    expect(s.phase).toBe("lost");
  });
});
