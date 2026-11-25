import { describe, expect, it } from "vitest";
import { Interpolator, lerp, lerpAngle } from "./interp";
import { initialState, stepOrbit } from "./sim/orbit";

describe("interpolation", () => {
  it("lerp and lerpAngle hit the endpoints and midpoint", () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(lerpAngle(1, 1.2, 1)).toBeCloseTo(1.2);
    expect(lerpAngle(1, 1.2, 0.5)).toBeCloseTo(1.1);
  });

  it("lerpAngle takes the short way across the 2π wrap", () => {
    const mid = lerpAngle(6.2, 0.1, 0.5);
    // 6.2 -> 2π+0.1 is a 0.18 rad step; the midpoint is near 2π, not near π.
    expect(mid).toBeGreaterThan(6.2);
    expect(Math.abs(mid - Math.PI * 2)).toBeLessThan(0.1);
  });

  it("draws the ship between the pre-step and post-step pose", () => {
    const s = initialState(3);
    const ip = new Interpolator();
    ip.capture(s);
    const before = s.angle;
    stepOrbit(s, 0, 1 / 60);
    expect(ip.shipAngle(s, 0)).toBeCloseTo(before);
    expect(ip.shipAngle(s, 1)).toBeCloseTo(s.angle);
    const half = ip.shipAngle(s, 0.5);
    expect(half).toBeGreaterThan(before);
    expect(half).toBeLessThan(s.angle);
  });

  it("is a no-op before the first capture and after reset", () => {
    const s = initialState(3);
    const ip = new Interpolator();
    expect(ip.shipAngle(s, 0.3)).toBe(s.angle);
    ip.capture(s);
    ip.reset();
    expect(ip.shipRadius(s, 0.3)).toBe(s.radius);
  });

  it("moves hazards smoothly and leaves new hazards where they are", () => {
    const s = initialState(3);
    s.hazards.push({ kind: "debris", ring: 1, angle: 1, speed: 0.6, age: 1, life: 9 });
    const ip = new Interpolator();
    ip.capture(s);
    stepOrbit(s, 0, 1 / 60);
    const h = s.hazards[0]!;
    expect(ip.hazardAngle(h, 0.5)).toBeCloseTo((1 + h.angle) / 2);
    const fresh = { kind: "debris" as const, ring: 0, angle: 2, speed: 0, age: 0, life: 5 };
    expect(ip.hazardAngle(fresh, 0.5)).toBe(2);
  });
});
