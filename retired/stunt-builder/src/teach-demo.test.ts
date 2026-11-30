import { describe, expect, it } from "vitest";
import { firstRunSteps, gasZone, teachVisible } from "./teach-demo";

describe("teach demo", () => {
  it("points at the middle of the gas zone, inside the right half", () => {
    const s = firstRunSteps(1280, 720)[0];
    expect(s?.kind).toBe("tap");
    if (!s || s.kind !== "tap") return;
    const z = gasZone(1280, 720);
    expect(s.at.x).toBeGreaterThan(1280 / 2);
    expect(s.at.x).toBeGreaterThanOrEqual(z.x);
    expect(s.at.x).toBeLessThanOrEqual(z.x + z.w);
    expect(s.at.y).toBeGreaterThan(z.y);
    expect(s.at.y).toBeLessThan(z.y + z.h);
    expect(s.label).toBe("Hold to drive");
  });

  it("shows only while ready, with the portal ready and the demo active", () => {
    expect(teachVisible("ready", true, true)).toBe(true);
    for (const m of ["driving", "paused", "busy", "results", "garage", "ending"]) expect(teachVisible(m, true, true)).toBe(false);
    expect(teachVisible("ready", false, true)).toBe(false);
    expect(teachVisible("ready", true, false)).toBe(false);
  });
});
