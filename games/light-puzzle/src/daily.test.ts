import { describe, expect, it } from "vitest";
import { dailyLevel, dayKey, dayNumber, recordDaily } from "./daily";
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

  // One test per entry, so each search has the suite's normal timeout to itself. One test over the whole pool needed
  // a hard-coded 120 s that a loaded machine could still exceed (a slow run of one search failed all of them).
  describe.each(DAILY_POOL.map((e) => [e.seed, e] as const))("entry seed %s", (_seed, e) => {
    it("parses, starts unsolved, and is solvable at exactly its par in a small search", () => {
      const lv = parseLevel({ id: "d", name: "d", par: e.par, map: e.map });
      expect(isSolved(lv, initialBoard(lv))).toBe(false);
      const r = solve(lv);
      expect(r.minMoves).toBe(e.par);
      expect(r.states).toBeLessThanOrEqual(60_000);
    });
  });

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

describe("daily saves", () => {
  it("keeps the fewest moves per date and ignores a worse replay", () => {
    const p = fresh();
    expect(recordDaily(p, "2026-12-01", 8)).toBe(true);
    expect(recordDaily(p, "2026-12-01", 9)).toBe(false);
    expect(recordDaily(p, "2026-12-01", 7)).toBe(true);
    expect(p.dailyDone["2026-12-01"]).toBe(7);
  });

  it("keeps only the newest 30 days", () => {
    const p = fresh();
    for (let d = 1; d <= 40; d++) recordDaily(p, dayKey(new Date(2027, 0, d)), 7);
    expect(Object.keys(p.dailyDone)).toHaveLength(30);
  });

  it("loads an old save (no daily fields, or the old streak fields) with the daily state that remains", () => {
    const p = loadProgress({ get: () => ({ unlocked: 3, best: { a: 2 }, dailyStreak: 4, dailyLast: "2026-12-01" }) } as never);
    expect(p.unlocked).toBe(3);
    expect(p.dailyDone).toEqual({});
    expect(p).not.toHaveProperty("dailyStreak");
  });
});
