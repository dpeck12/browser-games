import { describe, expect, it } from "vitest";
import { FixedStep } from "../packages/core/src/loop";
import { CommandBuffer } from "../games/orbit-arcade/src/cmd-buffer";

/** Deterministic pseudo-random jitter (LCG), so failures reproduce. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

const SECONDS = 20;
const dt = 1 / 60;

function frameTimes(hz: number, jitter: number, seed = 1): number[] {
  const rnd = lcg(seed);
  const out: number[] = [];
  let total = 0;
  while (total < SECONDS) {
    // jitter 0.4 = each frame lasts 60%..140% of nominal, mean stays nominal
    const f = (1 / hz) * (1 + (rnd() * 2 - 1) * jitter);
    out.push(f);
    total += f;
  }
  return out;
}

const CASES: Array<[string, number, number]> = [
  ["60 Hz", 60, 0],
  ["144 Hz", 144, 0],
  ["240 Hz", 240, 0],
  ["60 Hz jittery", 60, 0.4],
  ["144 Hz jittery", 144, 0.4],
  ["240 Hz jittery", 240, 0.4],
];

describe.each(CASES)("FixedStep at %s", (_label, hz, jitter) => {
  const frames = frameTimes(hz, jitter);
  const total = frames.reduce((a, b) => a + b, 0);

  it("neither gains nor loses sim time beyond one step", () => {
    const fixed = new FixedStep();
    let steps = 0;
    for (const f of frames) fixed.advance(f, () => steps++);
    const simTime = steps * dt;
    expect(simTime).toBeLessThanOrEqual(total + 1e-9); // never ahead of real time
    expect(total - simTime).toBeLessThan(dt + 1e-9); // behind by less than one step
    expect(Math.abs(steps - Math.floor(total / dt))).toBeLessThanOrEqual(1);
  });

  it("a one-shot command in a CommandBuffer is consumed exactly once, however many steps the frame runs", () => {
    // Fire one command every 7th frame (some of them land on zero-step frames).
    const fixed = new FixedStep();
    const buffer = new CommandBuffer();
    let fired = 0;
    let consumed = 0;
    let lastFiredFrame = -1;
    let sawZeroStepFrame = false;
    frames.forEach((f, i) => {
      const fire = i % 7 === 0;
      let stepsThisFrame = 0;
      buffer.advance(fixed, fire ? 1 : 0, f, (cmd) => {
        stepsThisFrame++;
        if (cmd !== 0) consumed++;
      });
      if (fire) {
        fired++;
        lastFiredFrame = i;
        if (stepsThisFrame === 0) sawZeroStepFrame = true;
      }
    });
    // Commands fired on the same frame as a later one with no step between them collapse (newest wins),
    // so consumed <= fired, and a command is never applied twice. At most the last one can still be pending.
    expect(consumed).toBeLessThanOrEqual(fired);
    expect(fired - consumed).toBeLessThanOrEqual(1); // all but possibly the last still-pending one are consumed
    if (hz >= 144) expect(sawZeroStepFrame).toBe(true); // the harness really exercises zero-step frames
    expect(lastFiredFrame).toBeGreaterThan(0);
  });

  it("a single command on a zero-step frame is applied by the next step, once", () => {
    const fixed = new FixedStep();
    const buffer = new CommandBuffer();
    const seen: number[] = [];
    // Tiny frame: guaranteed zero steps. Then run frames until a step happens.
    buffer.advance(fixed, 1, 0.0001, (c) => seen.push(c));
    expect(seen).toEqual([]);
    for (const f of frames) buffer.advance(fixed, 0, f, (c) => seen.push(c));
    expect(seen.filter((c) => c === 1)).toHaveLength(1);
    expect(seen[0]).toBe(1); // consumed by the very first step
  });
});

describe("hazard the buffer exists for", () => {
  it("applying a per-frame one-shot flag inside the step callback drops it on zero-step frames and doubles it on multi-step frames", () => {
    const run = (hz: number) => {
      const fixed = new FixedStep();
      let applied = 0;
      let fired = 0;
      for (const f of frameTimes(hz, 0)) {
        fired++;
        let flag = true; // edge-triggered input: true for exactly one frame
        fixed.advance(f, () => {
          if (flag) applied++; // naive: not cleared inside the step
        });
      }
      return { fired, applied };
    };
    expect(run(240).applied).toBeLessThan(run(240).fired); // dropped on zero-step frames
    const slow = (() => {
      const fixed = new FixedStep();
      let applied = 0;
      let fired = 0;
      for (let i = 0; i < 600; i++) {
        fired++;
        fixed.advance(1 / 30, () => applied++); // 30 fps: two steps per frame
      }
      return { fired, applied };
    })();
    expect(slow.applied).toBeGreaterThan(slow.fired); // doubled
  });

  it("maxSteps cap drops backlog time (documented behaviour after a long stall)", () => {
    const fixed = new FixedStep();
    let steps = 0;
    fixed.advance(10, () => steps++);
    expect(steps).toBe(5);
    steps = 0;
    fixed.advance(0, () => steps++);
    expect(steps).toBe(0); // backlog was discarded, not replayed
  });
});
