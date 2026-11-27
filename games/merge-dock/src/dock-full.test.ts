import { describe, expect, it } from "vitest";
import { canDeliver, canMerge, tierOf, SLOT_COUNT } from "./sim/dock";
import { carelessPolicy, noMergePolicy, sensiblePolicy, simulateDay, type Action, type Policy } from "./sim/bots";
import { DAYS } from "./days";

/**
 * Design doc 6.4: "No discard and no split: unwanted high crates clog the dock." This measures it. The over-merger
 * delivers what the ship wants, otherwise merges the highest pair it can find, so it builds crates nobody asked for.
 */
const overMerge: Policy = (s) => {
  for (let i = 0; i < SLOT_COUNT; i++) if (canDeliver(s, i)) return { kind: "deliver", slot: i };
  let best: Action | null = null;
  let bestTier = -1;
  for (let a = 0; a < SLOT_COUNT; a++) {
    for (let b = a + 1; b < SLOT_COUNT; b++) {
      if (canMerge(s, a, b) && tierOf(s.slots[a]!) > bestTier) {
        bestTier = tierOf(s.slots[a]!);
        best = { kind: "merge", from: a, to: b };
      }
    }
  }
  return best;
};

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
function rate(policy: Policy, reaction: number) {
  return DAYS.map((day) => {
    const runs = SEEDS.map((seed) => simulateDay(day, policy, reaction, seed));
    return {
      id: day.id,
      lost: runs.filter((r) => !r.won).length,
      full: runs.filter((r) => r.reason === "dock-full").length,
      maxFill: Math.max(...runs.map((r) => r.maxFill)),
    };
  });
}

describe("dock-full risk (bot players, 8 seeds per day)", () => {
  it("prints loss counts by policy", () => {
    const out: string[] = [];
    for (const [name, policy] of [["sensible", sensiblePolicy], ["over-merge", overMerge], ["careless", carelessPolicy], ["no-merge", noMergePolicy]] as const) {
      const rows = rate(policy, 1.4);
      out.push(`${name}: ` + rows.map((r) => `${r.id.slice(1)}:${r.lost}L/${r.full}F/fill${r.maxFill}`).join(" "));
    }
    for (const reaction of [2.5, 3.5]) {
      const rows = rate(sensiblePolicy, reaction);
      out.push(`sensible at ${reaction} s per drag: ` + rows.map((r) => `${r.id.slice(1)}:${r.lost}L/${r.full}F/fill${r.maxFill}`).join(" "));
    }
    console.log(out.join("\n"));
    expect(rate(sensiblePolicy, 1.4).every((r) => r.full === 0)).toBe(true);
  });
});
