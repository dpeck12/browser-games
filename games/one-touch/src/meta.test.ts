import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { SKINS, createMeta, dailyLevelIndex, isReturning, nextSkin, recordClear, savedSkin, saveSkin, stars, streakLine, unlockedSkins } from "./meta";
import { loadProgress, recordFinish } from "./progress";

const store = () => new SafeStorage("gust-meta-test", null);
const clear = (over: Partial<Parameters<typeof recordClear>[1]> = {}) => ({ firstClear: true, attempts: 1, clearedCount: 1, daily: false, ...over });

describe("Gust meta", () => {
  it("a new save is not 'returning': nothing of the loop shows before the first clear", () => {
    const s = store();
    const p = loadProgress(s);
    expect(isReturning(p)).toBe(false);
    recordFinish(p, LEVELS[0]!.id, 0, LEVELS.length);
    expect(isReturning(p)).toBe(true);
  });

  it("scores a flight in stars: 5 on the first, one fewer each time, never below 1", () => {
    expect([1, 2, 3, 5, 6, 40].map(stars)).toEqual([5, 4, 3, 1, 1, 1]);
    expect(stars(0)).toBe(5);
  });

  it("picks the daily level from the levels the player has reached, the same all day", () => {
    const m = createMeta(store());
    expect(dailyLevelIndex(m, 0, LEVELS.length)).toBe(0);
    for (const reach of [1, 4, 14, 99]) {
      const i = dailyLevelIndex(m, reach, LEVELS.length);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThanOrEqual(Math.min(reach, LEVELS.length - 1));
      expect(dailyLevelIndex(m, reach, LEVELS.length)).toBe(i);
    }
  });

  it("a normal clear starts the streak and the history, not the daily", () => {
    const m = createMeta(store());
    expect(streakLine(m)).toBe("");
    recordClear(m, clear());
    expect(m.streak().count).toBe(1);
    expect(m.daily().done).toBe(false);
    expect(streakLine(m)).toBe("Streak: 1 day");
  });

  it("a daily clear sets the daily and counts it once", () => {
    const m = createMeta(store());
    const a = recordClear(m, clear({ daily: true, attempts: 2 }));
    expect(a.lines[0]).toBe("Daily flight: 4 of 5");
    expect(m.daily()).toMatchObject({ done: true, best: 4 });
    recordClear(m, clear({ daily: true, firstClear: false, attempts: 1 }));
    expect(m.stat("dailies")).toBe(1);
  });

  it("unlocks a kite with its achievement and says so once", () => {
    const m = createMeta(store());
    expect(unlockedSkins(m).map((s) => s.id)).toEqual(["orchid"]);
    const r = recordClear(m, clear({ clearedCount: 5, firstClear: true, attempts: 3 }));
    expect(r.lines).toEqual(["Achievement: Five levels cleared", "New kite: Sky"]);
    expect(r.newSkins).toEqual(["sky"]);
    expect(recordClear(m, clear({ clearedCount: 5, firstClear: false })).lines).toEqual([]);
  });

  it("counts first-try clears only on a first clear in one flight", () => {
    const m = createMeta(store());
    recordClear(m, clear({ attempts: 2 }));
    recordClear(m, clear({ firstClear: false }));
    expect(m.stat("firstTry")).toBe(0);
    for (let i = 0; i < 5; i++) recordClear(m, clear());
    expect(m.hasAchievement("first-try-5")).toBe(true);
  });

  it("every skin is reachable: each unlocking achievement exists", () => {
    const m = createMeta(store());
    const ids = new Set(m.achievements().map((a) => a.def.id));
    for (const s of SKINS) if (s.from) expect(ids.has(s.from)).toBe(true);
  });

  it("remembers the chosen kite, falls back when it is locked or unknown, and cycles through unlocked ones", () => {
    const s = store();
    const m = createMeta(s);
    expect(savedSkin(m, s)).toBe("orchid");
    saveSkin(s, "glow");
    expect(savedSkin(m, s)).toBe("orchid");
    saveSkin(s, "nope");
    expect(savedSkin(m, s)).toBe("orchid");
    recordClear(m, clear({ clearedCount: 5 }));
    expect(nextSkin(m, "orchid").id).toBe("sky");
    expect(nextSkin(m, "sky").id).toBe("orchid");
    saveSkin(s, "sky");
    expect(savedSkin(m, s)).toBe("sky");
  });

  it("survives a blocked or garbage save", () => {
    const s = new SafeStorage("gust-garbage", { getItem: () => "{not json", setItem: () => { throw new Error("blocked"); }, removeItem: () => undefined });
    const m = createMeta(s);
    expect(() => recordClear(m, clear())).not.toThrow();
    expect(savedSkin(m, s)).toBe("orchid");
  });
});
