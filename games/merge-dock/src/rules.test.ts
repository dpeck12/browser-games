import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { DAILY_STREAK_STEP, loadProgress, recordDailyWin, recordRush, recordWin, type Progress } from "./progress";
import { SLOT_COUNT, TUNING, canMerge, craneMerge, crateCode, deliver, initialState, merge, move, type DayState } from "./sim/dock";
import { NO_UPGRADES, type DayConfig, type Order } from "./sim/types";
import { balance, buyUpgrade, nextCost } from "./upgrades";

/**
 * Rule-level cases found by mutation testing (issue #204, `npm run mutation`): changes to the coin amounts, boundaries and
 * defaults that the earlier tests let through. Each assertion is an exact number or a boundary on purpose.
 */
const fresh = (): Progress => ({
  unlocked: 0, coins: 0, spent: 0, bestRush: {}, rushOn: false, dailyDone: {}, dailyStreak: 0, dailyLast: "",
  upgrades: { ...NO_UPGRADES }, bestShift: 0, bestCoins: {}, plays: {}, losses: {},
});

/** A day with a ship already berthed wanting `lines`, with `tide` seconds left. */
function berthed(lines: { tier: number; count: number; line?: number }[], tide = 7.2, day: DayConfig = DAYS[0]!): DayState {
  const order: Order = { lines };
  const s = initialState(day, [order, order]);
  const needs = new Array<number>(21).fill(0);
  for (const l of lines) needs[crateCode(l.line ?? 0, l.tier)] = l.count;
  s.ship = { index: 0, order, needs, tide, tideMax: tide };
  return s;
}

describe("delivery coins", () => {
  it("pays tier units times coinsPerUnit for a crate", () => {
    const s = berthed([{ tier: 3, count: 2 }]);
    s.slots[0] = crateCode(0, 3);
    expect(deliver(s, 0)).toBe(true);
    expect(s.coins).toBe(4 * TUNING.coinsPerUnit); // tier 3 = 4 units
    expect(s.events.at(-1)).toEqual({ type: "deliver", slot: 0, tier: crateCode(0, 3) });
    expect(s.slots[0]).toBe(0);
    expect(s.ship!.needs[crateCode(0, 3)]).toBe(1);
  });

  it("the day coin multiplier scales the payout", () => {
    const s = berthed([{ tier: 2, count: 1 }, { tier: 1, count: 1 }], 5, { ...DAYS[0]!, coinMult: 3 });
    s.slots[0] = crateCode(0, 2);
    deliver(s, 0);
    expect(s.coins).toBe(2 * 3);
  });

  it("filling the order adds the whole-second tide bonus, sails the ship and queues the next", () => {
    const s = berthed([{ tier: 1, count: 1 }], 7.2);
    s.slots[4] = crateCode(0, 1);
    deliver(s, 4);
    expect(s.coins).toBe(1 + Math.ceil(7.2) * TUNING.tideBonusPerSecond); // 1 + 8
    expect(s.ship).toBeNull();
    expect(s.shipsDone).toBe(1);
    expect(s.shipTimer).toBe(TUNING.shipGap);
    expect(s.events.at(-1)).toEqual({ type: "ship-sail", happy: true });
    expect(s.status).toBe("playing");
  });

  it("the multiplier also scales the tide bonus", () => {
    const s = berthed([{ tier: 1, count: 1 }], 3, { ...DAYS[0]!, coinMult: 2 });
    s.slots[4] = crateCode(0, 1);
    deliver(s, 4);
    expect(s.coins).toBe(2 + 3 * 2);
  });

  it("the last ship wins the day", () => {
    const s = berthed([{ tier: 1, count: 1 }]);
    s.orders = [s.orders[0]!];
    s.slots[4] = crateCode(0, 1);
    deliver(s, 4);
    expect(s.status).toBe("won");
    expect(s.events.map((e) => e.type)).toEqual(["deliver", "ship-sail", "won"]);
  });

  it("refuses a crate the ship does not want, or a fogged one", () => {
    const s = berthed([{ tier: 2, count: 1 }]);
    s.slots[0] = crateCode(0, 1);
    s.slots[1] = crateCode(0, 2);
    s.fog[1] = 1;
    expect(deliver(s, 0)).toBe(false);
    expect(deliver(s, 1)).toBe(false);
    expect(s.coins).toBe(0);
  });
});

