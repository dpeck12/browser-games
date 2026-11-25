import { describe, expect, it } from "vitest";
import { TUNING, drop, height, initialStack, movingWidth, step, sweepSpeed, type StackState } from "./stack";

/** Put the sweeping block at a given centre, without moving it. */
function placeAt(s: StackState, x: number): void {
  s.x = x;
}

describe("Perfect Drop sim", () => {
  it("starts with one base block centred on the field", () => {
    const s = initialStack(1);
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0]).toEqual({ left: 440, right: 840 });
    expect(height(s)).toBe(0);
    expect(s.status).toBe("playing");
  });

  it("a drop exactly over the block below is perfect and keeps the width", () => {
    const s = initialStack(1);
    placeAt(s, 640);
    expect(drop(s)).toBe("perfect");
    const inset = TUNING.taper / 2;
    expect(s.blocks[1]).toEqual({ left: 440 + inset, right: 840 - inset });
    expect(s.perfects).toBe(1);
    expect(s.streak).toBe(1);
    expect(s.score).toBe(TUNING.pointsPerBlock + TUNING.pointsPerPerfect);
  });

  it("a drop a little off keeps only the overlap", () => {
    const s = initialStack(1);
    placeAt(s, 660); // block is 400 wide, so it spans 460..860; overlap with 440..840 is 460..840
    expect(drop(s)).toBe("cut");
    const inset = TUNING.taper / 2;
    expect(s.blocks[1]).toEqual({ left: 460 + inset, right: 840 - inset });
    expect(s.streak).toBe(0);
  });

  it("a drop with no overlap ends the run as a miss", () => {
    const s = initialStack(1);
    placeAt(s, 1000); // spans 800..1200, but the block below spans 440..840: overlap is 800..840
    expect(drop(s)).toBe("cut");
    const t = initialStack(1);
    placeAt(t, 1100); // spans 900..1300: no overlap with 440..840
    expect(drop(t)).toBe("miss");
    expect(t.status).toBe("over");
    expect(drop(t)).toBeNull();
  });

  it("a perfect streak counts up and a cut resets it", () => {
    const s = initialStack(1);
    placeAt(s, 640);
    drop(s);
    const centre = (s.blocks[1]!.left + s.blocks[1]!.right) / 2;
    placeAt(s, centre);
    drop(s);
    expect(s.streak).toBe(2);
    placeAt(s, s.blocks[2]!.left + 50 + movingWidth(s) / 2 - 200);
    drop(s);
    expect(s.streak).toBe(0);
  });

  it("the sweeping block stays inside the field", () => {
    const s = initialStack(7);
    for (let i = 0; i < 60 * 60; i++) {
      step(s, 1 / 60);
      const half = movingWidth(s) / 2;
      expect(s.x).toBeGreaterThanOrEqual(TUNING.fieldLeft + half - 1e-6);
      expect(s.x).toBeLessThanOrEqual(TUNING.fieldRight - half + 1e-6);
    }
  });

  it("a new block starts from an edge, so it can't drop straight onto the one below", () => {
    const s = initialStack(1);
    placeAt(s, 640);
    drop(s);
    const half = movingWidth(s) / 2;
    expect(s.x === TUNING.fieldLeft + half || s.x === TUNING.fieldRight - half).toBe(true);
  });

  it("the sweep gets faster as the tower grows, up to the cap", () => {
    const s = initialStack(1);
    const start = sweepSpeed(s);
    for (let i = 0; i < 100; i++) s.blocks.push({ left: 440, right: 840 });
    expect(sweepSpeed(s)).toBeGreaterThan(start);
    expect(sweepSpeed(s)).toBe(TUNING.sweepMax);
  });

  it("is deterministic for a given seed and sequence of drops", () => {
    const a = initialStack(42);
    const b = initialStack(42);
    for (let i = 0; i < 600; i++) {
      step(a, 1 / 60);
      step(b, 1 / 60);
      if (i % 90 === 89) {
        drop(a);
        drop(b);
      }
    }
    expect(a).toEqual(b);
  });
});
