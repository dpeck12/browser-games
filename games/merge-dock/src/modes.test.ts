import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { DAILY_COIN_MULT, DAILY_TEMPLATES, RUSH_COIN_MULT, dailyConfig, rushOf } from "./modes";
import { DAILY_STREAK_STEP, dayCleared, liveDailyStreak, loadProgress, recordDailyWin, recordRush, recordWin, type Progress } from "./progress";
import { sensiblePolicy, simulateDay } from "./sim/bots";
import { generateOrders } from "./sim/dock";

const fresh = (): Progress => loadProgress(new SafeStorage("modes-test", null));
const date = (d: number) => `2027-02-${String(d).padStart(2, "0")}`;

describe("Rush mode", () => {
  it("every day has Rush numbers, and Rush makes the tide shorter and crates faster for double coins", () => {
    for (const d of DAYS) {
      const r = rushOf(d)!;
      expect(r, d.id).not.toBeNull();
      expect(r.tideSeconds).toBeLessThan(d.tideSeconds);
      expect(r.arrivalInterval).toBeLessThan(d.arrivalInterval);
      expect(r.coinMult).toBe(RUSH_COIN_MULT * (d.coinMult ?? 1));
      expect(r.id).toBe(`${d.id}-rush`);
      expect(r.ships).toBe(d.ships);
    }
    expect(rushOf({ ...DAYS[0]!, rush: undefined })).toBeNull();
  });

  it("a quick player (0.8 s per drag) can clear every Rush day with tide to spare", () => {
    for (const d of DAYS) {
      const r = simulateDay(rushOf(d)!, sensiblePolicy, 0.8);
      expect(r.won, d.id).toBe(true);
      expect(r.minTideLeft, d.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("is real pressure: a 1.0 s player fills 5+ slots on most days (the base days never go past 4 for a sensible player on early days), and a 1.4 s player cannot keep up", () => {
    let crowded = 0;
    let slowLosses = 0;
    for (const d of DAYS) {
      if (simulateDay(rushOf(d)!, sensiblePolicy, 1.0).maxFill >= 5) crowded++;
      if (!simulateDay(rushOf(d)!, sensiblePolicy, 1.4).won) slowLosses++;
    }
    expect(crowded).toBeGreaterThanOrEqual(7);
    expect(slowLosses).toBeGreaterThanOrEqual(8);
  });

  it("pays more: the same player earns well over the normal coins", () => {
    const d = DAYS[4]!;
    const base = simulateDay(d, sensiblePolicy, 0.8);
    const rush = simulateDay(rushOf(d)!, sensiblePolicy, 0.8);
    // Double coins per crate, but less tide is left to bonus, so the total is a bit under 2x.
    expect(rush.coins).toBeGreaterThan(base.coins * 1.3);
  });

  it("banks coins and its own best without touching the base day unlock or best", () => {
    const p = fresh();
    expect(dayCleared(p, "d03")).toBe(false);
    recordWin(p, "d03", 2, 10, 100);
    expect(dayCleared(p, "d03")).toBe(true);
    const unlocked = p.unlocked;
    expect(recordRush(p, "d03", 250)).toBe(true);
    expect(recordRush(p, "d03", 200)).toBe(false);
    expect(p.bestRush.d03).toBe(250);
    expect(p.coins).toBe(100 + 250 + 200);
    expect(p.unlocked).toBe(unlocked);
    expect(p.bestCoins.d03).toBe(100);
  });
});

describe("daily harbour", () => {
  const configs = Array.from({ length: 28 }, (_, i) => dailyConfig(date(i + 1)));

  it("is the same for a date and different between dates", () => {
    expect(dailyConfig("2027-02-03")).toEqual(dailyConfig("2027-02-03"));
    expect(new Set(configs.map((c) => c.id.slice(0, "daily-2027-02-03".length))).size).toBe(28);
    const orders = new Set(configs.map((c) => JSON.stringify(generateOrders(c))));
    expect(orders.size).toBeGreaterThan(20);
  });

  it("is built from a later day and pays 1.5x", () => {
    for (const c of configs) {
      const template = DAILY_TEMPLATES.find((t) => t.ships === c.ships && t.tideSeconds === c.tideSeconds && t.arrivalInterval === c.arrivalInterval)!;
      expect(c.coinMult).toBe(DAILY_COIN_MULT * (template.coinMult ?? 1));
      expect(DAILY_TEMPLATES.some((t) => t.ships === c.ships && t.tideSeconds === c.tideSeconds && t.arrivalInterval === c.arrivalInterval)).toBe(true);
      expect(c.fixedOrders).toBeUndefined();
    }
  });

  it("can always be cleared: a sensible 1.4 s player wins every date for four weeks with 4 s of tide to spare", () => {
    for (const c of configs) {
      const r = simulateDay(c, sensiblePolicy, 1.4);
      expect(r.won, `${c.id}: ${JSON.stringify(r)}`).toBe(true);
      expect(r.minTideLeft, c.id).toBeGreaterThanOrEqual(4);
    }
  });

  it("also holds across a month end and a new year", () => {
    for (const k of ["2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01", "2028-02-29"]) {
      const r = simulateDay(dailyConfig(k), sensiblePolicy, 1.4);
      expect(r.won, k).toBe(true);
    }
  });
});

describe("daily streak and saves", () => {
  it("pays a streak bonus once per date, 20 per streak day up to 7, and restarts after a gap", () => {
    const p = fresh();
    const w1 = recordDailyWin(p, "2027-02-01", 100);
    expect([w1.first, w1.bonus, w1.streak]).toEqual([true, DAILY_STREAK_STEP, 1]);
    const w2 = recordDailyWin(p, "2027-02-02", 100);
    expect([w2.bonus, w2.streak]).toEqual([DAILY_STREAK_STEP * 2, 2]);
    const again = recordDailyWin(p, "2027-02-02", 150);
    expect([again.first, again.bonus]).toEqual([false, 0]);
    expect(p.dailyDone["2027-02-02"]).toBe(150);
    for (let d = 3; d <= 10; d++) recordDailyWin(p, date(d), 100);
    expect(p.dailyStreak).toBe(10);
    expect(recordDailyWin(p, date(11), 100).bonus).toBe(DAILY_STREAK_STEP * 7);
    recordDailyWin(p, date(15), 100);
    expect(p.dailyStreak).toBe(1);
  });

  it("adds the day coins and the bonus to the balance", () => {
    const p = fresh();
    recordDailyWin(p, "2027-02-01", 120);
    expect(p.coins).toBe(120 + DAILY_STREAK_STEP);
  });

  it("shows a live streak only if the last clear was today or yesterday", () => {
    const p = fresh();
    recordDailyWin(p, "2027-02-01", 100);
    expect(liveDailyStreak(p, "2027-02-01")).toBe(1);
    expect(liveDailyStreak(p, "2027-02-02")).toBe(1);
    expect(liveDailyStreak(p, "2027-02-04")).toBe(0);
    expect(liveDailyStreak(fresh(), "2027-02-04")).toBe(0);
  });

  it("keeps only the newest 30 dates", () => {
    const p = fresh();
    for (let i = 0; i < 40; i++) recordDailyWin(p, new Date(Date.UTC(2027, 2, 1 + i)).toISOString().slice(0, 10), 50);
    expect(Object.keys(p.dailyDone)).toHaveLength(30);
    expect(p.dailyStreak).toBe(40);
  });

  it("round-trips and loads an old save without any of it", () => {
    const storage = new SafeStorage("modes-rt", null);
    const p = loadProgress(storage);
    recordRush(p, "d01", 90);
    recordDailyWin(p, "2027-02-01", 60);
    p.rushOn = true;
    storage.set("progress-v1", p);
    const q = loadProgress(storage);
    expect([q.bestRush, q.rushOn, q.dailyLast, q.dailyStreak]).toEqual([{ d01: 90 }, true, "2027-02-01", 1]);
    const old = new SafeStorage("modes-old", null);
    old.set("progress-v1", { unlocked: 2, coins: 50, bestCoins: {}, plays: {}, losses: {} });
    const r = loadProgress(old);
    expect([r.bestRush, r.rushOn, r.dailyDone, r.dailyStreak, r.dailyLast]).toEqual([{}, false, {}, 0, ""]);
  });
});
