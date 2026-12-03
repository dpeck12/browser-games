import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, BOOSTER_COST, COLLECTION, STAT, createMeta, dailyShare, kindling, recordDaily, recordLoss, recordWin, spend, titleLine } from "./meta";
import { LEVEL_COUNT } from "./levels";
import { buildingPerfect, buildingStage, clearedCount, emptyProgress, nextLevel, normalise, recordWin as recordProgress, totalStars, unlocked, villageColour } from "./progress";

const day = (d: number): Date => new Date(2026, 10, d, 12);

function metaOn(date: { now: Date }): { meta: Meta; storage: SafeStorage } {
  const storage = new SafeStorage("hearthwick-test", null);
  const meta = new Meta({ gameId: "hearthwick", storage, achievements: ACHIEVEMENTS, collection: COLLECTION, now: () => date.now });
  return { meta, storage };
}

describe("Kindling", () => {
  it("is the daily reward total less what boosters cost", () => {
    const clock = { now: day(1) };
    const { meta } = metaOn(clock);
    expect(kindling(meta)).toBe(0);
    meta.recordPlay();
    const got = meta.claimReward();
    expect(got).toBe(12);
    expect(kindling(meta)).toBe(12);
    expect(spend(meta, "mallet")).toBe(true);
    expect(kindling(meta)).toBe(12 - BOOSTER_COST.mallet);
    expect(spend(meta, "moves")).toBe(false);
    expect(kindling(meta)).toBe(2);
    expect(meta.stat(STAT.kindlingSpent)).toBe(10);
  });

  it("a second claim on the same day gives nothing, and a spend with too little changes nothing", () => {
    const clock = { now: day(1) };
    const { meta } = metaOn(clock);
    expect(meta.claimReward()).not.toBeNull();
    expect(meta.claimReward()).toBeNull();
    expect(spend(meta, "shuffle")).toBe(true);
    expect(spend(meta, "shuffle")).toBe(false);
    expect(meta.stat(STAT.kindlingSpent)).toBe(10);
  });

  it("the balance survives a reload", () => {
    const clock = { now: day(1) };
    const { meta, storage } = metaOn(clock);
    meta.claimReward();
    spend(meta, "shuffle");
    const again = new Meta({ gameId: "hearthwick", storage, achievements: ACHIEVEMENTS, collection: COLLECTION, now: () => clock.now });
    expect(kindling(again)).toBe(kindling(meta));
  });
});

