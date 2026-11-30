import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, recordRun, saveProgress } from "./progress";

describe("progress", () => {
  it("starts empty and round-trips through storage", () => {
    const storage = new SafeStorage("ringhop-test", null);
    const p = loadProgress(storage);
    expect(p).toEqual({ best: 0, runs: 0, stardust: 0, spent: 0, owned: [], ship: "classic", trail: "spark", world: "home", missions: { day: "", progress: [0, 0, 0], done: [false, false, false], bonus: false }, missionStreak: 0, missionLast: "", recent: [], tipsDone: false });
    recordRun(p, { time: 23.456, score: 334, cause: "comet", ring: 2 }, 4);
    saveProgress(storage, p);
    expect(loadProgress(storage)).toEqual({
      best: 334,
      runs: 1,
      stardust: 4,
      spent: 0,
      owned: [],
      ship: "classic",
      trail: "spark",
      world: "home",
      missions: { day: "", progress: [0, 0, 0], done: [false, false, false], bonus: false },
      missionStreak: 0,
      missionLast: "",
      recent: [{ time: 23.5, score: 334, cause: "comet", ring: 2 }],
      tipsDone: false,
    });
  });

  it("only raises the best score", () => {
    const p = loadProgress(new SafeStorage("t", null));
    expect(recordRun(p, { time: 10, score: 200, cause: "debris", ring: 0 }, 0)).toBe(true);
    expect(recordRun(p, { time: 5, score: 100, cause: "debris", ring: 0 }, 0)).toBe(false);
    expect(p.best).toBe(200);
  });

  it("caps the run log", () => {
    const p = loadProgress(new SafeStorage("t", null));
    for (let i = 0; i < 150; i++) recordRun(p, { time: i, score: i, cause: "debris", ring: 1 }, 1);
    expect(p.recent).toHaveLength(100);
    expect(p.recent[99]!.score).toBe(149);
    expect(p.stardust).toBe(150);
  });

  it("ignores corrupt saves", () => {
    const storage = new SafeStorage("t", null);
    storage.set("progress-v1", { best: "lots", recent: 5 });
    expect(loadProgress(storage)).toEqual({ best: 0, runs: 0, stardust: 0, spent: 0, owned: [], ship: "classic", trail: "spark", world: "home", missions: { day: "", progress: [0, 0, 0], done: [false, false, false], bonus: false }, missionStreak: 0, missionLast: "", recent: [], tipsDone: false });
  });

  it("loads a save from before the shop with nothing owned and the default look", () => {
    const storage = new SafeStorage("t", null);
    storage.set("progress-v1", { best: 90, runs: 5, stardust: 33, recent: [], tipsDone: true });
    const p = loadProgress(storage);
    expect(p.stardust).toBe(33);
    expect([p.spent, p.owned, p.ship, p.trail]).toEqual([0, [], "classic", "spark"]);
  });
});
