import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, createMeta, recordRun, seedFor, titleLine } from "./meta";

const make = () => createMeta(new SafeStorage("pd-test", null));
const run = (score: number, height = 5, bestStreak = 0) => ({ score, height, perfects: bestStreak, bestStreak });

describe("Perfect Drop meta", () => {
  it("uses the date seed for the daily tower and a random one otherwise", () => {
    const m = make();
    expect(seedFor(m, true)).toBe(m.daily().seed % 1_000_000);
    expect(seedFor(m, true)).toBe(seedFor(m, true));
    expect(seedFor(m, false, () => 0.5)).toBe(500_000);
    expect(seedFor(m, true)).toBeLessThan(1_000_000);
  });

  it("a normal run goes to the history and the streak, not the daily", () => {
    const m = make();
    recordRun(m, run(12), false);
    expect(m.history().map((h) => h.score)).toEqual([12]);
    expect(m.daily().done).toBe(false);
    expect(m.streak().count).toBe(1);
  });

  it("a daily run sets the daily best, counts the daily once, and keeps the best on a retry", () => {
    const m = make();
    const a = recordRun(m, run(30), true);
    expect(a.firstDaily).toBe(true);
    expect(a.lines[0]).toBe("Daily best: 30");
    const b = recordRun(m, run(20), true);
    expect(b).toMatchObject({ firstDaily: false, dailyBest: 30 });
    const c = recordRun(m, run(45), true);
    expect(c.lines[0]).toBe("New daily best: 45");
    expect(m.stat("dailies")).toBe(1);
    expect(m.stat("runs")).toBe(3);
  });

  it("reports achievements once, as end-screen lines", () => {
    const m = make();
    expect(recordRun(m, run(10, 5, 4), false).lines).toEqual([]);
    expect(recordRun(m, run(10, 5, 5), false).lines).toEqual(["Achievement: Five perfect in a row"]);
    expect(recordRun(m, run(10, 5, 5), false).lines).toEqual([]);
    expect(recordRun(m, run(99, 25, 5), false).lines).toEqual(["Achievement: A 25-block tower"]);
  });

  it("unlocks the block count from totals across runs", () => {
    const m = make();
    for (let i = 0; i < 19; i++) recordRun(m, run(1, 10), false);
    expect(m.hasAchievement("blocks-200")).toBe(false);
    recordRun(m, run(1, 10), false);
    expect(m.hasAchievement("blocks-200")).toBe(true);
  });

  it("describes the streak and the daily on the title screen", () => {
    const m = make();
    expect(titleLine(m)).toBe("Play today to start a streak\nToday's daily tower is open");
    recordRun(m, run(8), true);
    expect(titleLine(m)).toBe("Streak: 1 day\nDaily tower done. Best 8");
  });

  it("every achievement points at a counter the game bumps", () => {
    const stats = new Set(["blocks", "runs", "bestStreak", "bestHeight", "dailies"]);
    for (const a of ACHIEVEMENTS) expect(stats.has(a.stat)).toBe(true);
  });
});
