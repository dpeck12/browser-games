import { describe, expect, it } from "vitest";
import { dailyLevel, dayKey, dayNumber, liveStreak, recordDaily } from "./daily";
import { DAILY_POOL } from "./daily-pool";
import { loadProgress, type Progress } from "./progress";
import { initialBoard, isSolved } from "./sim/board";
import { parseLevel } from "./sim/parse";
import { solve } from "./sim/solver";

const fresh = (): Progress => loadProgress({ get: (_k: string, d: unknown) => d } as never);

describe("daily pool", () => {
  it("has enough levels for a month without repeats", () => {
    expect(DAILY_POOL.length).toBeGreaterThanOrEqual(30);
  });

  it("every entry parses, starts unsolved, and is solvable at exactly its par in a small search", () => {
    for (const e of DAILY_POOL) {
      const lv = parseLevel({ id: "d", name: "d", par: e.par, map: e.map });
      expect(isSolved(lv, initialBoard(lv)), `seed ${e.seed}`).toBe(false);
      const r = solve(lv);
      expect(r.minMoves, `seed ${e.seed}`).toBe(e.par);
      expect(r.states, `seed ${e.seed}`).toBeLessThanOrEqual(60_000);
    }
  }, 120_000);

  it("has no duplicate maps", () => {
    expect(new Set(DAILY_POOL.map((e) => e.map)).size).toBe(DAILY_POOL.length);
  });
});

describe("dailyLevel", () => {
  it("is the same for the same date and changes the next day", () => {
    expect(dailyLevel("2026-12-01").pieces).toEqual(dailyLevel("2026-12-01").pieces);
    expect(dailyLevel("2026-12-01").id).toBe("daily-2026-12-01");
    const a = DAILY_POOL.length;
    expect(dailyLevel("2026-12-01").par).toBe(DAILY_POOL[dayNumber("2026-12-01") % a]!.par);
  });

  it("does not repeat a level within one pool cycle", () => {
    const maps = new Set<string>();
    for (let i = 0; i < DAILY_POOL.length; i++) maps.add(DAILY_POOL[(dayNumber("2026-12-01") + i) % DAILY_POOL.length]!.map);
    expect(maps.size).toBe(DAILY_POOL.length);
  });
});

describe("dayKey and dayNumber", () => {
  it("round-trips local dates and counts calendar days across a month end", () => {
    expect(dayKey(new Date(2026, 11, 3))).toBe("2026-12-03");
    expect(dayNumber("2026-12-01") - dayNumber("2026-11-30")).toBe(1);
    expect(dayNumber("2027-03-01") - dayNumber("2027-02-28")).toBe(1);
  });
});

describe("daily streak and saves", () => {
  it("counts consecutive days, restarts after a gap, and ignores a replay of the same day", () => {
    const p = fresh();
    expect(recordDaily(p, "2026-12-01", 8)).toBe(true);
    expect(p.dailyStreak).toBe(1);
    recordDaily(p, "2026-12-02", 9);
    expect(p.dailyStreak).toBe(2);
    expect(recordDaily(p, "2026-12-02", 9)).toBe(false);
    expect(recordDaily(p, "2026-12-02", 7)).toBe(true);
    expect(p.dailyStreak).toBe(2);
    recordDaily(p, "2026-12-05", 6);
    expect(p.dailyStreak).toBe(1);
  });

  it("shows a live streak only if the last solve was today or yesterday", () => {
    const p = fresh();
    recordDaily(p, "2026-12-01", 8);
    recordDaily(p, "2026-12-02", 8);
    expect(liveStreak(p, "2026-12-02")).toBe(2);
    expect(liveStreak(p, "2026-12-03")).toBe(2);
    expect(liveStreak(p, "2026-12-04")).toBe(0);
  });

  it("keeps only the newest 30 days", () => {
    const p = fresh();
    for (let d = 1; d <= 40; d++) recordDaily(p, dayKey(new Date(2027, 0, d)), 7);
    expect(Object.keys(p.dailyDone)).toHaveLength(30);
    expect(p.dailyStreak).toBe(40);
  });

  it("loads an old save (no daily fields) with empty daily state", () => {
    const p = loadProgress({ get: () => ({ unlocked: 3, best: { a: 2 } }) } as never);
    expect(p.unlocked).toBe(3);
    expect(p.dailyDone).toEqual({});
    expect(p.dailyStreak).toBe(0);
    expect(p.dailyLast).toBe("");
  });
});
