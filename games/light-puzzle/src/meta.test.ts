import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { ACHIEVEMENTS, COLLECTION, STAT, createMeta, dailyLine, dailyShare, dailyStreakLine, recordSolveMeta, worldSolved } from "./meta";
import { loadProgress, recordSolve } from "./progress";

/** A Meta on a movable clock. */
function make(start = new Date(2026, 11, 1, 12)): { meta: Meta; day: (n: number) => void; storage: SafeStorage } {
  const storage = new SafeStorage("bb-meta-test", null);
  let now = start;
  const build = (): Meta => new Meta({ gameId: "light-puzzle", storage, now: () => now, collection: COLLECTION, achievements: ACHIEVEMENTS });
  const holder = { meta: build(), storage, day: (n: number) => void (now = new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 12)) };
  return holder;
}

const progress = () => loadProgress(new SafeStorage("bb-progress-test", null));

/** Solve level `i` the way play.ts does: update progress, then the meta. */
function solveLevel(meta: Meta, p: ReturnType<typeof progress>, i: number, moves: number) {
  const lv = LEVELS[i]!;
  const prevBest = p.best[lv.id];
  recordSolve(p, lv.id, moves, i, LEVELS.length);
  return recordSolveMeta(meta, p, LEVELS, { daily: false, moves, par: lv.par, prevBest });
}

describe("Beam Blend meta", () => {
  it("every achievement watches a counter the game bumps, and badges match the worlds", () => {
    const stats = new Set<string>(Object.values(STAT));
    for (const a of ACHIEVEMENTS) expect(stats.has(a.stat), a.id).toBe(true);
    expect(COLLECTION).toHaveLength(Math.ceil(LEVELS.length / 10));
    // The star achievements cannot ask for more stars than exist.
    for (const a of ACHIEVEMENTS.filter((x) => x.stat === STAT.stars)) expect(a.target).toBeLessThanOrEqual(LEVELS.length * 3);
  });

  it("a level solve counts as playing today but is not a daily", () => {
    const { meta } = make();
    const p = progress();
    solveLevel(meta, p, 0, LEVELS[0]!.par);
    expect(meta.streak().count).toBe(1);
    expect(meta.daily().done).toBe(false);
    expect(meta.stat(STAT.solves)).toBe(1);
  });

  it("counts a level once however often it is replayed, and a perfect once", () => {
    const { meta } = make();
    const p = progress();
    const par = LEVELS[0]!.par;
    solveLevel(meta, p, 0, par + 3);
    solveLevel(meta, p, 0, par + 2);
    expect(meta.stat(STAT.solves)).toBe(1);
    expect(meta.stat(STAT.perfects)).toBe(0);
    solveLevel(meta, p, 0, par);
    solveLevel(meta, p, 0, par);
    expect(meta.stat(STAT.perfects)).toBe(1);
  });

  it("raises the star counter and unlocks the ten-star achievement", () => {
    const { meta } = make();
    const p = progress();
    const won: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = solveLevel(meta, p, i, LEVELS[i]!.par);
      won.push(...r.lines.filter((l) => l.startsWith("Achievement")));
    }
    expect(won).toContain("Achievement: Ten stars");
    expect(meta.stat(STAT.stars)).toBe(30);
    expect(meta.hasAchievement("stars-10")).toBe(true);
    // Reported once only.
    expect(solveLevel(meta, p, 0, LEVELS[0]!.par).lines.filter((l) => l.includes("Ten stars"))).toEqual([]);
  });

  it("awards the world badge when the last level of a world is solved, once", () => {
    const { meta } = make();
    const p = progress();
    for (let i = 0; i < 9; i++) solveLevel(meta, p, i, LEVELS[i]!.par + 5);
    expect(worldSolved(p, LEVELS, 0)).toBe(false);
    expect(meta.has("world-1")).toBe(false);
    const last = solveLevel(meta, p, 9, LEVELS[9]!.par + 5);
    expect(worldSolved(p, LEVELS, 0)).toBe(true);
    expect(last.lines).toContain("Badge: world 1 cleared");
    expect(meta.has("world-1")).toBe(true);
    expect(solveLevel(meta, p, 9, LEVELS[9]!.par).lines).not.toContain("Badge: world 1 cleared");
    expect(meta.collectionProgress()).toEqual({ have: 1, total: COLLECTION.length });
  });

  it("a daily counts once for the achievement, keeps the fewest moves and extends the streak across days", () => {
    const { meta, day } = make();
    const p = progress();
    const daily = (moves: number) => recordSolveMeta(meta, p, LEVELS, { daily: true, moves, par: 7, prevBest: undefined });
    daily(9);
    daily(7);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.daily().best).toBe(7);
    day(1);
    expect(daily(8).streak).toMatchObject({ kind: "extended", count: 2 });
    expect(dailyStreakLine(meta, { kind: "extended", count: 2 })).toBe("Daily streak: 2 days");
  });

  it("a missed day is covered by a grace day only after one has been earned, and the line says so", () => {
    const { meta, day } = make();
    const p = progress();
    // Seven days in a row earns one grace day.
    for (let d = 0; d < 7; d++) {
      day(d);
      recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    }
    expect(meta.streak().grace).toBe(1);
    day(9); // last played day 6: two days missed, one grace day is not enough
    expect(meta.streak().status).toBe("broken");
    day(8); // one day missed: the grace day covers it
    expect(meta.streak().status).toBe("protected");
    const r = recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    expect(r.streak.kind).toBe("saved");
    expect(dailyStreakLine(meta, r.streak)).toBe("Daily streak: 8 days (grace day used)");
  });

  it("a broken streak starts again at 1 and says what it was", () => {
    const { meta, day } = make();
    const p = progress();
    recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    day(1);
    recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    day(6);
    const r = recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    expect(r.streak).toMatchObject({ kind: "reset", count: 1, previous: 2 });
    expect(dailyStreakLine(meta, r.streak)).toBe("Daily streak: 1 day (was 2)");
  });

  it("describes the daily on the select screen without a dark pattern", () => {
    const { meta, day } = make();
    const p = progress();
    expect(dailyLine(meta)).toBe("New puzzle every day");
    recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    expect(dailyLine(meta)).toBe("Done today · 1 day streak");
    day(1);
    expect(dailyLine(meta)).toBe("1 day streak · play today");
  });

  it("the share text shows moves against par and stars, never the solution", () => {
    const { meta, day } = make();
    const p = progress();
    recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 7, par: 7, prevBest: undefined });
    expect(dailyShare(meta, 7, 7)).toBe("Beam Blend daily 2026-12-01\nScore: 7 moves (par 7)\n★★★");
    day(1);
    recordSolveMeta(meta, p, LEVELS, { daily: true, moves: 1, par: 1, prevBest: undefined });
    expect(dailyShare(meta, 1, 1)).toContain("Streak: 2 days");
    expect(dailyShare(meta, 12, 7)).toContain("Score: 12 moves (par 7)");
    expect(dailyShare(meta, 12, 7)).toContain("★☆☆");
  });

  it("survives a garbage save", () => {
    const storage = new SafeStorage("bb-garbage", null);
    storage.set("meta", { v: 9, streak: "x", collected: [1, "world-9", "world-1"] });
    const meta = createMeta(storage);
    expect(meta.streak().count).toBe(0);
    expect(meta.collected()).toEqual(["world-1"]);
  });
});
