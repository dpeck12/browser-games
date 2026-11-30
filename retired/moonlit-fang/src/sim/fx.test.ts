import { describe, expect, it } from "vitest";
import { approach, FloatTexts, fangScale } from "./fx";

describe("fx helpers", () => {
  it("approach converges to the target and snaps", () => {
    let v = 0;
    for (let i = 0; i < 60; i++) v = approach(v, 130, 1 / 60);
    expect(v).toBe(130);
    expect(approach(0, 100, 1 / 60)).toBeGreaterThan(0);
    expect(approach(0, 100, 1 / 60)).toBeLessThan(100);
  });

  it("fangScale stretches when moving, squashes after landing, keeps area about equal", () => {
    expect(fangScale(0, 0)).toEqual({ sx: 1, sy: 1 });
    expect(fangScale(1500, 0).sy).toBeGreaterThan(1);
    const sq = fangScale(0, 1);
    expect(sq.sy).toBeLessThan(1);
    expect(sq.sx).toBeGreaterThan(1);
    expect(sq.sx * sq.sy).toBeCloseTo(1);
    expect(fangScale(1e6, 5).sy).toBeGreaterThanOrEqual(0.6);
  });

  it("FloatTexts rise, fade, expire and are capped", () => {
    const f = new FloatTexts(3);
    f.add("+5", 10, 100);
    expect(f.pose(f.list[0]!)).toEqual({ y: 100, alpha: 1 });
    f.update(0.4);
    const b = f.pose(f.list[0]!);
    expect(b.y).toBeLessThan(100);
    expect(b.alpha).toBeLessThan(1);
    f.update(1);
    expect(f.list.length).toBe(0);
    for (let i = 0; i < 10; i++) f.add(String(i), 0, 0);
    expect(f.list.length).toBe(3);
    expect(f.list[2]!.text).toBe("9");
  });
});
