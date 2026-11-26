import { describe, expect, it } from "vitest";
import { advance, newFarm } from "./sim/farm";
import { firstReadyPlot, showHarvestDemo } from "./teach-plan";

describe("harvest demo target", () => {
  it("is null on a fresh farm and the first plot once the first crop has grown", () => {
    const f = newFarm();
    expect(firstReadyPlot(f.plots)).toBeNull();
    advance(f, 30);
    expect(firstReadyPlot(f.plots)).toBe(0);
  });
  it("picks the first ready plot, not the first plot", () => {
    expect(firstReadyPlot([0.4, 1, 1])).toBe(1);
  });
  it("only shows in live play with a ready plot", () => {
    expect(showHarvestDemo(true, [1, 0])).toBe(true);
    expect(showHarvestDemo(false, [1, 0])).toBe(false);
    expect(showHarvestDemo(true, [0.9])).toBe(false);
  });
});
