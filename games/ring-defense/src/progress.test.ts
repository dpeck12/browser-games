import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, recordEnd, restoreRun, saveProgress, snapshotRun } from "./progress";
import { build, initialState } from "./sim/battle";

describe("progress", () => {
  it("starts empty and round-trips a run in progress", () => {
    const storage = new SafeStorage("ring-test", null);
    const p = loadProgress(storage);
    expect(p).toMatchObject({ wins: 0, losses: 0, bestWave: 0, run: null });

    const s = initialState();
    s.wave = 4;
    s.gold = 200;
    s.ring = 1.25;
    build(s, 2, "frost");
    p.run = snapshotRun(s);
    saveProgress(storage, p);

    const back = restoreRun(loadProgress(storage).run!);
    expect(back).toMatchObject({ phase: "build", wave: 4, gold: 160, ring: 1.25, goldSpent: 40 });
    expect(back.towers[2]).toBe("frost");
    expect(back.enemies).toEqual([]);
  });

  it("remembers quick mode on a saved run and the taught flag", () => {
    const storage = new SafeStorage("ring-quick", null);
    const p = loadProgress(storage);
    expect(p.taught).toBe(false);
    p.taught = true;
    p.run = snapshotRun(initialState(), true);
    saveProgress(storage, p);
    const back = loadProgress(storage);
    expect(back.taught).toBe(true);
    expect(back.run?.quick).toBe(true);
    // Older saves have no flag: the full run.
    storage.set("progress-v1", { run: { ...snapshotRun(initialState()), quick: undefined } });
    expect(loadProgress(storage).run?.quick).not.toBe(true);
  });

  it("records a finished run, its log entry and the best wave, and clears the saved run", () => {
    const p = loadProgress(new SafeStorage("t", null));
    const s = initialState();
    p.run = snapshotRun(s);
    s.wave = 6;
    s.phase = "lost";
    recordEnd(p, s);
    expect(p).toMatchObject({ losses: 1, wins: 0, bestWave: 6, run: null });
    s.wave = 3;
    s.phase = "won";
    recordEnd(p, s);
    expect(p.bestWave).toBe(6);
    expect(p.log).toHaveLength(2);
  });

  it("drops a corrupt saved run instead of crashing", () => {
    const storage = new SafeStorage("t2", null);
    storage.set("progress-v1", { run: { wave: 2, towers: ["laser"] }, wins: "x" });
    const p = loadProgress(storage);
    expect(p.run).toBeNull();
    expect(p.wins).toBe(0);
  });
});
