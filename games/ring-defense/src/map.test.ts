import { describe, expect, it } from "vitest";
import { MAP } from "./map";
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