describe("merge and move rules", () => {
  const dock = (): DayState => initialState(DAYS[0]!);

  it("merge makes one crate a tier up and says so", () => {
    const s = dock();
    s.slots.fill(0);
    s.slots[1] = crateCode(0, 2);
    s.slots[2] = crateCode(0, 2);
    expect(merge(s, 1, 2)).toBe(true);
    expect(s.slots[2]).toBe(crateCode(0, 3));
    expect(s.slots[1]).toBe(0);
    expect(s.events.at(-1)).toEqual({ type: "merge", from: 1, to: 2, tier: crateCode(0, 3) });
  });

  it("refuses: onto itself, different tiers, the top tier, an empty slot, a fogged crate, a finished day", () => {
    const s = dock();
    s.slots.fill(0);
    s.slots[1] = crateCode(0, 1);
    s.slots[2] = crateCode(0, 2);
    s.slots[4] = crateCode(0, TUNING.maxTier);
    s.slots[5] = crateCode(0, TUNING.maxTier);
    expect(canMerge(s, 1, 1)).toBe(false);
    expect(canMerge(s, 1, 2)).toBe(false);
    expect(canMerge(s, 4, 5)).toBe(false);
    expect(canMerge(s, 0, 1)).toBe(false);
    s.slots[6] = crateCode(0, 1);
    s.fog[6] = 2;
    expect(canMerge(s, 1, 6)).toBe(false);
    expect(canMerge(s, 6, 1)).toBe(false);
    s.fog[6] = 0;
    expect(canMerge(s, 1, 6)).toBe(true);
    s.status = "lost";
    expect(canMerge(s, 1, 6)).toBe(false);
  });

  it("move goes to an empty slot only: not a blocked one, not while fogged, not when the day is over", () => {
    const s = dock();
    s.slots.fill(0);
    s.slots[1] = crateCode(0, 1);
    s.slots[2] = crateCode(0, 1);
    const blocked = s.blocked.findIndex((b) => b);
    expect(blocked).toBeGreaterThanOrEqual(0);
    expect(move(s, 1, 2)).toBe(false); // occupied
    expect(move(s, 1, 1)).toBe(false);
    expect(move(s, 8, 5)).toBe(false); // nothing to move
    expect(move(s, 1, blocked)).toBe(false);
    s.fog[1] = 1;
    expect(move(s, 1, 5)).toBe(false);
    s.fog[1] = 0;
    expect(move(s, 1, 5)).toBe(true);
    expect(s.events.at(-1)).toEqual({ type: "move", from: 1, to: 5 });
    s.status = "won";
    expect(move(s, 5, 6)).toBe(false);
  });
});

describe("crane", () => {
  it("merges the lowest-tier pair first, within a cargo line", () => {
    const s = initialState(DAYS[0]!);
    s.slots.fill(0);
    s.slots[1] = crateCode(0, 2);
    s.slots[2] = crateCode(0, 2);
    s.slots[5] = crateCode(0, 1);
    s.slots[6] = crateCode(0, 1);
    expect(craneMerge(s)).toBe(true);
    expect(s.slots[6]).toBe(crateCode(0, 2)); // the tier-1 pair, not the tier-2 pair
    expect(s.slots[5]).toBe(0);
    expect(s.slots[1]).toBe(crateCode(0, 2));
  });

  it("does nothing with no pair, with a pair split across cargo lines, or at the top tier", () => {
    const s = initialState(DAYS[0]!);
    s.slots.fill(0);
    s.slots[1] = crateCode(0, 1);
    s.slots[2] = crateCode(1, 1);
    s.slots[3] = crateCode(0, TUNING.maxTier);
    s.slots[4] = crateCode(0, TUNING.maxTier);
    expect(craneMerge(s)).toBe(false);
  });

  it("skips a fogged crate, and the last slot is still reachable", () => {
    const s = initialState(DAYS[0]!);
    s.slots.fill(0);
    s.slots[0] = crateCode(0, 1);
    s.slots[SLOT_COUNT - 1] = crateCode(0, 1);
    s.fog[0] = 3;
    expect(craneMerge(s)).toBe(false);
    s.fog[0] = 0;
    expect(craneMerge(s)).toBe(true);
    expect(s.slots[SLOT_COUNT - 1]).toBe(crateCode(0, 2));
  });
});