describe("meta hooks", () => {
  const summary = { stars: 3, buildingDone: false, buildingPerfect: false, matches: 40, bestCascade: 3, ropes: 1, hearths: 0, cleared: 1, stars3Total: 1 };

  it("a win counts as a day played and feeds the counters", () => {
    const { meta } = metaOn({ now: day(2) });
    recordWin(meta, summary, 0);
    expect(meta.streak().count).toBe(1);
    expect(meta.stat(STAT.matches)).toBe(40);
    expect(meta.stat(STAT.levels)).toBe(1);
    expect(meta.stat(STAT.bestCascade)).toBe(3);
    expect(meta.stat(STAT.ropes)).toBe(1);
  });

  it("finishing a building collects it, and three stars on all four collects its furnishing", () => {
    const { meta } = metaOn({ now: day(2) });
    const lines = recordWin(meta, { ...summary, buildingDone: true, buildingPerfect: true }, 0);
    expect(lines.some((l) => l.includes("Bakery is mended"))).toBe(true);
    expect(meta.has("b1")).toBe(true);
    expect(meta.has("f1")).toBe(true);
    // Again: nothing new to collect.
    expect(recordWin(meta, { ...summary, buildingDone: true, buildingPerfect: true }, 0).filter((l) => l.includes("mended"))).toEqual([]);
  });

  it("achievements unlock at their targets", () => {
    const { meta } = metaOn({ now: day(2) });
    const lines = recordWin(meta, { ...summary, matches: 600, bestCascade: 4 }, 0);
    expect(lines).toContain("Achievement: 500 tiles matched");
    expect(lines).toContain("Achievement: A four-step cascade");
  });

  it("a lost level still counts as a day played", () => {
    const { meta } = metaOn({ now: day(2) });
    recordLoss(meta, 20, 2);
    expect(meta.streak().count).toBe(1);
    expect(meta.stat(STAT.matches)).toBe(20);
  });

  it("the daily board: first result gives a streak day and a counter, a second only raises the best", () => {
    const { meta } = metaOn({ now: day(3) });
    const first = recordDaily(meta, 900, { tiles: 50, bestCascade: 2, ropes: 0, hearths: 0 });
    expect(first.first).toBe(true);
    expect(meta.stat(STAT.dailies)).toBe(1);
    const second = recordDaily(meta, 1200, { tiles: 40, bestCascade: 3, ropes: 0, hearths: 0 });
    expect(second.first).toBe(false);
    expect(second.best).toBe(1200);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(second.lines[0]).toContain("New daily best");
  });

  it("share text has the score and no link", () => {
    const { meta } = metaOn({ now: day(3) });
    const text = dailyShare(meta, 1200, 5);
    expect(text).toContain("Hearthwick Daily");
    expect(text).toContain("Score: 1200");
    expect(text).toContain("Best cascade x5");
    expect(text).not.toMatch(/https?:/);
  });

  it("the title line speaks of the streak and the daily", () => {
    const { meta } = metaOn({ now: day(3) });
    expect(titleLine(meta)).toContain("start a streak");
    recordDaily(meta, 100, { tiles: 1, bestCascade: 1, ropes: 0, hearths: 0 });
    expect(titleLine(meta)).toContain("Daily board done");
    expect(titleLine(meta, false)).not.toContain("aily");
  });

  it("createMeta builds a Meta with the collection and the twelve achievements", () => {
    const m = createMeta(new SafeStorage("hearthwick-test2", null));
    expect(m.achievements().length).toBe(12);
    // 9 buildings, 9 furnishings, 6 decorations (#314).
    expect(m.collectionProgress().total).toBe(24);
  });
});

describe("progress save", () => {
  it("a missing, corrupt or future save gives a fresh one and never throws", () => {
    for (const raw of [null, undefined, "x", 5, [], {}, { v: 2, stars: [3] }, { v: 1, stars: "no" }]) {
      const p = normalise(raw);
      expect(p.stars.length).toBe(LEVEL_COUNT);
      expect(clearedCount(p)).toBe(0);
    }
  });

  it("values are clamped", () => {
    const p = normalise({ v: 1, stars: [9, -4, 2.7], best: [1e12, "a", 5], reducedMotion: 1 });
    expect(p.stars.slice(0, 3)).toEqual([3, 0, 2]);
    expect(p.best[0]).toBe(10_000_000);
    expect(p.best[1]).toBe(0);
    expect(p.reducedMotion).toBe(false);
  });

  it("levels unlock in order, stars and best only go up", () => {
    const p = emptyProgress();
    expect(unlocked(p, 1)).toBe(true);
    expect(unlocked(p, 2)).toBe(false);
    expect(nextLevel(p)).toBe(1);
    expect(recordProgress(p, 1, 2, 500)).toBe(true);
    expect(unlocked(p, 2)).toBe(true);
    expect(nextLevel(p)).toBe(2);
    expect(recordProgress(p, 1, 1, 100)).toBe(false);
    expect(p.stars[0]).toBe(2);
    expect(p.best[0]).toBe(500);
    expect(totalStars(p)).toBe(2);
  });

  it("buildings, perfect buildings and village colour follow the stars", () => {
    const p = emptyProgress();
    for (let n = 1; n <= 4; n++) recordProgress(p, n, 3, 100);
    expect(buildingStage(p, 0)).toBe(4);
    expect(buildingPerfect(p, 0)).toBe(true);
    expect(buildingStage(p, 1)).toBe(0);
    expect(villageColour(p)).toBeCloseTo(4 / 36, 6);
    recordProgress(p, 5, 1, 10);
    expect(buildingPerfect(p, 1)).toBe(false);
  });

  it("clearing every level leaves Continue on the last one", () => {
    const p = emptyProgress();
    for (let n = 1; n <= LEVEL_COUNT; n++) recordProgress(p, n, 1, 1);
    expect(nextLevel(p)).toBe(LEVEL_COUNT);
  });
});
