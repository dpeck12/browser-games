import { describe, expect, it } from "vitest";
import { Particles } from "@bg/core";
import { advance, newFarm } from "./sim/farm";
import { harvestBurstCount, harvestedPlots, MAX_PARTICLES, MAX_POPUPS, popupLabel, Popups, Pulses, PULSE_LIFE, POPUP_LIFE } from "./fx";

describe("popups", () => {
  it("never holds more than MAX_POPUPS and drops the oldest", () => {
    const p = new Popups();
    for (let i = 0; i < 100; i++) p.spawn(i, 0, `+${i}`);
    expect(p.items.length).toBe(MAX_POPUPS);
    expect(p.items[0]!.text).toBe("+88");
  });
  it("expires after its life", () => {
    const p = new Popups();
    p.spawn(0, 0, "+2");
    p.update(POPUP_LIFE + 0.01);
    expect(p.items.length).toBe(0);
  });
});

describe("pulses", () => {
  it("rise above 1 after a harvest and return to rest", () => {
    const p = new Pulses();
    p.start(2);
    expect(p.scale(2)).toBeGreaterThan(1);
    expect(p.scale(1)).toBe(1);
    p.update(PULSE_LIFE + 0.01);
    expect(p.scale(2)).toBe(1);
    expect(p.active).toBe(0);
  });
});

describe("harvest detection and burst sizing", () => {
  it("finds plots a barn harvested", () => {
    const f = newFarm();
    f.plots = [1, 1, 0.5, 1];
    f.barns = 3;
    f.barnCarry = 0.99;
    const before = [...f.plots];
    advance(f, 1 / 60);
    const got = harvestedPlots(before, f.plots);
    expect(got.length).toBeGreaterThan(0);
    for (const i of got) expect(before[i]).toBeGreaterThanOrEqual(1);
  });
  it("shrinks per-harvest bursts as harvests pile up", () => {
    expect(harvestBurstCount(1)).toBeGreaterThan(harvestBurstCount(5));
    expect(harvestBurstCount(1000)).toBe(2);
  });
  it("many simultaneous harvests cannot exceed the particle cap", () => {
    const parts = new Particles(MAX_PARTICLES);
    for (let i = 0; i < 5000; i++) parts.burst(0, 0, { count: harvestBurstCount(12) });
    expect(parts.count).toBeLessThanOrEqual(MAX_PARTICLES);
  });
});

describe("popupLabel", () => {
  it("formats whole and fractional coins", () => {
    expect(popupLabel(2)).toBe("+2");
    expect(popupLabel(2.5)).toBe("+2.5");
    expect(popupLabel(3.0000001)).toBe("+3");
  });
});
