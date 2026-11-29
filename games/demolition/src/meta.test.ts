import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { ACHIEVEMENTS, COLLECTION, STAT, createMeta, dailyButtonLabel, dailyShare, isReturning, recordClear, streakLine } from "./meta";
import type { Result } from "./sim/world";

/** A Meta on a movable clock; day(n) moves to 2026-12-01 plus n days. */
function make(): { meta: Meta; day: (n: number) => void } {
  const storage = new SafeStorage("tc-meta-test", null);
  let now = new Date(2026, 11, 1, 12);
  const meta = new Meta({ gameId: "topple-crew", storage, now: () => now, collection: COLLECTION, achievements: ACHIEVEMENTS });
  return { meta, day: (n) => void (now = new Date(2026, 11, 1 + n, 12)) };
}

const result = (over: Partial<Result> = {}): Result => ({ onTarget: 6, total: 6, cleared: true, cottageSafe: true, chargesUsed: 1, stars: 3, ...over });
const campaign = (meta: Meta, i: number, r: Result = result()) => recordClear(meta, { kind: "campaign", levelId: LEVELS[i]!.id, levelIndex: i, result: r });
const daily = (meta: Meta, r: Result = result()) => recordClear(meta, { kind: "daily", result: r });

describe("Topple Crew meta", () => {
  it("catalogue and achievements are consistent", () => {
    expect(COLLECTION).toHaveLength(LEVELS.length);
    const stats = new Set<string>(Object.values(STAT));
    for (const a of ACHIEVEMENTS) expect(stats.has(a.stat), a.id).toBe(true);
    expect(ACHIEVEMENTS.find((a) => a.id === "site-closed")!.target).toBe(LEVELS.length);
  });

  it("a first-time player is not returning, until the first clear", () => {
    const { meta } = make();
    expect(isReturning(meta)).toBe(false);
    // A save from before the meta layer (a level already unlocked) counts as returning.
    expect(isReturning(meta, true)).toBe(true);
    campaign(meta, 0);
    expect(isReturning(meta)).toBe(true);
  });

  it("a three-star campaign clear earns that level's hat once; fewer stars do not", () => {
    const { meta } = make();
    expect(campaign(meta, 0, result({ stars: 2 })).lines).toEqual([]);
    expect(meta.has("hat-d1-01")).toBe(false);
    expect(campaign(meta, 0).lines).toContain("Gold hat collected");
    expect(campaign(meta, 0).lines).not.toContain("Gold hat collected");
    expect(meta.collectionProgress()).toEqual({ have: 1, total: LEVELS.length });
  });

  it("counts clears, three-star jobs and untouched cottages", () => {
    const { meta } = make();
    campaign(meta, 0);
    campaign(meta, 1, result({ stars: 1, cottageSafe: false }));
    expect(meta.stat(STAT.clears)).toBe(2);
    expect(meta.stat(STAT.threeStars)).toBe(1);
    expect(meta.stat(STAT.spared)).toBe(1);
  });

  it("the whole-campaign achievement comes from the furthest level cleared, once", () => {
    const { meta } = make();
    expect(campaign(meta, LEVELS.length - 2).lines).not.toContain("Achievement: Every campaign level cleared");
    expect(campaign(meta, LEVELS.length - 1).lines).toContain("Achievement: Every campaign level cleared");
    expect(campaign(meta, LEVELS.length - 1).lines).not.toContain("Achievement: Every campaign level cleared");
  });

  it("a daily counts once for the counters however often it is retried, and keeps the best stars", () => {
    const { meta } = make();
    const a = daily(meta, result({ stars: 1 }));
    expect(a.first).toBe(true);
    const b = daily(meta, result({ stars: 3 }));
    expect(b.first).toBe(false);
    daily(meta, result({ stars: 2 }));
    expect(meta.daily()).toMatchObject({ done: true, best: 3 });
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.stat(STAT.clears)).toBe(1);
    expect(meta.stat(STAT.threeStars)).toBe(0);
    expect(meta.collected()).toEqual([]);
    expect(dailyButtonLabel(meta)).toBe("Daily done");
  });

  it("achievements are reported once, on the clear that earns them", () => {
    const { meta } = make();
    const seen: string[] = [];
    for (let i = 0; i < 11; i++) seen.push(...campaign(meta, 0, result({ stars: 1, cottageSafe: false })).lines);
    expect(seen).toEqual(["Achievement: Ten jobs cleared"]);
  });

  it("streak: saved by an earned grace day, then honest when lost", () => {
    const { meta, day } = make();
    expect(dailyButtonLabel(meta)).toBe("Daily job");
    for (let n = 0; n < 7; n++) {
      day(n);
      daily(meta);
    }
    expect(streakLine(meta)).toBe("7-day streak");
    day(8);
    expect(streakLine(meta)).toBe("7-day streak · clear a job today to keep it");
    const saved = daily(meta);
    expect(streakLine(meta, saved.streak)).toBe("8-day streak (grace day used)");
    day(30);
    expect(streakLine(meta)).toBe("");
    const lost = campaign(meta, 0);
    expect(streakLine(meta, lost.streak)).toBe("1-day streak (was 8)");
  });

  it("the share text shows stars and charges, never where they went", () => {
    const { meta } = make();
    const r = result({ stars: 2, chargesUsed: 2, cottageSafe: false });
    daily(meta, r);
    expect(dailyShare(meta, r, 3)).toBe("Topple Crew daily 2026-12-01\nScore: ★★☆\n2 of 3 charges · cottage dented");
  });

  it("starts fresh from a garbage save", () => {
    const storage = new SafeStorage("tc-garbage", null);
    storage.set("meta", 42);
    expect(createMeta(storage).streak().count).toBe(0);
  });
});
