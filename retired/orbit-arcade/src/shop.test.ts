import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, recordRun, type Progress } from "./progress";
import { ITEMS, balance, buy, canAfford, equip, hasAffordableUnlock, isOwned, itemById, nextUnlock, ships, trailColor, trails } from "./shop";
import { PERSONAS, median, playRun } from "./sim/personas";

const fresh = (): Progress => loadProgress(new SafeStorage("shop-test", null));
const run = (p: Progress, dust: number) => recordRun(p, { time: 20, score: 100, cause: "debris", ring: 1 }, dust);

describe("shop catalogue", () => {
  it("has at least 6 unlockable items across ships and trails, with unique ids", () => {
    expect(ITEMS.filter((i) => i.price > 0).length).toBeGreaterThanOrEqual(6);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    expect(ships().length).toBeGreaterThanOrEqual(3);
    expect(trails().length).toBeGreaterThanOrEqual(3);
  });

  it("has a free default ship and trail", () => {
    expect(itemById("classic")!.price).toBe(0);
    expect(itemById("spark")!.price).toBe(0);
  });

  it("prices rise on a curve: each paid item costs more than the one before, sorted by price", () => {
    const prices = ITEMS.filter((i) => i.price > 0).map((i) => i.price).sort((a, b) => a - b);
    for (let i = 1; i < prices.length; i++) expect(prices[i]!).toBeGreaterThan(prices[i - 1]!);
    expect(prices[prices.length - 1]!).toBeGreaterThanOrEqual(prices[0]! * 10);
  });
});

describe("buying and equipping", () => {
  it("buys with spendable stardust, keeps lifetime stardust, and refuses when short", () => {
    const p = fresh();
    run(p, 20);
    expect(buy(p, "ember")).toBe(false); // 50
    expect(buy(p, "scout")).toBe(true); // 15
    expect(balance(p)).toBe(5);
    expect(p.stardust).toBe(20);
    expect(isOwned(p, "scout")).toBe(true);
    expect(buy(p, "scout")).toBe(false); // already owned: no double charge
    expect(balance(p)).toBe(5);
    expect(buy(p, "nope")).toBe(false);
  });

  it("only equips owned items, one per slot", () => {
    const p = fresh();
    expect(equip(p, "scout")).toBe(false);
    run(p, 100);
    buy(p, "scout");
    buy(p, "frost");
    expect(equip(p, "scout")).toBe(true);
    expect(equip(p, "frost")).toBe(true);
    expect([p.ship, p.trail]).toEqual(["scout", "frost"]);
    expect(equip(p, "scout")).toBe(false); // already equipped
    expect(equip(p, "classic")).toBe(true);
    expect([p.ship, p.trail]).toEqual(["classic", "frost"]);
  });

  it("points at the cheapest unowned item and flags when it is affordable", () => {
    const p = fresh();
    expect(nextUnlock(p)!.id).toBe("scout");
    expect(hasAffordableUnlock(p)).toBe(false);
    run(p, 15);
    expect(canAfford(p, "scout")).toBe(true);
    expect(hasAffordableUnlock(p)).toBe(true);
    buy(p, "scout");
    expect(nextUnlock(p)!.id).toBe("frost");
  });

  it("returns nothing to buy once everything is owned", () => {
    const p = fresh();
    run(p, 100000);
    for (const i of ITEMS) buy(p, i.id);
    expect(nextUnlock(p)).toBeUndefined();
    expect(hasAffordableUnlock(p)).toBe(false);
  });

  it("round-trips ownership through storage", () => {
    const storage = new SafeStorage("shop-rt", null);
    const p = loadProgress(storage);
    run(p, 40);
    buy(p, "scout");
    equip(p, "scout");
    storage.set("progress-v1", p);
    const q = loadProgress(storage);
    expect([q.owned, q.ship, q.spent]).toEqual([["scout"], "scout", 15]);
  });
});

describe("rainbow trail", () => {
  it("changes colour over time; plain trails alternate their two colours", () => {
    const prism = itemById("prism")!;
    expect(trailColor(prism, 1, 0)).not.toBe(trailColor(prism, 1, 1));
    const frost = itemById("frost")!;
    expect(trailColor(frost, 1, 0)).toBe(frost.color);
    expect(trailColor(frost, 2, 0)).toBe(frost.accent);
  });
});

describe("pacing against the personas", () => {
  const dustPerRun = (name: string) => {
    const persona = PERSONAS.find((x) => x.name === name)!;
    return Array.from({ length: 30 }, (_, i) => playRun(persona, i + 1).dust);
  };

  it("a novice can afford the first unlock after 3 runs, and an average player can afford the three cheapest within 10 runs", () => {
    const first = nextUnlock(fresh())!.price;
    const novice = dustPerRun("novice");
    // Median-ish novice: 3 runs of the median amount covers the first item.
    expect(median(novice) * 3).toBeGreaterThanOrEqual(first);
    const avgMean = dustPerRun("average").reduce((a, b) => a + b, 0) / 30;
    // About a 10-minute session (10 runs): the three cheapest items are within reach.
    const cheapest3 = ITEMS.filter((i) => i.price > 0).map((i) => i.price).sort((x, y) => x - y).slice(0, 3).reduce((x, y) => x + y, 0);
    expect(avgMean * 10).toBeGreaterThanOrEqual(cheapest3);
  });

  it("the whole shop takes a long time: at least 50 average runs", () => {
    const total = ITEMS.reduce((a, i) => a + i.price, 0);
    const avgMean = dustPerRun("average").reduce((a, b) => a + b, 0) / 30;
    expect(total / avgMean).toBeGreaterThan(50);
  });
});
