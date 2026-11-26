import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { PPM } from "./render";
import { simulate } from "./sim/world";
import { shouldTeach, teachChargeSpot, teachSteps } from "./teach";

describe("teach demo", () => {
  it("shows only on level 1 of a fresh save", () => {
    expect(shouldTeach(0, { unlocked: 0, stars: {} })).toBe(true);
    expect(shouldTeach(1, { unlocked: 0, stars: {} })).toBe(false);
    expect(shouldTeach(0, { unlocked: 1, stars: {} })).toBe(false);
    expect(shouldTeach(0, { unlocked: 0, stars: { "d1-01": 1 } })).toBe(false);
  });

  it("the demonstrated charge spot actually clears level 1 with one charge", () => {
    const lv = LEVELS[0]!;
    const r = simulate(lv, [teachChargeSpot(lv)]);
    expect(r.cleared).toBe(true);
    expect(r.cottageSafe).toBe(true);
  });

  it("drags from the tray to the tower, then taps Detonate", () => {
    const tray = { x: 24, y: 602, w: 240, h: 88 };
    const det = { x: 996, y: 602, w: 260, h: 88 };
    const [drag, tap] = teachSteps(LEVELS[0]!, 1280, tray, det);
    const spot = teachChargeSpot(LEVELS[0]!);
    expect(drag).toMatchObject({ kind: "drag", from: { x: 64, y: 652 }, to: { x: spot.x * PPM, y: spot.y * PPM } });
    expect(tap).toMatchObject({ kind: "tap", at: { x: 1126, y: 646 } });
  });

  it("shifts the drop point with a wider view", () => {
    const r = { x: 0, y: 0, w: 10, h: 10 };
    const a = teachSteps(LEVELS[0]!, 1280, r, r)[0]!;
    const b = teachSteps(LEVELS[0]!, 1480, r, r)[0]!;
    if (a.kind !== "drag" || b.kind !== "drag") throw new Error("expected drag");
    expect(b.to.x - a.to.x).toBe(100);
  });
});
