import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { DAILY_STREAK_CAP, DAILY_STREAK_STEP, addBonusCoins, liveDailyStreak, recordDailyWin, type Progress } from "./progress";
import { canDeliver, initialState } from "./sim/dock";
import { NO_UPGRADES } from "./sim/types";
import { levelOf } from "./upgrades";

/** Small cases the other tests leave out, found with `vitest --coverage` (issue #204). */
const fresh = (): Progress => ({
  unlocked: 0, coins: 0, spent: 0, bestRush: {}, rushOn: false, dailyDone: {}, dailyStreak: 0, dailyLast: "",
  upgrades: { ...NO_UPGRADES }, bestShift: 0, bestCoins: {}, plays: {}, losses: {},
});

describe("daily harbour record", () => {
  it("a second win on the same date adds coins but no new streak or bonus", () => {
    const p = fresh();
    const first = recordDailyWin(p, "2026-11-20", 100);
    const again = recordDailyWin(p, "2026-11-20", 150);
    expect(first.first).toBe(true);
    expect(again).toMatchObject({ first: false, bonus: 0, streak: 1 });
    expect(p.dailyDone["2026-11-20"]).toBe(150);
  });

  it("a gap of more than a day restarts the streak, and the bonus is capped", () => {
    const p = fresh();
    recordDailyWin(p, "2026-11-01", 10);
    expect(recordDailyWin(p, "2026-11-05", 10).streak).toBe(1);
    let last = recordDailyWin(p, "2026-11-06", 10);
    for (let d = 7; d <= 20; d++) last = recordDailyWin(p, `2026-11-${String(d).padStart(2, "0")}`, 10);
    expect(last.streak).toBeGreaterThan(DAILY_STREAK_CAP);
    expect(last.bonus).toBe(DAILY_STREAK_STEP * DAILY_STREAK_CAP);
  });

  it("an earlier date played late does not move the last-played date back", () => {
    const p = fresh();
    recordDailyWin(p, "2026-11-10", 10);
    recordDailyWin(p, "2026-11-08", 10);
    expect(p.dailyLast).toBe("2026-11-10");
  });

  it("the streak shows as alive for yesterday and dead after two days", () => {
    const p = fresh();
    expect(liveDailyStreak(p, "2026-11-10")).toBe(0);
    recordDailyWin(p, "2026-11-10", 10);
    expect(liveDailyStreak(p, "2026-11-11")).toBe(1);
    expect(liveDailyStreak(p, "2026-11-12")).toBe(0);
  });

  it("the doubled reward adds the coins again and records twice the best", () => {
    const p = fresh();
    addBonusCoins(p, "d1", 40);
    addBonusCoins(p, "d1", 10);
    expect(p.coins).toBe(50);
    expect(p.bestCoins.d1).toBe(80);
  });
});

describe("small accessors", () => {
  it("levelOf reads an upgrade level", () => {
    const p = fresh();
    p.upgrades.crane = 2;
    expect(levelOf(p, "crane")).toBe(2);
  });

  it("canDeliver is false for a slot that does not exist", () => {
    const s = initialState(DAYS[0]!);
    expect(canDeliver(s, 999)).toBe(false);
    expect(canDeliver(s, -1)).toBe(false);
  });
});
