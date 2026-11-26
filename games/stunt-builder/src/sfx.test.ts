import type { SoundSpec } from "@bg/core";
import { describe, expect, it } from "vitest";
import { SFX, landingVolume } from "./sfx";

describe("SFX table", () => {
  it.each(Object.entries(SFX) as Array<[string, SoundSpec]>)("%s is a valid short one-shot", (_name, s) => {
    expect(s.from).toBeGreaterThan(0);
    expect(s.to).toBeGreaterThan(0);
    expect(s.duration).toBeGreaterThan(0);
    expect(s.duration).toBeLessThanOrEqual(0.6);
    expect(s.volume ?? 0.5).toBeLessThanOrEqual(0.6);
    expect(s.noise ?? 0).toBeLessThanOrEqual(1);
  });

  it("has a cue for every event", () => {
    for (const k of ["engine", "landing", "crash", "buy", "finish", "star"]) expect(SFX).toHaveProperty(k);
  });

  it("landing volume grows with airtime within bounds", () => {
    expect(landingVolume(0.3)).toBeLessThan(landingVolume(1));
    expect(landingVolume(10)).toBe(1);
    expect(landingVolume(0)).toBe(0.5);
  });
});
