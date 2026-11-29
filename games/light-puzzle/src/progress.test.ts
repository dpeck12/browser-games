import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { hasSeenHint, loadProgress, markHintSeen, recordAttempt, recordHint, recordSolve, recordTime, saveProgress } from "./progress";

describe("progress", () => {
  it("starts empty and round-trips through storage", () => {
    const storage = new SafeStorage("prism-test", null);
    const p = loadProgress(storage);
    expect(p.unlocked).toBe(0);
    recordAttempt(p, "a");
    recordHint(p, "a");
    recordTime(p, "a", 12.4);
    recordSolve(p, "a", 3, 0, 20);
    saveProgress(storage, p);
    expect(loadProgress(storage)).toEqual({
      unlocked: 1,
      best: { a: 3 },
      attempts: { a: 1 },
      hints: { a: 1 },
      seconds: { a: 12 },
      seenHints: [],
      assisted: {},
      dailyDone: {},
    });
  });

  it("remembers dismissed hints and loads old saves without them", () => {
    const storage = new SafeStorage("hints-test", null);
    storage.set("progress-v1", { unlocked: 2, best: { a: 1 } });
    const p = loadProgress(storage);
    expect(p.seenHints).toEqual([]);
    expect(hasSeenHint(p, "goal")).toBe(false);
    expect(markHintSeen(p, "goal")).toBe(true);
    expect(markHintSeen(p, "goal")).toBe(false);
    saveProgress(storage, p);
    expect(hasSeenHint(loadProgress(storage), "goal")).toBe(true);
    expect(hasSeenHint(loadProgress(storage), "loose")).toBe(false);
  });

  it("marks a best made with a hint, and clears it on a clean solve that matches or beats it", () => {
    const p = loadProgress(new SafeStorage("t-assist", null));
    expect(recordSolve(p, "a", 3, 0, 20, true)).toBe(true);
    expect(p.assisted.a).toBe(true);
    expect(recordSolve(p, "a", 5, 0, 20, false)).toBe(false); // worse and clean: still the hinted best
    expect(p.assisted.a).toBe(true);
    expect(recordSolve(p, "a", 3, 0, 20, false)).toBe(false); // same moves without a hint
    expect(p.assisted.a).toBeUndefined();
    expect(recordSolve(p, "a", 2, 0, 20, true)).toBe(true); // better but hinted
    expect(p.assisted.a).toBe(true);
  });

  it("loads a save from before hints counted: no assisted entries, every best clean", () => {
    const storage = new SafeStorage("old-save", null);
    storage.set("progress-v1", { unlocked: 3, best: { a: 2 }, attempts: {}, hints: { a: 4 }, seconds: {}, seenHints: [], dailyDone: {} });
    const p = loadProgress(storage);
    expect(p.assisted).toEqual({});
    expect(p.best).toEqual({ a: 2 });
    storage.set("progress-v1", { assisted: "bad" });
    expect(loadProgress(storage).assisted).toEqual({});
  });

  it("keeps the fewest moves", () => {
    const p = loadProgress(new SafeStorage("t", null));
    expect(recordSolve(p, "a", 5, 0, 20)).toBe(true);
    expect(recordSolve(p, "a", 6, 0, 20)).toBe(false);
    expect(recordSolve(p, "a", 2, 0, 20)).toBe(true);
    expect(p.best.a).toBe(2);
  });

  it("never re-locks levels and stops at the last one", () => {
    const p = loadProgress(new SafeStorage("t", null));
    recordSolve(p, "x", 1, 10, 20);
    recordSolve(p, "y", 1, 2, 20);
    expect(p.unlocked).toBe(11);
    recordSolve(p, "z", 1, 19, 20);
    expect(p.unlocked).toBe(19);
  });
});
