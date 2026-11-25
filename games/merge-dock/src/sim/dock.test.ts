import { describe, expect, it } from "vitest";
import { canDeliver, deliver, generateOrders, initialState, merge, move, SLOT_COUNT, stepDay, TUNING, type DayState, emptySlots } from "./dock";
import type { DayConfig } from "./types";

const DAY: DayConfig = {
  id: "test",
  name: "Test",
  ships: 2,
  maxOrderTier: 3,
  orderUnits: [2, 4],
  maxLines: 2,
  arrivalInterval: 2,
  tier2Chance: 0,
  tideSeconds: 10,
  startCrates: [1, 1],
  fixedOrders: [{ lines: [{ tier: 2, count: 1 }] }, { lines: [{ tier: 1, count: 1 }] }],
};

function run(s: DayState, seconds: number): void {
  for (let t = 0; t < seconds * 60; t++) stepDay(s, 1 / 60);
}

function slotsWith(s: DayState, tier: number): number[] {
  return s.slots.flatMap((t, i) => (t === tier ? [i] : []));
}

describe("dock", () => {
  it("merges two matching crates into one a tier up", () => {
    const s = initialState(DAY);
    const [a, b] = slotsWith(s, 1);
    expect(merge(s, a!, b!)).toBe(true);
    expect(s.slots[b!]).toBe(2);
    expect(s.slots[a!]).toBe(0);
    expect(s.events.at(-1)).toEqual({ type: "merge", from: a, to: b, tier: 2 });
  });

  it("refuses merges of different tiers, onto itself, and above the top tier", () => {
    const s = initialState(DAY);
    s.slots.fill(0);
    s.slots[0] = 1;
    s.slots[1] = 2;
    s.slots[2] = TUNING.maxTier;
    s.slots[3] = TUNING.maxTier;
    expect(merge(s, 0, 1)).toBe(false);
    expect(merge(s, 0, 0)).toBe(false);
    expect(merge(s, 2, 3)).toBe(false);
  });

  it("moves a crate only onto an empty slot", () => {
    const s = initialState(DAY);
    const [a, b] = slotsWith(s, 1);
    expect(move(s, a!, b!)).toBe(false);
    const empty = emptySlots(s)[0]!; // not slots.indexOf(0): the base dock blocks two corner slots
    expect(move(s, a!, empty)).toBe(true);
    expect(s.slots[empty]).toBe(1);
  });

  it("berths a ship, takes only what it ordered, and sails when full", () => {
    const s = initialState(DAY);
    run(s, TUNING.firstShipDelay + 0.05);
    expect(s.ship?.needs[2]).toBe(1);
    const [a, b] = slotsWith(s, 1);
    expect(canDeliver(s, a!)).toBe(false); // ship wants a barrel, not a fish
    merge(s, a!, b!);
    expect(deliver(s, b!)).toBe(true);
    expect(s.ship).toBeNull();
    expect(s.shipsDone).toBe(1);
    expect(s.coins).toBeGreaterThan(2); // 2 units plus tide bonus
  });

  it("wins when the last ship sails full", () => {
    const s = initialState(DAY);
    run(s, TUNING.firstShipDelay + 0.05);
    const [a, b] = slotsWith(s, 1);
    merge(s, a!, b!);
    deliver(s, b!);
    run(s, TUNING.shipGap + 0.05);
    const fish = slotsWith(s, 1)[0]!;
    expect(deliver(s, fish)).toBe(true);
    expect(s.status).toBe("won");
  });

  it("loses when the tide takes a ship that is still waiting", () => {
    const s = initialState(DAY);
    run(s, TUNING.firstShipDelay + DAY.tideSeconds + 0.1);
    expect(s.status).toBe("lost");
    expect(s.lossReason).toBe("ship-missed");
  });

  it("loses when a crate arrives on a full dock", () => {
    const s = initialState({ ...DAY, tideSeconds: 999 });
    run(s, DAY.arrivalInterval * (SLOT_COUNT + 1));
    expect(s.status).toBe("lost");
    expect(s.lossReason).toBe("dock-full");
  });

  it("is deterministic: same day, same arrivals", () => {
    const a = initialState(DAY);
    const b = initialState(DAY);
    run(a, 15);
    run(b, 15);
    expect(a.slots).toEqual(b.slots);
    expect(generateOrders(DAY)).toEqual(generateOrders(DAY));
  });
});
