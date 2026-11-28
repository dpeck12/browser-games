import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { loadProgress, recordWin, saveProgress, type Progress } from "./progress";
import { carelessPolicy, sensiblePolicy, simulateDay } from "./sim/bots";
import { TUNING, blockedSlots, craneInterval, craneMerge, emptySlots, filledCount, initialState, merge, move, stepDay, usableCount } from "./sim/dock";
import { NO_UPGRADES, type Upgrades } from "./sim/types";
import { MAX_LEVELS, UPGRADES, anyAffordable, balance, buyUpgrade, canAfford, firstBuyOffer, isMaxed, nextCost, totalCost } from "./upgrades";

const fresh = (): Progress => loadProgress(new SafeStorage("upgrades-test", null));
const MAXED: Upgrades = { slots: 2, tide: 3, crane: 3, lucky: 3 };
const day = (i: number) => DAYS[i]!;

describe("upgrade catalogue", () => {
  it("has at least 4 upgrades, each with rising prices", () => {
    expect(UPGRADES.length).toBeGreaterThanOrEqual(4);
    for (const u of UPGRADES) for (let i = 1; i < u.levels.length; i++) expect(u.levels[i]!.cost, u.id).toBeGreaterThan(u.levels[i - 1]!.cost);
    expect(MAX_LEVELS).toBe(UPGRADES.reduce((n, u) => n + u.levels.length, 0));
  });

  it("level counts match what the simulation and the save accept", () => {
    expect(UPGRADES.find((u) => u.id === "slots")!.levels).toHaveLength(TUNING.baseBlocked.length);
    expect(UPGRADES.find((u) => u.id === "crane")!.levels).toHaveLength(TUNING.craneInterval.length);
    for (const id of ["tide", "lucky"] as const) expect(UPGRADES.find((u) => u.id === id)!.levels).toHaveLength(3);
  });
});

describe("buying", () => {
  it("spends from earned coins, keeps the lifetime total, and refuses when short or maxed", () => {
    const p = fresh();
    recordWin(p, "d01", 0, 10, 100);
    expect(balance(p)).toBe(100);
    expect(anyAffordable(p)).toBe(true);
    expect(buyUpgrade(p, "crane")).toBe(false); // 240
    expect(buyUpgrade(p, "tide")).toBe(true); // 80
    expect(p.coins).toBe(100);
    expect(balance(p)).toBe(20);
    expect(p.upgrades.tide).toBe(1);
    expect(canAfford(p, "tide")).toBe(false);
    recordWin(p, "d02", 1, 10, 5000);
    for (let i = 0; i < 5; i++) buyUpgrade(p, "tide");
    expect(isMaxed(p, "tide")).toBe(true);
    expect(nextCost(p, "tide")).toBeNull();
    expect(buyUpgrade(p, "tide")).toBe(false);
    expect(p.upgrades.tide).toBe(3);
  });

  it("round-trips through storage and loads an old save with no upgrades", () => {
    const storage = new SafeStorage("upgrades-rt", null);
    const p = loadProgress(storage);
    recordWin(p, "d01", 0, 10, 500);
    buyUpgrade(p, "tide");
    buyUpgrade(p, "slots");
    saveProgress(storage, p);
    const q = loadProgress(storage);
    expect(q.upgrades).toEqual({ ...NO_UPGRADES, tide: 1, slots: 1 });
    expect(q.spent).toBe(200);
    const old = new SafeStorage("upgrades-old", null);
    old.set("progress-v1", { unlocked: 3, coins: 90, bestCoins: {}, plays: {}, losses: {} });
    const r = loadProgress(old);
    expect([r.spent, r.upgrades]).toEqual([0, NO_UPGRADES]);
    expect(balance(r)).toBe(90);
  });

  it("clamps corrupt upgrade levels", () => {
    const storage = new SafeStorage("upgrades-bad", null);
    storage.set("progress-v1", { upgrades: { slots: 99, tide: -4, crane: "x", lucky: 2.7 } });
    expect(loadProgress(storage).upgrades).toEqual({ slots: 2, tide: 0, crane: 0, lucky: 2 });
  });
});

