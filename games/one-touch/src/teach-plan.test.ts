import { describe, expect, it } from "vitest";
import type { Progress } from "./progress";
import { isFirstRun, teachSteps, teachWanted } from "./teach-plan";

const fresh = (): Progress => ({ unlocked: 0, clearedOnAttempt: {}, attempts: {}, crashes: {} });

describe("teach plan", () => {
  it("is one tap in the middle of the view with a hold label", () => {
    const [s] = teachSteps(1280, 720);
    expect(s).toEqual({ kind: "tap", at: { x: 640, y: 720 * 0.62 }, label: "Hold to rise" });
  });

  it("treats only an untouched save as a first run", () => {
    expect(isFirstRun(fresh())).toBe(true);
    expect(isFirstRun({ ...fresh(), attempts: { a: 1 } })).toBe(false);
    expect(isFirstRun({ ...fresh(), unlocked: 1 })).toBe(false);
    expect(isFirstRun({ ...fresh(), clearedOnAttempt: { a: 1 } })).toBe(false);
  });

  it("wants the demo only on ready, level 1, SDK ready, first run", () => {
    const base = { mode: "ready", sdkReady: true, levelIndex: 0, progress: fresh() };
    expect(teachWanted(base)).toBe(true);
    for (const mode of ["flying", "crashed", "complete", "paused", "resuming", "busy"]) expect(teachWanted({ ...base, mode })).toBe(false);
    expect(teachWanted({ ...base, sdkReady: false })).toBe(false);
    expect(teachWanted({ ...base, levelIndex: 1 })).toBe(false);
  });
});
