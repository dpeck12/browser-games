import { describe, expect, it } from "vitest";
import { median, rampReport } from "./ramp";

describe("rampReport", () => {
  it("takes the median of each window", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(rampReport([1, 2, 3, 2, 2, 4, 4, 4, 5, 5], { window: 5 }).medians).toEqual([2, 4]);
  });

  it("accepts a smooth climb", () => {
    expect(rampReport([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6], { window: 2 }).ok).toBe(true);
  });

  it("flags a wall (a big jump between windows)", () => {
    const r = rampReport([1, 1, 1, 1, 9, 9, 9, 9], { window: 4 });
    expect(r.ok).toBe(false);
    expect(r.worstAt).toBe(1);
    expect(r.worstRatio).toBeCloseTo(5, 5);
  });

  it("flags a dip, with an optional tolerance", () => {
    const series = [4, 4, 4, 4, 3, 3, 3, 3];
    expect(rampReport(series, { window: 4 }).dips).toEqual([1]);
    expect(rampReport(series, { window: 4, dipTolerance: 0.3 }).dips).toEqual([]);
  });
});