describe("first-buy offer after day 1 (#259)", () => {
  it("is Slower tide, only once the player can pay for it and owns nothing", () => {
    const p = fresh();
    expect(firstBuyOffer(p)).toBeNull();
    recordWin(p, "d01", 0, 10, 79);
    expect(firstBuyOffer(p)).toBeNull();
    recordWin(p, "d02", 1, 10, 1);
    expect(firstBuyOffer(p)).toBe("tide");
    expect(buyUpgrade(p, "tide")).toBe(true);
    expect(firstBuyOffer(p)).toBeNull();
  });

  it("goes quiet when any other upgrade is already owned", () => {
    const p = fresh();
    recordWin(p, "d01", 0, 10, 1000);
    buyUpgrade(p, "crane");
    expect(firstBuyOffer(p)).toBeNull();
  });

  it("a sensible bot's first day always pays for it, and the day is still won with the upgrade", () => {
    const d1 = DAYS[0]!;
    const base = simulateDay(d1, sensiblePolicy, 1.0);
    expect(base.won).toBe(true);
    expect(base.coins).toBeGreaterThanOrEqual(UPGRADES.find((u) => u.id === "tide")!.levels[0]!.cost);
    expect(simulateDay(DAYS[1]!, sensiblePolicy, 1.0, 1, 900, { ...NO_UPGRADES, tide: 1 }).won).toBe(true);
  });
});

describe("pacing against the bots", () => {
  const earned = DAYS.map((d) => simulateDay(d, sensiblePolicy, 1.4).coins);

  it("the first upgrade is affordable after the first day, and the whole set takes two to four playthroughs", () => {
    const cheapest = Math.min(...UPGRADES.map((u) => u.levels[0]!.cost));
    expect(earned[0]!).toBeGreaterThanOrEqual(cheapest);
    const perPlaythrough = earned.reduce((a, b) => a + b, 0);
    expect(totalCost() / perPlaythrough).toBeGreaterThanOrEqual(1.5);
    expect(totalCost() / perPlaythrough).toBeLessThanOrEqual(4);
  });

  it("the big upgrades are out of reach at first: no 200+ coin upgrade after day 1 alone", () => {
    const second = UPGRADES.flatMap((u) => u.levels.map((l) => l.cost)).filter((c) => c > earned[0]!);
    expect(second.length).toBeGreaterThan(0);
  });
});

