import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { generateLevel } from "./levels";
import { ACHIEVEMENTS, COLLECTION, STAT, createMeta, dailyBoardSeed, dailyShare, isReturning, recordWin, starsForUndos, streakLine, titleLine } from "./meta";
import { newState, parseLevel } from "./sim/grid";
import { solve } from "./sim/solver";

/** A Meta on a movable clock; day(n) moves to 2026-12-01 plus n days. */
function make(): { meta: Meta; day: (n: number) => void } {
  const storage = new SafeStorage("wp-meta-test", null);
  let now = new Date(2026, 11, 1, 12);
  const meta = new Meta({ gameId: "wet-paint", storage, now: () => now, collection: COLLECTION, achievements: ACHIEVEMENTS });
  return { meta, day: (n) => void (now = new Date(2026, 11, 1 + n, 12)) };
}

describe("Wet Paint meta", () => {
  it("catalogue and achievements are consistent", () => {
    expect(COLLECTION).toHaveLength(8);
    const stats = new Set<string>(Object.values(STAT));
    for (const a of ACHIEVEMENTS) expect(stats.has(a.stat), a.id).toBe(true);
  });

  it("a first-time player is not returning, and the title adds nothing for them", () => {
    const { meta } = make();
    expect(isReturning(meta)).toBe(false);
    expect(titleLine(meta)).toBe("");
    // A save from before the meta layer (a level already unlocked) counts as returning.
    expect(isReturning(meta, true)).toBe(true);
    expect(titleLine(meta, true)).toBe("Daily board open");
    recordWin(meta, { kind: "campaign", levelId: "1", undos: 0 });
    expect(isReturning(meta)).toBe(true);
    expect(titleLine(meta)).toBe("1-day streak · Daily board open");
  });

  it("stars follow the undo count", () => {
    expect([0, 1, 2, 9].map(starsForUndos)).toEqual([3, 2, 1, 1]);
  });

  it("a flawless campaign level collects its chip once; an undo does not", () => {
    const { meta } = make();
    expect(recordWin(meta, { kind: "campaign", levelId: "1", undos: 2 }).lines).toEqual([]);
    expect(meta.has("chip-1")).toBe(false);
    expect(recordWin(meta, { kind: "campaign", levelId: "1", undos: 0 }).lines).toEqual(["Paint chip 1 collected"]);
    expect(recordWin(meta, { kind: "campaign", levelId: "1", undos: 0 }).lines).toEqual([]);
    expect(meta.collectionProgress()).toEqual({ have: 1, total: 8 });
  });

  it("endless boards count as boards, endless and flawless but never as chips", () => {
    const { meta } = make();
    recordWin(meta, { kind: "endless", levelId: "g1000", undos: 0 });
    expect(meta.stat(STAT.boards)).toBe(1);
    expect(meta.stat(STAT.endless)).toBe(1);
    expect(meta.stat(STAT.flawless)).toBe(1);
    expect(meta.collected()).toEqual([]);
  });

  it("reports an achievement once, on the win that earns it", () => {
    const { meta } = make();
    const seen: string[] = [];
    for (let i = 0; i < 9; i++) seen.push(...recordWin(meta, { kind: "endless", undos: 3 }).lines);
    expect(seen).toEqual(["Achievement: Eight boards painted"]);
  });

  it("the daily counts once however often it is replayed, and keeps the fewest undos", () => {
    const { meta } = make();
    const a = recordWin(meta, { kind: "daily", undos: 3 });
    expect(a.firstDaily).toBe(true);
    const b = recordWin(meta, { kind: "daily", undos: 1 });
    expect(b.firstDaily).toBe(false);
    recordWin(meta, { kind: "daily", undos: 5 });
    expect(meta.daily()).toMatchObject({ done: true, best: 1 });
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.stat(STAT.boards)).toBe(1);
    expect(meta.stat(STAT.flawless)).toBe(0);
  });

  it("the daily board is the same all day, differs between days, and is always solvable", () => {
    const { meta, day } = make();
    const seed0 = dailyBoardSeed(meta);
    expect(dailyBoardSeed(meta)).toBe(seed0);
    expect(generateLevel(seed0)).toEqual(generateLevel(seed0));
    const seeds = new Set<number>();
    for (let n = 0; n < 30; n++) {
      day(n);
      const seed = dailyBoardSeed(meta);
      seeds.add(seed);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThan(1_000_000);
      const lv = generateLevel(seed);
      const board = parseLevel([...lv.rows]);
      expect(solve(board, 20_000), `day ${n}`).not.toBeNull();
      expect(newState(board).status).toBe("playing");
    }
    expect(seeds.size).toBe(30);
  });

  it("streak: extended by days, saved by an earned grace day, and honest when lost", () => {
    const { meta, day } = make();
    for (let n = 0; n < 7; n++) {
      day(n);
      recordWin(meta, { kind: "daily", undos: 0 });
    }
    expect(streakLine(meta)).toBe("7-day streak");
    day(8);
    expect(streakLine(meta)).toBe("7-day streak · paint a board today to keep it");
    const saved = recordWin(meta, { kind: "daily", undos: 0 });
    expect(saved.streak.kind).toBe("saved");
    expect(streakLine(meta, saved.streak)).toBe("8-day streak (grace day used)");
    day(20);
    expect(streakLine(meta)).toBe("");
    const lost = recordWin(meta, { kind: "endless", undos: 0 });
    expect(streakLine(meta, lost.streak)).toBe("1-day streak (was 8)");
  });

  it("the share text shows stars and undos and no route", () => {
    const { meta } = make();
    recordWin(meta, { kind: "daily", undos: 1 });
    expect(dailyShare(meta, 1)).toBe("Wet Paint daily 2026-12-01\nScore: ★★☆\n1 undo");
    expect(dailyShare(meta, 4)).toContain("★☆☆\n4 undos");
  });

  it("starts fresh from a garbage save", () => {
    const storage = new SafeStorage("wp-garbage", null);
    storage.set("meta", [1, 2, 3]);
    expect(createMeta(storage).streak().count).toBe(0);
  });
});
