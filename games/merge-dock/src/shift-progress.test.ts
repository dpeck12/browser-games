import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, recordShift, SHIFT_UNLOCK_DAYS, saveProgress, shiftUnlocked } from "./progress";

const fresh = () => loadProgress(new SafeStorage("t", null));

describe("harbour shift progress", () => {
  it("is locked until day 2 is cleared", () => {
    const p = fresh();
    expect(shiftUnlocked(p)).toBe(false);
    p.unlocked = SHIFT_UNLOCK_DAYS - 1;
    expect(shiftUnlocked(p)).toBe(false);
    p.unlocked = SHIFT_UNLOCK_DAYS;
    expect(shiftUnlocked(p)).toBe(true);
  });

  it("banks coins on a loss and keeps the best ship count", () => {
    const p = fresh();
    expect(recordShift(p, 12, 300)).toBe(true);
    expect(p.coins).toBe(300);
    expect(p.bestShift).toBe(12);
    expect(recordShift(p, 9, 200)).toBe(false);
    expect(p.bestShift).toBe(12);
    expect(p.coins).toBe(500);
    expect(recordShift(p, 12, 0)).toBe(false);
    expect(recordShift(p, 13, 0)).toBe(true);
  });

  it("an older save has no best shift, and a bad value becomes 0", () => {
    const storage = new SafeStorage("t", null);
    storage.set("progress-v1", { unlocked: 3, coins: 10 });
    expect(loadProgress(storage).bestShift).toBe(0);
    storage.set("progress-v1", { unlocked: 3, coins: 10, bestShift: "lots" });
    expect(loadProgress(storage).bestShift).toBe(0);
    storage.set("progress-v1", { bestShift: -4 });
    expect(loadProgress(storage).bestShift).toBe(0);
  });

  it("round-trips through the save", () => {
    const storage = new SafeStorage("t", null);
    const p = loadProgress(storage);
    recordShift(p, 31, 100);
    saveProgress(storage, p);
    expect(loadProgress(storage).bestShift).toBe(31);
  });
});
