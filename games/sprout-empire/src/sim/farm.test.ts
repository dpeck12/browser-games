import { describe, expect, it } from "vitest";
import { advance, buy, canFestival, costOf, festival, growthRate, harvest, harvestValue, isMaxed, advanceBy, offlineSeconds, newFarm, seasonGoal, seasonMultiplier, tap, TUNING } from "./farm";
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
    // 5 sprinklers at +10% each: 1.5x speed, so a plot is ready in growSeconds / 1.5.
    expect(growthRate(f) / before).toBeCloseTo(1 + 5 * TUNING.sprinklerBoost, 9);
    advance(f, TUNING.growSeconds / 1.5);
    expect(f.plots[0]).toBeCloseTo(1, 6);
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

describe("Sprout Empire plot cap", () => {
  it("refuses to buy plots past maxPlots, even with plenty of coins", () => {
    const f = newFarm();
    f.coins = 1e12;
    while (f.plots.length < TUNING.maxPlots) expect(buy(f, "plot")).toBe(true);
    expect(isMaxed(f, "plot")).toBe(true);
    const coins = f.coins;
    expect(buy(f, "plot")).toBe(false);
    expect(f.plots).toHaveLength(TUNING.maxPlots);
    expect(f.coins).toBe(coins);
    expect(isMaxed(f, "barn")).toBe(false);
  });

  it("the cap fits the 4-column grid: at most 3 rows", () => {
    expect(TUNING.maxPlots % 4).toBe(0);
    expect(TUNING.maxPlots / 4).toBeLessThanOrEqual(3);
  });
});

describe("Sprout Empire offline earnings", () => {
  it("caps offline time and ignores clocks going backwards", () => {
    expect(offlineSeconds(0, 60_000)).toBe(60);
    expect(offlineSeconds(0, 30 * 24 * 3600_000)).toBe(TUNING.offlineCapSeconds);
    expect(offlineSeconds(10_000, 5_000)).toBe(0);
    expect(offlineSeconds(NaN, 5_000)).toBe(0);
  });

  it("a farm with barns earns while away, in step with live play; one without earns nothing", () => {
    const make = () => {
      const f = newFarm();
      f.barns = 2;
      return f;
    };
    const live = make();
    for (let i = 0; i < 600; i++) advance(live, 0.25);
    const away = make();
    advanceBy(away, 150);
    expect(away.coins).toBeCloseTo(live.coins, 6);
    expect(away.coins).toBeGreaterThan(0);
    expect(advanceBy(newFarm(), 3600)).toBe(0);
  });

  it("8 hours away earns the same as a month away", () => {
    const a = newFarm();
    const b = newFarm();
    a.barns = b.barns = 3;
    advanceBy(a, offlineSeconds(0, TUNING.offlineCapSeconds * 1000));
    advanceBy(b, offlineSeconds(0, 30 * 24 * 3600_000));
    expect(b.coins).toBe(a.coins);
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
  // With plots capped at TUNING.maxPlots the gap grew from about 2.5 to 3.5 minutes (fewer things to buy).
  it("a light tapper (0.5 taps/s) never waits more than 4 minutes between purchases", () => {
    expect(light.longestWait).toBeLessThan(240);
  });
});
