import { FixedStep } from "@bg/core";
import { describe, expect, it } from "vitest";
import { CommandBuffer } from "./cmd-buffer";

describe("CommandBuffer", () => {
  it("holds a command across a frame with no steps", () => {
    const fixed = new FixedStep();
    const buf = new CommandBuffer();
    const seen: number[] = [];
    buf.advance(fixed, 1, 0.005, (c) => seen.push(c)); // too short for a step
    expect(seen).toEqual([]);
    buf.advance(fixed, 0, 0.02, (c) => seen.push(c));
    expect(seen).toEqual([1]);
  });

  it("applies a command once, on the first step", () => {
    const fixed = new FixedStep();
    const buf = new CommandBuffer();
    const seen: number[] = [];
    buf.advance(fixed, -1, 0.05, (c) => seen.push(c));
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[0]).toBe(-1);
    expect(seen.slice(1).every((c) => c === 0)).toBe(true);
  });
});
