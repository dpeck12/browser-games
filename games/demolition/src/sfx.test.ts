import { SOUNDS } from "@bg/core";
import { RunBreaks } from "@bg/portal";
import { describe, expect, it, vi } from "vitest";
import { LandingTracker, SFX, blastTrauma, blastVoice, starPitch, thudVolume } from "./sfx";

describe("Topple Crew sfx", () => {
  it("has every cue the ticket lists, none louder than the core sounds", () => {
    for (const k of ["place", "pickup", "fuse", "blast", "thud", "star", "cleared", "failed"]) expect(SFX).toHaveProperty(k);
    const loudest = Math.max(...Object.values(SOUNDS).map((s) => s.volume ?? 1));
    for (const [name, s] of Object.entries(SFX)) expect(s.volume, name).toBeLessThanOrEqual(loudest);
  });

  it("blast voices vary within a volley and stay audible", () => {
    const v = [0, 1, 2, 3].map((i) => blastVoice(i, 4));
    expect(new Set(v.map((x) => x.pitch)).size).toBe(4);
    for (const x of v) {
      expect(x.volume).toBeGreaterThan(0);
      expect(x.volume).toBeLessThanOrEqual(1);
      expect(x.pitch).toBeGreaterThan(0.5);
    }
    expect(blastVoice(0, 1).pitch).toBeGreaterThan(0);
  });

  it("shake grows with charge count and is capped", () => {
    expect(blastTrauma(3)).toBeGreaterThan(blastTrauma(1));
    expect(blastTrauma(50)).toBe(1);
  });

  it("thud and star helpers are monotonic and bounded", () => {
    expect(thudVolume(8)).toBeGreaterThan(thudVolume(3));
    expect(thudVolume(100)).toBe(1);
    expect(starPitch(3)).toBeGreaterThan(starPitch(1));
  });

  it("detects a fast fall that stops, and ignores slow or steady motion", () => {
    const t = new LandingTracker();
    expect(t.update([{ x: 1, y: 1, vy: 5 }, { x: 2, y: 1, vy: 1 }])).toEqual([]);
    const hit = t.update([{ x: 1, y: 2, vy: 0.2 }, { x: 2, y: 1, vy: 1.2 }]);
    expect(hit).toEqual([{ x: 1, y: 2, speed: 5 }]);
    expect(t.update([{ x: 1, y: 2, vy: 0.1 }, { x: 2, y: 1, vy: 1 }])).toEqual([]);
    // still falling fast: not a landing
    const f = new LandingTracker();
    f.update([{ x: 0, y: 0, vy: 6 }]);
    expect(f.update([{ x: 0, y: 0, vy: 6.5 }])).toEqual([]);
  });
});

describe("ad breaks between attempts (#172)", () => {
  it("never before the first attempt, every second attempt after", async () => {
    const commercialBreak = vi.fn(async () => true);
    let now = 0;
    const b = new RunBreaks({ commercialBreak }, 2, 0, () => now++);
    expect(await b.beforeNextRun()).toBe(false);
    b.runEnded();
    expect(await b.beforeNextRun()).toBe(false);
    b.runEnded();
    expect(await b.beforeNextRun()).toBe(true);
    expect(commercialBreak).toHaveBeenCalledTimes(1);
    b.runEnded();
    expect(await b.beforeNextRun()).toBe(false);
  });
});
