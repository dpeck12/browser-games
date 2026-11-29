import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, COLLECTION, STAT, createMeta, dailyShare, isReturning, recordRun, seedFor, streakLine, titleLine, unlockShape, type RunSummary } from "./meta";
import { newGame, SHAPES } from "./sim/board";

/** A Meta on a movable clock; day(n) moves to 2026-12-01 plus n days. */
function make(): { meta: Meta; day: (n: number) => void } {
  const storage = new SafeStorage("bs-meta-test", null);
  let now = new Date(2026, 11, 1, 12);
  const meta = new Meta({ gameId: "block-spin", storage, now: () => now, collection: COLLECTION, achievements: ACHIEVEMENTS });
  return { meta, day: (n) => void (now = new Date(2026, 11, 1 + n, 12)) };
}

const run = (over: Partial<RunSummary> = {}): RunSummary => ({ score: 100, placed: 30, turns: 4, turnClears: 0, newShapes: 0, daily: false, ...over });

describe("Block Spin meta", () => {
  it("catalogue and achievements are consistent", () => {
    expect(COLLECTION).toHaveLength(SHAPES.length);
    const stats = new Set<string>(Object.values(STAT));
    for (const a of ACHIEVEMENTS) expect(stats.has(a.stat), a.id).toBe(true);
    const all = ACHIEVEMENTS.find((a) => a.id === "shapes-all")!;
    expect(all.target).toBe(SHAPES.length);
  });

  it("a first-time player is not returning and the title adds nothing", () => {
    const { meta } = make();
    expect(isReturning(meta)).toBe(false);
    expect(titleLine(meta)).toBe("");
    // A save from before the meta layer (a best score already saved) counts as returning.
    expect(isReturning(meta, true)).toBe(true);
    expect(titleLine(meta, true)).toBe("Daily board open");
    recordRun(meta, run());
    expect(isReturning(meta)).toBe(true);
    expect(titleLine(meta)).toBe("1-day streak · Daily board open");
  });

  it("the daily seed is the date seed and the same piece sequence starts every game on that day", () => {
    const { meta, day } = make();
    expect(seedFor(meta, true)).toBe(meta.daily().seed);
    expect(seedFor(meta, false, () => 0.5)).toBe(500_000_000);
    const a = newGame(seedFor(meta, true));
    const b = newGame(seedFor(meta, true));
    expect(a.tray.map((p) => SHAPES.indexOf(p.shape))).toEqual(b.tray.map((p) => SHAPES.indexOf(p.shape)));
    const before = seedFor(meta, true);
    day(1);
    expect(seedFor(meta, true)).not.toBe(before);
  });

  it("the shape book takes a shape once, and ignores an index that is not a shape", () => {
    const { meta } = make();
    expect(unlockShape(meta, 3)).toBe(true);
    expect(unlockShape(meta, 3)).toBe(false);
    expect(unlockShape(meta, -1)).toBe(false);
    expect(unlockShape(meta, SHAPES.length)).toBe(false);
    expect(meta.collectionProgress()).toEqual({ have: 1, total: SHAPES.length });
  });

  it("a run reports the new shapes and the shape achievements once", () => {
    const { meta } = make();
    for (let i = 0; i < 12; i++) unlockShape(meta, i);
    const r = recordRun(meta, run({ newShapes: 12 }));
    expect(r.lines).toContain("12 new shapes in the book (12 / " + SHAPES.length + ")");
    expect(r.lines).toContain("Achievement: Twelve shapes in the book");
    expect(recordRun(meta, run()).lines.filter((l) => l.includes("Twelve"))).toEqual([]);
    for (let i = 12; i < SHAPES.length; i++) unlockShape(meta, i);
    expect(recordRun(meta, run({ newShapes: SHAPES.length - 12 })).lines).toContain("Achievement: Every shape in the book");
  });

  it("score, turns and totals feed the achievements", () => {
    const { meta } = make();
    expect(recordRun(meta, run({ score: 499 })).lines.filter((l) => l.startsWith("Achievement"))).toEqual([]);
    expect(recordRun(meta, run({ score: 520 })).lines).toContain("Achievement: Score 500");
    expect(recordRun(meta, run({ turns: 10 })).lines).toContain("Achievement: Ten turns in one run");
    for (let i = 0; i < 5; i++) recordRun(meta, run({ turnClears: 2 }));
    expect(meta.hasAchievement("turn-clears-10")).toBe(true);
    expect(meta.stat(STAT.pieces)).toBe(30 * 8);
  });

  it("a normal run goes to the history and the streak, not the daily", () => {
    const { meta } = make();
    recordRun(meta, run({ score: 77 }));
    expect(meta.history().map((h) => h.score)).toEqual([77]);
    expect(meta.daily().done).toBe(false);
    expect(meta.streak().count).toBe(1);
  });

  it("a daily keeps the best score and counts once", () => {
    const { meta } = make();
    const a = recordRun(meta, run({ score: 300, daily: true }));
    expect(a).toMatchObject({ firstDaily: true, dailyBest: 300 });
    expect(a.lines[0]).toBe("Daily best: 300");
    const b = recordRun(meta, run({ score: 200, daily: true }));
    expect(b).toMatchObject({ firstDaily: false, dailyBest: 300 });
    const c = recordRun(meta, run({ score: 450, daily: true }));
    expect(c.lines[0]).toBe("New daily best: 450");
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.stat(STAT.runs)).toBe(3);
  });

  it("streak: saved by an earned grace day, then honest when lost", () => {
    const { meta, day } = make();
    for (let n = 0; n < 7; n++) {
      day(n);
      recordRun(meta, run({ daily: true }));
    }
    expect(streakLine(meta)).toBe("7-day streak");
    day(8);
    expect(streakLine(meta)).toBe("7-day streak · play today to keep it");
    const saved = recordRun(meta, run({ daily: true }));
    expect(streakLine(meta, saved.streak)).toBe("8-day streak (grace day used)");
    day(30);
    expect(streakLine(meta)).toBe("");
    const lost = recordRun(meta, run());
    expect(streakLine(meta, lost.streak)).toBe("1-day streak (was 8)");
  });

  it("the share text shows the score, pieces and turns, never the moves", () => {
    const { meta } = make();
    recordRun(meta, run({ score: 321, placed: 40, turns: 1, daily: true }));
    expect(dailyShare(meta, 321, 40, 1)).toBe("Block Spin daily 2026-12-01\nScore: 321\n40 pieces · 1 turn");
  });

  it("starts fresh from a garbage save", () => {
    const storage = new SafeStorage("bs-garbage", null);
    storage.set("meta", { collected: ["shape-1", "shape-999"], stats: { runs: "x" } });
    const meta = createMeta(storage);
    expect(meta.collected()).toEqual(["shape-1"]);
    expect(meta.stat(STAT.runs)).toBe(0);
  });
});
