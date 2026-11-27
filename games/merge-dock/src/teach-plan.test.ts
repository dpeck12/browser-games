import { describe, expect, it } from "vitest";
import { initialState, stepDay } from "./sim/dock";
import { DAYS } from "./days";
import { deliverableSlot, shouldTeachDelivery } from "./teach-plan";

describe("delivery lesson (Playgama 3.1.3)", () => {
  it("is taught on day 1 to a new player, once", () => {
    expect(shouldTeachDelivery(0, 0, false)).toBe(true);
    expect(shouldTeachDelivery(0, 0, true)).toBe(false);
  });

  it("is skipped for a returning player and on later days", () => {
    expect(shouldTeachDelivery(0, 1, false)).toBe(false);
    expect(shouldTeachDelivery(1, 0, false)).toBe(false);
  });

  it("points the hand at a crate the ship wants, and at nothing when none matches", () => {
    const s = initialState(DAYS[0]!);
    for (let i = 0; i < 600 && !s.ship; i++) stepDay(s, 0.1);
    expect(s.ship).not.toBeNull();
    s.slots.fill(0);
    s.fog.fill(0);
    expect(deliverableSlot(s)).toBe(-1);
    const want = Number(Object.keys(s.ship!.needs).find((t) => (s.ship!.needs[Number(t)] ?? 0) > 0));
    s.slots[3] = want;
    expect(deliverableSlot(s)).toBe(3);
    s.fog[3] = 5;
    expect(deliverableSlot(s)).toBe(-1);
  });
});
