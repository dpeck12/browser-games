import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, recordAttempt, recordHint, recordSolve, recordTime, saveProgress } from "./progress";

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
    });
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
