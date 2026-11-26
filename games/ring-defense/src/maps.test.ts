import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { MAP, MAPS, MAP_ENDLESS, MAP_SWITCHBACK, endlessWave, mapOf, otherMapsOpen, recordKey } from "./map";
import { loadProgress, recordEnd, restoreRun, snapshotRun } from "./progress";
import { botBuild, runMap } from "./sim/bot";
import { groupsFor, initialState, startWave, stepBattle, totalWaves, waveLanes, waveQueue } from "./sim/battle";

const fresh = () => loadProgress(new SafeStorage("maps-test", null));

describe("Switchback (second map)", () => {
  it("has 12 waves on lanes that exist, and more waves than Crossroads", () => {
    expect(MAP_SWITCHBACK.waves).toHaveLength(12);
    expect(MAP_SWITCHBACK.waves.length).toBeGreaterThan(MAP.waves.length);
    for (const wave of MAP_SWITCHBACK.waves) for (const g of wave) expect(MAP_SWITCHBACK.lanes[g.lane]).toBeDefined();
  });

  it("has different lanes from Crossroads and sends opposite sides at once on some waves", () => {
    expect(MAP_SWITCHBACK.lanes).not.toEqual(MAP.lanes);
    const opposite = MAP_SWITCHBACK.waves.filter((wave) => {
      const angles = wave.map((g) => MAP_SWITCHBACK.lanes[g.lane]!);
      return angles.some((a) => angles.some((b) => Math.abs(((a - b + 540) % 360) - 180) < 25));
    });
    expect(opposite.length).toBeGreaterThanOrEqual(4);
  });

  it("is won by the bot with a safety margin", () => {
    const r = runMap(MAP_SWITCHBACK, "bot");
    expect(r.won).toBe(true);
    expect(r.wavesCleared).toBe(12);
    expect(r.keep).toBeGreaterThanOrEqual(5);
  });

  it("is lost by doing nothing, and by a bot that builds but never spins", () => {
    expect(runMap(MAP_SWITCHBACK, "idle").won).toBe(false);
    const s = initialState();
    while (s.phase !== "won" && s.phase !== "lost") {
      if (s.phase === "build") {
        botBuild(s);
        startWave(MAP_SWITCHBACK, s);
      }
      stepBattle(MAP_SWITCHBACK, s, 0, 1 / 60);
    }
    expect(s.phase).toBe("lost");
  });
});

describe("Endless mode", () => {
  it("has no fixed waves, never reports a last wave, and is never won", () => {
    expect(MAP_ENDLESS.waves).toEqual([]);
    expect(totalWaves(MAP_ENDLESS)).toBeNull();
    expect(totalWaves(MAP)).toBe(10);
    const s = initialState();
    for (let guard = 0; guard < 60 * 60 * 5 && s.phase !== "lost" && s.wave < 3; guard++) {
      if (s.phase === "build") {
        botBuild(s);
        startWave(MAP_ENDLESS, s);
      }
      stepBattle(MAP_ENDLESS, s, 0.05, 1 / 60);
    }
    expect(s.phase).not.toBe("won");
  });

  it("makes the same wave every time from its index alone", () => {
    for (let i = 0; i < 40; i++) {
      expect(endlessWave(i)).toEqual(endlessWave(i));
      expect(groupsFor(MAP_ENDLESS, i)).toEqual(endlessWave(i));
    }
    expect(waveQueue(MAP_ENDLESS, 7)).toEqual(waveQueue(MAP_ENDLESS, 7));
    expect(waveLanes(MAP_ENDLESS, 7)).toHaveLength(endlessWave(7).length);
  });

  it("starts gently: wave 1 is a single group of grunts", () => {
    const w = endlessWave(0);
    expect(w).toHaveLength(1);
    expect(w[0]!.kind).toBe("grunt");
    expect(w[0]!.count).toBeLessThanOrEqual(8);
  });

  it("only uses lanes the map has, positive counts and gaps, and sensible timings, for 100 waves", () => {
    for (let i = 0; i < 100; i++) {
      for (const g of endlessWave(i)) {
        expect(MAP_ENDLESS.lanes[g.lane], `wave ${i}`).toBeDefined();
        expect(g.count).toBeGreaterThanOrEqual(2);
        expect(g.gap).toBeGreaterThan(0.25);
        expect(g.at).toBeGreaterThanOrEqual(0);
        expect(g.at).toBeLessThan(15);
      }
    }
  });

  it("grows: later waves are bigger, have more groups, and bring in every enemy type", () => {
    const threat = (i: number) => endlessWave(i).reduce((n, g) => n + g.count * { grunt: 2, runner: 0.94, brute: 7.5, armored: 3.1, splitter: 2.5 }[g.kind], 0);
    const avg = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => threat(from + k)).reduce((a, b) => a + b, 0) / (to - from);
    expect(avg(20, 30)).toBeGreaterThan(avg(0, 10) * 2);
    expect(Math.max(...Array.from({ length: 12 }, (_, i) => endlessWave(i + 8).length))).toBeGreaterThan(endlessWave(0).length);
    const kinds = new Set(Array.from({ length: 12 }, (_, i) => endlessWave(i + 6).flatMap((g) => g.kind)).flat());
    expect(kinds).toEqual(new Set(["grunt", "runner", "brute", "armored", "splitter"]));
    expect(endlessWave(0).every((g) => g.kind === "grunt")).toBe(true);
  });

  it("is survivable for a while but not for ever: the bot clears 12+ waves, then falls; doing nothing falls early", () => {
    const bot = runMap(MAP_ENDLESS, "bot");
    expect(bot.won).toBe(false);
    expect(bot.wavesCleared).toBeGreaterThanOrEqual(12);
    expect(bot.wavesCleared).toBeLessThan(60);
    const idle = runMap(MAP_ENDLESS, "idle");
    expect(idle.wavesCleared).toBeLessThanOrEqual(4);
  });
});

