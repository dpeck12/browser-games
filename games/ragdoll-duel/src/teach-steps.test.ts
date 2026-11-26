import { describe, expect, it } from "vitest";
import { teachShowing, teachSteps } from "./teach-steps";

describe("teach steps", () => {
  it("taps inside the view, below the banner and above the hint", () => {
    const s = teachSteps(1280, 720)[0];
    expect(s?.kind).toBe("tap");
    if (!s || s.kind !== "tap") return;
    expect(s.at.x).toBe(640);
    expect(s.at.y).toBeGreaterThan(720 * 0.32);
    expect(s.at.y).toBeLessThan(720 * 0.9);
    expect(s.label).toContain("hold");
  });

  it("shows only in the banner and fight modes", () => {
    for (const m of ["banner", "fighting"]) expect(teachShowing(m)).toBe(true);
    for (const m of ["intro", "decided", "matchOver", "paused", "busy"]) expect(teachShowing(m)).toBe(false);
  });
});
