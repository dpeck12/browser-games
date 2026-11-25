import { describe, expect, it } from "vitest";
import { advance, buy, canFestival, costOf, festival, growthRate, harvest, harvestValue, newFarm, seasonGoal, seasonMultiplier, tap, TUNING } from "./farm";
import { simulate } from "./player";

describe("Sprout Empire economy", () => {
  it("a plot grows to ready in growSeconds with no sprinklers", () => {
    const f = newFarm();
    advance(f, TUNING.growSeconds);
    expect(f.plots[0]).toBeCloseTo(1, 6);
  });

  it("sprinklers speed up growth", () => {
    const f = newFarm();
    const before = growthRate(f);
    f.sprinklers = 5;
    expect(growthRate(f)).toBeGreaterThan(before);
  });

  it("tapping a ready plot harvests it for coins; tapping an empty one only counts as a tap", () => {
    const f = newFarm();
    expect(tap(f, 0)).toBe(0);
    expect(f.taps).toBe(1);
    f.plots[0] = 1;
    const gained = tap(f, 0);
    expect(gained).toBe(harvestValue(f));
    expect(f.plots[0]).toBe(0);
    expect(f.coins).toBe(gained);
  });

  it("markets and the season bonus raise what a harvest sells for", () => {
    const f = newFarm();
    const base = harvestValue(f);
    f.markets = 2;
    expect(harvestValue(f)).toBeGreaterThan(base);
    f.markets = 0;
    f.season = 2;
    expect(harvestValue(f)).toBeCloseTo(base * seasonMultiplier(2), 6);
  });

  it("buy refuses what you can't afford and charges the right amount", () => {
    const f = newFarm();
    expect(buy(f, "barn")).toBe(false);
    f.coins = 10_000;
    const cost = costOf(f, "barn");
    expect(buy(f, "barn")).toBe(true);
    expect(f.barns).toBe(1);
    expect(f.coins).toBe(10_000 - cost);
  });

  it("costs rise with each purchase", () => {
    const f = newFarm();
    const first = costOf(f, "plot");
    f.plots.push(0);
    expect(costOf(f, "plot")).toBeGreaterThan(first);
  });

  it("barns harvest ready plots on their own", () => {
    const f = newFarm();
    f.plots = [1, 1, 1];
    f.barns = 2;
    advance(f, 5);
    expect(f.harvests).toBeGreaterThanOrEqual(3);
  });

  it("the festival needs the season goal, then resets the farm and keeps the bonus", () => {
    const f = newFarm();
    expect(festival(f)).toBe(false);
    f.seasonEarned = seasonGoal(0);
    f.coins = 123;
    f.sprinklers = 4;
    f.plots = [0.5, 0.5, 0.5, 0.5];
    expect(canFestival(f)).toBe(true);
    expect(festival(f)).toBe(true);
    expect(f.season).toBe(1);
    expect(f.coins).toBe(0);
    expect(f.sprinklers).toBe(0);
    expect(f.plots).toHaveLength(TUNING.startPlots);
    expect(f.seasonEarned).toBe(0);
  });

  it("season goals grow each season", () => {
    expect(seasonGoal(1)).toBeGreaterThan(seasonGoal(0));
    expect(seasonGoal(2)).toBeGreaterThan(seasonGoal(1));
  });

  it("harvest on an empty or missing plot returns 0", () => {
    const f = newFarm();
    expect(harvest(f, 0)).toBe(0);
    expect(harvest(f, 99)).toBe(0);
  });
});

describe("Sprout Empire pacing (simulated player)", () => {
  // Tuning aid: PACING_REPORT=1 npx vitest run games/sprout-empire
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const casual = simulate(3, 3600);
  const light = simulate(0.5, 3600);
  if (env?.PACING_REPORT) {
    console.log({ casual, light });
  }

  it("a casual player (3 taps/s) makes a first purchase within 30 seconds", () => {
    expect(casual.firstBuy).toBeLessThan(30);
  });

  it("a casual player reaches the first festival in 15 to 30 minutes", () => {
    expect(casual.firstFestival).not.toBeNull();
    expect(casual.firstFestival! / 60).toBeGreaterThan(15);
    expect(casual.firstFestival! / 60).toBeLessThan(30);
  });

  // The longest gap is usually the saving before the festival, once there is little left to buy.
  it("a light tapper (0.5 taps/s) never waits more than 3 minutes between purchases", () => {
    expect(light.longestWait).toBeLessThan(180);
  });
});
