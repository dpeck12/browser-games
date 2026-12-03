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
  refreshLayout,
  rockLeft,
  tap,
  tapValue,
  TUNING,
} from "./economy";
import { colonyWith, plainRun, plainScatter } from "./testkit";

describe("economy", () => {
  it("taps mine ore", () => {
    const s = newColony();
    expect(tap(s)).toBe(TUNING.tapBase);
    expect(s.ore).toBe(TUNING.tapBase);
    expect(s.taps).toBe(1);
  });

  it("costs rise with each machine of a kind", () => {
    for (let i = 0; i < 4; i++) {
      expect(buildingCost(i, 1)).toBeGreaterThan(buildingCost(i, 0));
      expect(buildingCost(i, 10)).toBeGreaterThan(buildingCost(i, 9));
    }
  });

  it("buys only what it can afford, onto the first free tile", () => {
    const s = newColony();
    expect(buy(s, 0)).toBe(false);
    s.ore = costOf(s, 0);
    expect(buy(s, 0)).toBe(true);
    expect(s.ore).toBe(0);
    expect(s.counts[0]).toBe(1);
    expect(s.grid[0]).toBe(0);
    expect(ratePerSecond(s)).toBeGreaterThan(0);
  });

  it("cannot buy on a full board", () => {
    const s = colonyWith({ drone: 20 });
    s.ore = 1e12;
    expect(buy(s, 0)).toBe(false);
    expect(s.ore).toBe(1e12);
  });

  it("gives the same ore for one long advance as for many short ones", () => {
    const a = colonyWith({ drone: 5, smelter: 3, habitat: 1 });
    const b = structuredClone(a);
    advance(a, 3600);
    for (let i = 0; i < 36000; i++) advance(b, 0.1);
    expect(b.ore).toBeCloseTo(a.ore, 3);
  });

  it("stops mining when the rock is empty, then launches with a bonus and a bigger board", () => {
    const s = colonyWith({ drill: 6 });
    advance(s, 1e12);
    expect(s.mined).toBe(rockCapacity(s));
    expect(rockLeft(s)).toBe(0);
    expect(tap(s)).toBe(0);
    expect(canLaunch(s)).toBe(true);
    const before = tapValue(newColony());
    const tiles = s.grid.length;
    expect(launch(s)).toBe(true);
    expect(s.launches).toBe(1);
    expect(s.counts).toEqual([0, 0, 0, 0]);
    expect(s.grid.every((k) => k === -1)).toBe(true);
    expect(s.grid.length).toBeGreaterThan(tiles);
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
    const s = colonyWith({ drone: 1 });
    expect(advance(s, -5)).toBe(0);
    expect(advance(s, NaN)).toBe(0);
    expect(s.ore).toBe(0);
  });
});

describe("offline earnings", () => {
  it("credits exactly the same ore as live play for the same time", () => {
    const live = colonyWith({ drone: 8, smelter: 5, habitat: 3, drill: 2 });
    const away = structuredClone(live);
    advance(live, TUNING.offlineCapSeconds);
    advance(away, offlineSeconds(0, TUNING.offlineCapSeconds * 1000));
    expect(away.ore).toBeCloseTo(live.ore, 6);
  });

  it("never credits more than 8 hours of production, however long away", () => {
    const eightHours = colonyWith({ drone: 8, smelter: 5, habitat: 3, drill: 2 });
    const month = structuredClone(eightHours);
    advance(eightHours, TUNING.offlineCapSeconds);
    advance(month, offlineSeconds(0, 30 * 24 * 3600_000));
    expect(month.ore).toBeCloseTo(eightHours.ore, 6);
  });

  it("is made by the board as it stands: the same machines placed better earn more while away", () => {
    // The same machines (Drones beside Habitats, Smelters beside Drones, Drills beside Smelters) in two layouts.
    const [a, b, c, d] = plainRun(4);
    const good = newColony();
    good.grid[a!] = 2; good.grid[b!] = 0; good.grid[c!] = 1; good.grid[d!] = 3;
    const [p, q, r, s] = plainScatter(4);
    const bad = newColony();
    bad.grid[p!] = 0; bad.grid[q!] = 1; bad.grid[r!] = 2; bad.grid[s!] = 3;
    refreshLayout(good);
    refreshLayout(bad);
    advance(good, 3600);
    advance(bad, 3600);
    expect(good.ore).toBeGreaterThan(bad.ore * 1.1);
  });
});