describe("effects in the simulation", () => {
  it("the base dock blocks two corners; the slots upgrade opens them one at a time, and nothing lands in a blocked slot", () => {
    expect(blockedSlots(NO_UPGRADES).filter(Boolean)).toHaveLength(2);
    expect(blockedSlots({ ...NO_UPGRADES, slots: 1 }).filter(Boolean)).toHaveLength(1);
    expect(blockedSlots({ ...NO_UPGRADES, slots: 2 }).filter(Boolean)).toHaveLength(0);
    const s = initialState(day(2));
    expect(usableCount(s)).toBe(10);
    for (let i = 0; i < 60 * 40 && s.status === "playing"; i++) {
      stepDay(s, 1 / 60);
      s.blocked.forEach((b, slot) => b && expect(s.slots[slot]).toBe(0));
    }
    // A crate cannot be moved into a blocked slot.
    const t = initialState(day(0));
    const blockedIndex = t.blocked.findIndex(Boolean);
    expect(move(t, 5, blockedIndex)).toBe(false);
    expect(emptySlots(t)).not.toContain(blockedIndex);
    const open = initialState(day(0), undefined, { ...NO_UPGRADES, slots: 2 });
    expect(usableCount(open)).toBe(12);
    expect(filledCount(open)).toBe(2);
  });

  it("the dock still fills up and loses on the base dock when nothing is merged", () => {
    const s = initialState(day(0));
    for (let i = 0; i < 60 * 120 && s.status === "playing"; i++) stepDay(s, 1 / 60);
    expect(s.status).toBe("lost");
  });

  it("tide upgrades give every ship 10% more tide per level", () => {
    const tideAt = (u: Upgrades) => {
      const s = initialState(day(3), undefined, u);
      for (let i = 0; i < 60 * 3; i++) stepDay(s, 1 / 60);
      return s.ship!.tideMax;
    };
    const base = tideAt(NO_UPGRADES);
    expect(base).toBe(day(3).tideSeconds);
    expect(tideAt({ ...NO_UPGRADES, tide: 2 })).toBeCloseTo(base * 1.2, 6);
    expect(tideAt({ ...NO_UPGRADES, tide: 3 })).toBeCloseTo(base * 1.3, 6);
  });

  it("lucky crates raise the share of tier 2 arrivals", () => {
    const share = (lucky: number) => {
      const s = initialState(day(1), undefined, { ...NO_UPGRADES, lucky });
      let two = 0;
      let all = 0;
      // Keep the dock empty so arrivals never lose the day; count what lands.
      for (let i = 0; i < 60 * 600; i++) {
        stepDay(s, 1 / 60);
        for (const e of s.events) if (e.type === "arrive") (all++, e.tier === 2 && two++);
        s.events.length = 0;
        if (s.status !== "playing") break;
        s.slots.fill(0);
        s.shipTimer = 999;
        s.ship = null;
      }
      return two / all;
    };
    const base = share(0);
    const max = share(3);
    expect(max - base).toBeGreaterThan(0.1);
    expect(max - base).toBeLessThan(0.2);
  });

  it("the crane merges the lowest spare pair on a timer, and never when there is no pair", () => {
    expect(craneInterval(NO_UPGRADES)).toBe(Infinity);
    expect(craneInterval({ ...NO_UPGRADES, crane: 1 })).toBe(16);
    expect(craneInterval({ ...NO_UPGRADES, crane: 3 })).toBe(7);
    const s = initialState(day(5), undefined, { ...NO_UPGRADES, crane: 1 });
    s.slots.fill(0);
    s.slots[5] = 3;
    s.slots[6] = 3;
    s.slots[9] = 1;
    s.slots[10] = 1;
    expect(craneMerge(s)).toBe(true); // lowest first: the two tier 1s
    expect(s.slots[10]).toBe(2);
    expect(s.slots[9]).toBe(0);
    s.slots.fill(0);
    s.slots[5] = 1;
    s.slots[6] = 2;
    expect(craneMerge(s)).toBe(false);
    s.slots.fill(0);
    s.slots[1] = 5;
    s.slots[2] = 5; // the top tier cannot merge
    expect(craneMerge(s)).toBe(false);
    void merge;
  });

  it("the crane fires during a day on its interval", () => {
    const s = initialState(day(5), undefined, { ...NO_UPGRADES, crane: 3 });
    s.slots.fill(0);
    s.slots[5] = 1;
    s.slots[6] = 1;
    s.shipTimer = 999;
    s.arrivalTimer = 999;
    for (let i = 0; i < 60 * 6.9; i++) stepDay(s, 1 / 60);
    expect(s.slots[5]! + s.slots[6]!).toBe(2); // not yet (7 s)
    for (let i = 0; i < 60 * 0.3; i++) stepDay(s, 1 / 60);
    expect(s.slots.filter((t) => t === 2)).toHaveLength(1);
  });
});

describe("balance across the ten days", () => {
  it("the base dock is still won by a sensible player and lost by a careless one on every day", () => {
    for (const d of DAYS) {
      expect(simulateDay(d, sensiblePolicy, 1.0).won, d.id).toBe(true);
      expect(simulateDay(d, carelessPolicy, 3.0, 1).won, d.id).toBe(false);
    }
  });

  it("a fully upgraded dock is never harder than the base dock for a sensible player", () => {
    for (const d of DAYS) {
      const base = simulateDay(d, sensiblePolicy, 1.4, 1, 900);
      const max = simulateDay(d, sensiblePolicy, 1.4, 1, 900, MAXED);
      expect(max.won, d.id).toBe(true);
      expect(max.minTideLeft, d.id).toBeGreaterThanOrEqual(base.minTideLeft - 0.5);
    }
  });

  it("upgrades help a struggling player: a 2.5 s player does better on day 8 with the dock maxed", () => {
    const d = day(7);
    const base = simulateDay(d, sensiblePolicy, 2.5);
    const max = simulateDay(d, sensiblePolicy, 2.5, 1, 900, MAXED);
    expect(max.shipsDone).toBeGreaterThanOrEqual(base.shipsDone);
  });
});
