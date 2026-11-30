import { FixedStep } from "@bg/core";
import { describe, expect, it } from "vitest";
import { TUNING, canDrop, drop, initialStack, step, sweepSpeed, type StackState } from "./stack";

/** Run the sweep the way play.ts does: a fixed 60 Hz step fed by frames of 1/hz seconds (dt clamped to 0.1). */
function sweep(s: StackState, hz: number, seconds: number): void {
  const fixed = new FixedStep();
  const frames = Math.round(seconds * hz);
  for (let i = 0; i < frames; i++) fixed.advance(Math.min(1 / hz, 0.1), (h) => step(s, h));
}

describe("sweep is frame-rate independent", () => {
  for (const seed of [1, 2, 3, 500]) {
    it(`seed ${seed}: same position after 3 s at 30, 60, 144 and 240 Hz (within one fixed step)`, () => {
      const base = initialStack(seed);
      sweep(base, 60, 3);
      const oneStep = sweepSpeed(base) / 60 + 1e-6;
      for (const hz of [30, 144, 240]) {
        const s = initialStack(seed);
        sweep(s, hz, 3);
        expect(Math.abs(s.x - base.x), `${hz} Hz`).toBeLessThanOrEqual(oneStep);
        expect(Math.abs(s.time - base.time), `${hz} Hz time`).toBeLessThanOrEqual(1 / 60 + 1e-9);
      }
    });
  }

  it("a 2 s hitch advances at most the clamped time, not 2 s of sweep", () => {
    const s = initialStack(1);
    const fixed = new FixedStep();
    fixed.advance(Math.min(2, 0.1), (h) => step(s, h));
    expect(s.time).toBeLessThanOrEqual(0.1 + 1e-9);
  });
});

describe("first tap", () => {
  it("a new run is playing at once; a drop is refused only for the short start grace", () => {
    const s = initialStack(1);
    expect(s.status).toBe("playing");
    expect(canDrop(s)).toBe(false);
    sweep(s, 60, TUNING.startGrace + 0.05);
    expect(canDrop(s)).toBe(true);
  });

  it("canDrop is false once the run is over", () => {
    const s = initialStack(1);
    sweep(s, 60, 0.5);
    s.x = 1100;
    s.blocks[0] = { left: 200, right: 300 };
    expect(drop(s)).toBe("miss");
    expect(canDrop(s)).toBe(false);
  });
});

describe("cut piece for effects", () => {
  it("a perfect drop cuts nothing", () => {
    const s = initialStack(1);
    s.x = 640;
    expect(drop(s)).toBe("perfect");
    expect(s.cut).toBeNull();
  });

  it("a cut drop reports the overhang on the correct side", () => {
    const s = initialStack(1);
    s.x = 660; // block spans 460..860, tower 440..840: overhang 840..860
    expect(drop(s)).toBe("cut");
    expect(s.cut).toEqual({ left: 840, right: 860 });
    const t = initialStack(1);
    t.x = 620; // spans 420..820: overhang 420..440
    drop(t);
    expect(t.cut).toEqual({ left: 420, right: 440 });
  });

  it("a miss reports the whole block", () => {
    const s = initialStack(1);
    s.x = 1100;
    expect(drop(s)).toBe("miss");
    expect(s.cut).toEqual({ left: 900, right: 1300 });
  });
});