describe("map registry and records", () => {
  it("lists three maps and finds each by id; an unknown id falls back to Crossroads", () => {
    expect(MAPS.map((m) => m.id)).toEqual(["crossroads", "switchback", "endless"]);
    expect(mapOf("switchback")).toBe(MAP_SWITCHBACK);
    expect(mapOf("endless")).toBe(MAP_ENDLESS);
    expect(mapOf("crossroads")).toBe(MAP);
    expect(mapOf(undefined, true).waves).toHaveLength(5);
    expect(mapOf("from-the-future")).toBe(MAP);
  });

  it("keys records by map, with the quick run kept apart", () => {
    expect(recordKey(MAP, false)).toBe("crossroads");
    expect(recordKey(MAP, true)).toBe("crossroads-quick");
    expect(recordKey(MAP_SWITCHBACK, false)).toBe("switchback");
    expect(recordKey(MAP_ENDLESS, false)).toBe("endless");
  });

  it("opens the other maps only after a full Crossroads win (the quick run does not count)", () => {
    const p = fresh();
    expect(otherMapsOpen(p)).toBe(false);
    const s = initialState();
    s.phase = "won";
    s.wave = 5;
    recordEnd(p, s, "crossroads-quick");
    expect(otherMapsOpen(p)).toBe(false);
    s.wave = 10;
    recordEnd(p, s, "crossroads");
    expect(otherMapsOpen(p)).toBe(true);
    // An older save from before per-map records: ten waves cleared once means a full win happened.
    expect(otherMapsOpen({ winsByMap: {}, bestWave: 10 })).toBe(true);
    expect(otherMapsOpen({ winsByMap: {}, bestWave: 5 })).toBe(false);
  });

  it("records wins and best waves per map and keeps the endless best", () => {
    const p = fresh();
    const s = initialState();
    s.phase = "lost";
    s.wave = 9;
    recordEnd(p, s, "endless");
    s.wave = 14;
    recordEnd(p, s, "endless");
    s.wave = 6;
    recordEnd(p, s, "endless");
    expect(p.bestByMap.endless).toBe(14);
    expect(p.winsByMap.endless).toBeUndefined();
    expect(p.losses).toBe(3);
    s.phase = "won";
    s.wave = 12;
    recordEnd(p, s, "switchback");
    expect([p.winsByMap.switchback, p.bestByMap.switchback]).toEqual([1, 12]);
  });

  it("saves and restores the map of a run in progress, and treats an older save as Crossroads", () => {
    const s = initialState();
    s.wave = 4;
    const run = snapshotRun(s, false, "switchback");
    expect(run.mapId).toBe("switchback");
    expect(restoreRun(run).wave).toBe(4);
    const storage = new SafeStorage("maps-old", null);
    storage.set("progress-v1", { wins: 2, losses: 1, bestWave: 10, run: { wave: 3, gold: 50, keep: 12, ring: 0, towers: [null, null, null, null, null, null], goldSpent: 0, rewardUsed: false }, log: [], taught: true });
    const p = loadProgress(storage);
    expect(p.run?.mapId).toBeUndefined();
    expect(mapOf(p.run?.mapId, p.run?.quick === true)).toBe(MAP);
    expect([p.winsByMap, p.bestByMap, p.wins, p.bestWave]).toEqual([{}, {}, 2, 10]);
  });
});
