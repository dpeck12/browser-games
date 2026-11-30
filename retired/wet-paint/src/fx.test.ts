import { describe, expect, it } from "vitest";
import { POOL, STUCK_TRAUMA, hexToNum, stepSplash, undoPop, winSplash } from "./fx";

describe("wet-paint fx", () => {
  it("converts hex colours", () => {
    expect(hexToNum("#3f7dbf")).toBe(0x3f7dbf);
  });
  it("step splash uses the paint colour only", () => {
    expect(stepSplash("#3f7dbf").colors).toEqual([0x3f7dbf]);
  });
  it("win burst is bigger than a step splash and the undo pop is smallest", () => {
    const step = stepSplash("#3f7dbf").count!;
    expect(winSplash("#3f7dbf", ["#ffffff"]).count!).toBeGreaterThan(step);
    expect(undoPop("#3f7dbf").count!).toBeLessThan(step);
    expect(winSplash("#3f7dbf", ["#ffffff"]).colors).toEqual([0x3f7dbf, 0xffffff]);
  });
  it("stays cheap: win burst fits the pool and stuck trauma is a short shake", () => {
    expect(winSplash("#000000", []).count!).toBeLessThanOrEqual(POOL);
    expect(STUCK_TRAUMA).toBeGreaterThan(0);
    expect(STUCK_TRAUMA).toBeLessThan(1);
  });
});
