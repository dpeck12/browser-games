import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { canDeliver, canMerge, crateCode, deliver, generateOrders, initialState, lineOf, merge, move, stepDay, tierOf, tierUnits } from "./sim/dock";
import type { DayConfig } from "./sim/types";

const TEA_DAY: DayConfig = {
  id: "t-tea",
  name: "Tea test",
  harbour: 1,
  second: { chance: 0.25, maxOrderTier: 2 },
  ships: 3,
  maxOrderTier: 3,
  orderUnits: [3, 6],
  maxLines: 2,
  arrivalInterval: 2,
  tier2Chance: 0,
  tideSeconds: 30,
  startCrates: [],
  fixedOrders: [{ lines: [{ tier: 2, count: 1, line: 1 }, { tier: 1, count: 1 }] }],
};
const FOG_DAY: DayConfig = { ...TEA_DAY, id: "t-fog", fog: 2, second: undefined, fixedOrders: undefined };

const run = (s: ReturnType<typeof initialState>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) stepDay(s, 1 / 60);
};

describe("crate codes", () => {
  it("encode a cargo line and a tier", () => {
    expect(crateCode(0, 3)).toBe(3);
    expect(crateCode(1, 3)).toBe(13);
    expect([lineOf(13), tierOf(13), lineOf(4), tierOf(4)]).toEqual([1, 3, 0, 4]);
  });
});

describe("two cargo lines", () => {
  it("tea only merges with tea, and fish only with fish", () => {
    const s = initialState(TEA_DAY);
    s.slots.fill(0);
    s.slots[5] = 11;
    s.slots[6] = 11;
    s.slots[9] = 1;
    s.slots[10] = 11;
    expect(canMerge(s, 5, 6)).toBe(true);
    expect(canMerge(s, 9, 10)).toBe(false); // fish onto tea
    expect(merge(s, 5, 6)).toBe(true);
    expect(s.slots[6]).toBe(12); // tea tier 2, still tea
    expect(canMerge(s, 6, 10)).toBe(false); // tea tier 2 onto tea tier 1
  });

  it("the top tier cannot merge in either line", () => {
    const s = initialState(TEA_DAY);
    s.slots.fill(0);
    s.slots[5] = 15;
    s.slots[6] = 15;
    expect(canMerge(s, 5, 6)).toBe(false);
  });

  it("a ship takes only the line it ordered, and a tea crate earns its tier's coins", () => {
    const s = initialState(TEA_DAY);
    run(s, 2);
    expect(s.ship).not.toBeNull();
    s.slots.fill(0);
    s.slots[5] = 2; // fish tier 2: the ship wants TEA tier 2
    s.slots[6] = 12;
    s.slots[9] = 1;
    expect(canDeliver(s, 5)).toBe(false);
    expect(canDeliver(s, 6)).toBe(true);
    expect(deliver(s, 6)).toBe(true);
    expect(s.coins).toBe(tierUnits(2));
    expect(deliver(s, 9)).toBe(true); // the fish tier 1 line
    expect(s.shipsDone).toBe(1);
  });

  it("tea arrives steadily: exactly the configured share in every 8 arrivals", () => {
    const s = initialState({ ...TEA_DAY, fixedOrders: undefined, ships: 1 });
    s.shipTimer = 9999;
    const lines: number[] = [];
    for (let i = 0; i < 200 * 60 && lines.length < 80; i++) {
      stepDay(s, 1 / 60);
      for (const e of s.events) if (e.type === "arrive") lines.push(lineOf(e.tier));
      s.events.length = 0;
      s.slots.fill(0);
    }
    expect(lines.length).toBeGreaterThanOrEqual(80);
    for (let b = 0; b < 10; b++) expect(lines.slice(b * 8, b * 8 + 8).reduce((a, c) => a + c, 0)).toBe(2); // 25% of 8
  });

  it("days without tea never roll for it (single-cargo days replay exactly as before)", () => {
    const s = initialState(DAYS[0]!);
    run(s, 10);
    expect(s.teaBag).toEqual([]);
    expect(s.slots.every((c) => c < 10)).toBe(true);
  });

  it("an order never asks for more tea than can be expected in half a tide", () => {
    for (const day of DAYS.filter((d) => d.second)) {
      const cap = Math.floor(((day.tideSeconds / day.arrivalInterval) * day.second!.chance * (1 + day.tier2Chance)) * 0.5);
      for (const o of generateOrders(day)) {
        const teaUnits = o.lines.filter((l) => l.line === 1).reduce((n, l) => n + tierUnits(l.tier) * l.count, 0);
        expect(teaUnits, day.id).toBeLessThanOrEqual(cap);
        for (const l of o.lines) if (l.line === 1) expect(l.tier, day.id).toBeLessThanOrEqual(day.second!.maxOrderTier);
      }
    }
  });
});

describe("fog", () => {
  it("hides a newly arrived crate: it cannot be merged, moved or delivered until the fog clears", () => {
    const s = initialState(FOG_DAY);
    s.slots.fill(0);
    s.shipTimer = 9999;
    run(s, FOG_DAY.arrivalInterval + 0.05);
    const slot = s.slots.findIndex((c) => c > 0);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(s.fog[slot]).toBeGreaterThan(0);
    const free = s.slots.findIndex((c, i) => c === 0 && !s.blocked[i]);
    expect(move(s, slot, free)).toBe(false);
    s.slots[free] = s.slots[slot]!; // a second, visible copy next to it
    expect(canMerge(s, free, slot)).toBe(false);
    run(s, FOG_DAY.fog!);
    expect(s.fog[slot]).toBe(0);
    expect(move(s, slot, s.slots.findIndex((c, i) => c === 0 && !s.blocked[i]))).toBe(true);
  });

  it("does not hide the crates the day starts with", () => {
    const s = initialState({ ...FOG_DAY, startCrates: [1, 1] });
    expect(s.fog.every((f) => f === 0)).toBe(true);
  });
});

describe("harbours and day themes", () => {
  it("has two harbours, with tea starting on day 6 and fog on days 7, 9 and 10", () => {
    expect(new Set(DAYS.map((d) => d.harbour ?? 0)).size).toBeGreaterThanOrEqual(2);
    expect(DAYS.slice(0, 5).every((d) => (d.harbour ?? 0) === 0 && !d.second && !d.fog)).toBe(true);
    expect(DAYS[5]!.second).toBeDefined();
    expect(DAYS.findIndex((d) => d.second)).toBe(5);
    expect(DAYS.filter((d) => d.fog).map((d) => d.id)).toEqual(["d07", "d09", "d10"]);
    expect(DAYS[6]!.name).toBe("Fog bank");
  });
});
