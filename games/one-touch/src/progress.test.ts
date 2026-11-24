import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, recordAttempt, recordCrash, recordFinish, saveProgress } from "./progress";

describe("progress", () => {
  it("starts empty and round-trips through storage", () => {
    const storage = new SafeStorage("gust-test", null);
    const p = loadProgress(storage);
    expect(p.unlocked).toBe(0);
    recordAttempt(p, "w1-01");
    recordFinish(p, "w1-01", 0, 15);
    saveProgress(storage, p);
    expect(loadProgress(storage)).toMatchObject({ unlocked: 1, clearedOnAttempt: { "w1-01": 1 } });
  });

  it("records the attempt count of the first clear only", () => {
    const p = loadProgress(new SafeStorage("t", null));
    for (let i = 0; i < 4; i++) recordAttempt(p, "a");
    expect(recordFinish(p, "a", 4, 15)).toBe(true);
    recordAttempt(p, "a");
    expect(recordFinish(p, "a", 4, 15)).toBe(false);
    expect(p.clearedOnAttempt.a).toBe(4);
  });

  it("never re-locks levels and stops at the last one", () => {
    const p = loadProgress(new SafeStorage("t", null));
    recordFinish(p, "e", 4, 15);
    recordFinish(p, "b", 1, 15);
    expect(p.unlocked).toBe(5);
    recordFinish(p, "last", 14, 15);
    expect(p.unlocked).toBe(14);
  });

  it("caps stored crash positions", () => {
    const p = loadProgress(new SafeStorage("t", null));
    for (let i = 0; i < 250; i++) recordCrash(p, "a", i * 10);
    expect(p.crashes.a).toHaveLength(200);
  });
});
