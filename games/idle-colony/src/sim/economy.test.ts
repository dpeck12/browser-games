import { describe, expect, it } from "vitest";
import {
  advance,
  buildingCost,
  buy,
  canLaunch,
  costOf,
  launch,
  launchMultiplier,
  newColony,
  offlineSeconds,
  ratePerSecond,
  rockCapacity,
  rockLeft,
  tap,
  tapValue,
  TUNING,
} from "./economy";

describe("economy", () => {
  it("taps mine ore", () => {
    const s = newColony();
    expect(tap(s)).toBe(TUNING.tapBase);
    expect(s.ore).toBe(TUNING.tapBase);
    expect(s.taps).toBe(1);
  });

  it("costs rise with each purchase", () => {
    for (let i = 0; i < 4; i++) {
      expect(buildingCost(i, 1)).toBeGreaterThan(buildingCost(i, 0));
      expect(buildingCost(i, 10)).toBeGreaterThan(buildingCost(i, 9));
    }
  });

  it("buys only what it can afford", () => {
    const s = newColony();
    expect(buy(s, 0)).toBe(false);
    s.ore = costOf(s, 0);
    expect(buy(s, 0)).toBe(true);
    expect(s.ore).toBe(0);
    expect(s.counts[0]).toBe(1);
    expect(ratePerSecond(s)).toBeGreaterThan(0);
  });

  it("gives the same ore for one long advance as for many short ones", () => {
    const a = newColony();
    a.counts = [5, 3, 1, 0];
    const b = structuredClone(a);
    advance(a, 3600);
    for (let i = 0; i < 36000; i++) advance(b, 0.1);
    expect(b.ore).toBeCloseTo(a.ore, 3);
  });

  it("stops mining when the rock is empty, then launches with a bonus", () => {
    const s = newColony();
    s.counts = [0, 0, 0, 100];
    advance(s, 1e9);
    expect(s.mined).toBe(rockCapacity(s));
    expect(rockLeft(s)).toBe(0);
    expect(tap(s)).toBe(0);
    expect(canLaunch(s)).toBe(true);
    const before = tapValue(newColony());
    expect(launch(s)).toBe(true);
    expect(s.launches).toBe(1);
    expect(s.counts).toEqual([0, 0, 0, 0]);
    expect(s.ore).toBe(0);
    expect(rockCapacity(s)).toBeGreaterThan(TUNING.rockSize);
    expect(tapValue(s)).toBeGreaterThan(before);
    expect(launchMultiplier(1)).toBeGreaterThan(1);
    expect(launch(s)).toBe(false);
  });

  it("caps offline time at 8 hours and ignores clocks going backwards", () => {
    expect(offlineSeconds(0, 60_000)).toBe(60);
    expect(offlineSeconds(0, 24 * 3600_000)).toBe(8 * 3600);
    expect(offlineSeconds(10_000, 5_000)).toBe(0);
    expect(offlineSeconds(NaN, 5_000)).toBe(0);
  });

  it("ignores negative or invalid time spans", () => {
    const s = newColony();
    s.counts = [1, 0, 0, 0];
    expect(advance(s, -5)).toBe(0);
    expect(advance(s, NaN)).toBe(0);
    expect(s.ore).toBe(0);
  });
});

describe("offline earnings", () => {
  it("credits exactly the same ore as live play for the same time", () => {
    const live = newColony();
    live.counts = [20, 10, 4, 2];
    const away = structuredClone(live);
    advance(live, TUNING.offlineCapSeconds);
    advance(away, offlineSeconds(0, TUNING.offlineCapSeconds * 1000));
    expect(away.ore).toBeCloseTo(live.ore, 6);
  });

  it("never credits more than 8 hours of production, however long away", () => {
    const eightHours = newColony();
    eightHours.counts = [20, 10, 4, 2];
    const month = structuredClone(eightHours);
    advance(eightHours, TUNING.offlineCapSeconds);
    advance(month, offlineSeconds(0, 30 * 24 * 3600_000));
    expect(month.ore).toBeCloseTo(eightHours.ore, 6);
  });
});