describe("buying upgrades", () => {
  it("works with exactly enough coins, and not with one fewer", () => {
    const cost = nextCost(fresh(), "tide")!;
    const exact = fresh();
    exact.coins = cost;
    expect(buyUpgrade(exact, "tide")).toBe(true);
    expect(balance(exact)).toBe(0);
    expect(exact.upgrades.tide).toBe(1);
    const short = fresh();
    short.coins = cost - 1;
    expect(buyUpgrade(short, "tide")).toBe(false);
    expect(short.spent).toBe(0);
    expect(short.upgrades.tide).toBe(0);
  });
});

describe("recording wins", () => {
  it("a day win is a new best only when it beats the old one, and unlocks the next day without passing the last", () => {
    const p = fresh();
    expect(recordWin(p, "d1", 0, 5, 50)).toBe(true);
    expect(recordWin(p, "d1", 0, 5, 50)).toBe(false); // a tie is not a best
    expect(recordWin(p, "d1", 0, 5, 49)).toBe(false);
    expect(recordWin(p, "d1", 0, 5, 51)).toBe(true);
    expect(p.bestCoins.d1).toBe(51);
    expect(p.coins).toBe(50 + 50 + 49 + 51);
    expect(p.unlocked).toBe(1);
    recordWin(p, "d5", 4, 5, 10);
    expect(p.unlocked).toBe(4); // capped at the last day
    recordWin(p, "d1", 0, 5, 1);
    expect(p.unlocked).toBe(4); // never goes back
  });

  it("a Rush win keeps its own best and banks the coins", () => {
    const p = fresh();
    expect(recordRush(p, "d1", 0)).toBe(false);
    expect(recordRush(p, "d1", 30)).toBe(true);
    expect(recordRush(p, "d1", 30)).toBe(false);
    expect(recordRush(p, "d1", 20)).toBe(false);
    expect(p.bestRush.d1).toBe(30);
    expect(p.coins).toBe(80);
    expect(p.bestCoins.d1).toBeUndefined();
  });

  it("the daily win banks coins plus the streak bonus, and keeps only the newest 30 dates", () => {
    const p = fresh();
    for (let d = 0; d < 35; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      recordDailyWin(p, date, 10);
    }
    const kept = Object.keys(p.dailyDone).sort();
    expect(kept.length).toBe(30);
    expect(kept[0]).toBe("2026-01-06"); // the oldest five were dropped
    expect(kept.at(-1)).toBe("2026-02-04");

    const q = fresh();
    const r = recordDailyWin(q, "2026-03-01", 100);
    expect(q.coins).toBe(100 + DAILY_STREAK_STEP);
    expect(r.bonus).toBe(DAILY_STREAK_STEP);
    const r2 = recordDailyWin(q, "2026-03-02", 100);
    expect(q.coins).toBe(100 + DAILY_STREAK_STEP + 100 + DAILY_STREAK_STEP * 2);
    expect(r2.streak).toBe(2);
  });
});

describe("loading a save", () => {
  const load = (value: unknown): Progress => {
    const store = new Map<string, string>([["merge-dock:progress-v1", JSON.stringify(value)]]);
    return loadProgress(new SafeStorage("merge-dock", { getItem: (k) => store.get(k) ?? null, setItem: () => {}, removeItem: () => {} }));
  };

  it("an empty save gives the exact defaults", () => {
    expect(load({})).toEqual(fresh());
  });

  it("keeps good values", () => {
    const saved = { bestShift: 17, unlocked: 3, coins: 500, spent: 120, bestRush: { a: 1 }, rushOn: true, dailyDone: { "2026-01-01": 5 }, dailyStreak: 4, dailyLast: "2026-01-01", upgrades: { slots: 1, tide: 2, crane: 3, lucky: 0 }, bestCoins: { a: 9 }, plays: { a: 2 }, losses: { a: { "dock-full": 1, "ship-missed": 0 } } };
    expect(load(saved)).toEqual(saved);
  });

  it("drops values of the wrong type, and rushOn only counts when it is exactly true", () => {
    const p = load({ unlocked: "3", coins: null, spent: "9", rushOn: "yes", dailyStreak: "2", dailyLast: 5, upgrades: { slots: 9, tide: -2, crane: 1.9, lucky: null } });
    expect(p.unlocked).toBe(0);
    expect(p.coins).toBe(0);
    expect(p.spent).toBe(0);
    expect(p.rushOn).toBe(false);
    expect(p.dailyStreak).toBe(0);
    expect(p.dailyLast).toBe("");
    expect(p.upgrades).toEqual({ slots: 2, tide: 0, crane: 1, lucky: 0 });
  });
});
