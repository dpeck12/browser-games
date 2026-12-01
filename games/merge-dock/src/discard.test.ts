import { afterEach, describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { carelessPolicy, sensiblePolicy, simulateDay, withDiscard, type Policy } from "./sim/bots";
import { canDeliver, canDiscard, canMerge, DISCARD, discard, initialState, merge, deliver, stepDay, tierOf, SLOT_COUNT, type DayState } from "./sim/dock";

/**
 * Overboard (#308). The rules are unit-tested with the feature switched on; the balance numbers compare the
 * sensible, over-merging and careless bots with and without the valve. The flag stays false in the shipped code
 * until these numbers say it is safe (design doc 6.4).
 */
const WAS = { ...DISCARD };
afterEach(() => Object.assign(DISCARD, WAS));
const on = () => {
  DISCARD.enabled = true;
};

/** Day 1 with the first ship berthed. */
function berthed(): DayState {
  const s = initialState(DAYS[0]!);
  for (let i = 0; i < 120 && !s.ship; i++) stepDay(s, 1 / 60);
  return s;
}

describe("discard rules", () => {
  it("is off by default: no charge, no discard, no recharge", () => {
    expect(DISCARD.enabled).toBe(false);
    const s = berthed();
    expect(s.discards).toBe(0);
    expect(discard(s, 5)).toBe(false);
    expect(s.slots[5]).toBe(1);
    merge(s, 5, 6);
    deliver(s, 6);
    expect(s.shipsDone).toBe(1);
    expect(s.discards).toBe(0);
  });

  it("drops a crate the ship does not want: slot empties, one charge spent, no coins", () => {
    on();
    const s = berthed();
    expect(s.discards).toBe(1);
    expect(canDeliver(s, 5)).toBe(false); // the first ship wants a tier 2, not a tier 1
    expect(discard(s, 5)).toBe(true);
    expect(s.slots[5]).toBe(0);
    expect(s.discards).toBe(0);
    expect(s.coins).toBe(0);
    expect(s.events.some((e) => e.type === "discard" && e.slot === 5)).toBe(true);
  });

  it("refuses a second discard until a ship sails full", () => {
    on();
    const s = berthed();
    expect(discard(s, 5)).toBe(true);
    expect(canDiscard(s, 6)).toBe(false);
    expect(discard(s, 6)).toBe(false);
    expect(s.slots[6]).toBe(1);
  });

  it("never throws away a crate the ship wants", () => {
    on();
    const s = berthed();
    expect(merge(s, 5, 6)).toBe(true);
    expect(canDeliver(s, 6)).toBe(true);
    expect(discard(s, 6)).toBe(false);
    expect(s.slots[6]).toBe(2);
  });

  it("refuses empty slots, fogged crates and a finished day", () => {
    on();
    const s = berthed();
    expect(discard(s, 0)).toBe(false);
    s.fog[5] = 1;
    expect(discard(s, 5)).toBe(false);
    s.fog[5] = 0;
    s.status = "lost";
    expect(discard(s, 5)).toBe(false);
  });

  it("a charge comes back when a ship sails full, never above the maximum", () => {
    on();
    const s = berthed();
    expect(discard(s, 5)).toBe(true);
    s.slots[5] = 1;
    s.slots[6] = 1;
    s.discards = 0;
    expect(merge(s, 5, 6)).toBe(true);
    expect(deliver(s, 6)).toBe(true);
    expect(s.shipsDone).toBe(1);
    expect(s.discards).toBe(1);
    // Already at the maximum: a second full ship does not stack a charge.
    s.discards = DISCARD.max;
    s.ship = { ...s.ship!, index: 1, order: { lines: [{ tier: 1, count: 1 }] }, needs: [0, 1, ...new Array<number>(19).fill(0)], tide: 30, tideMax: 30 };
    s.slots[5] = 1;
    expect(deliver(s, 5)).toBe(true);
    expect(s.discards).toBe(DISCARD.max);
  });

  it("is deterministic: the same day with the same moves gives the same state", () => {
    on();
    const run = () => {
      const s = berthed();
      discard(s, 5);
      for (let i = 0; i < 600; i++) stepDay(s, 1 / 60);
      return JSON.stringify({ slots: s.slots, discards: s.discards, status: s.status, time: s.time });
    };
    expect(run()).toBe(run());
  });
});

/** Merges the highest pair it can find, building crates nobody asked for (same bot as dock-full.test.ts). */
const overMerge: Policy = (s) => {
  for (let i = 0; i < SLOT_COUNT; i++) if (canDeliver(s, i)) return { kind: "deliver", slot: i };
  let best: ReturnType<Policy> = null;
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

interface Tally {
  runs: number;
  wins: number;
  full: number;
  missed: number;
  coinsPerSec: number;
}

function tally(policy: Policy, reaction: number): Tally {
  let runs = 0;
  let wins = 0;
  let full = 0;
  let missed = 0;
  let coins = 0;
  let secs = 0;
  for (const day of DAYS) {
    for (const seed of SEEDS) {
      const r = simulateDay(day, policy, reaction, seed);
      runs++;
      if (r.won) wins++;
      else if (r.reason === "dock-full") full++;
      else missed++;
      coins += r.coins;
      secs += r.time;
    }
  }
  return { runs, wins, full, missed, coinsPerSec: Math.round((coins / secs) * 100) / 100 };
}

function compare(name: string, policy: Policy, reaction: number): { off: Tally; on: Tally } {
  DISCARD.enabled = false;
  const off = tally(policy, reaction);
  DISCARD.enabled = true;
  const withValve = tally(withDiscard(policy), reaction);
  DISCARD.enabled = false;
  console.log(`${name} @${reaction}s  OFF wins ${off.wins}/${off.runs} full ${off.full} missed ${off.missed} c/s ${off.coinsPerSec}  |  ON wins ${withValve.wins}/${withValve.runs} full ${withValve.full} missed ${withValve.missed} c/s ${withValve.coinsPerSec}`);
  return { off, on: withValve };
}

describe("discard balance (bot players, 10 days x 8 seeds)", () => {
  it("does not change a player who is never crowded (sensible, 1.4 s per drag)", () => {
    const { off, on: withValve } = compare("sensible", sensiblePolicy, 1.4);
    expect(withValve.wins).toBe(off.wins);
    expect(withValve.coinsPerSec).toBe(off.coinsPerSec);
  });

  it("never lowers the win count, and adds no coins per second, at slower drags", () => {
    for (const reaction of [2.5, 3.5]) {
      const { off, on: withValve } = compare("sensible", sensiblePolicy, reaction);
      expect(withValve.wins).toBeGreaterThanOrEqual(off.wins);
      expect(withValve.full).toBeLessThanOrEqual(off.full);
      expect(withValve.coinsPerSec).toBeLessThanOrEqual(off.coinsPerSec * 1.05);
    }
  });

  it("never makes things worse for the over-merger (a player who clogs the dock), at any speed", () => {
    for (const reaction of [1.4, 2.5, 3.5]) {
      const { off, on: withValve } = compare("over-merge", overMerge, reaction);
      expect(withValve.wins).toBeGreaterThanOrEqual(off.wins);
      expect(withValve.full).toBeLessThanOrEqual(off.full);
    }
  });

  it("keeps a careless player losing (random drags do not become a win)", () => {
    const { off, on: withValve } = compare("careless", carelessPolicy, 3.0);
    expect(withValve.wins).toBe(off.wins);
  });

  it("cannot be farmed: a bot that discards at every chance earns no more per second than the plain bot", () => {
    const spam: Policy = (s, rng) => {
      for (let i = 0; i < SLOT_COUNT; i++) if (canDiscard(s, i)) return { kind: "discard", slot: i };
      return sensiblePolicy(s, rng);
    };
    DISCARD.enabled = false;
    const plain = tally(sensiblePolicy, 1.4);
    DISCARD.enabled = true;
    const farm = tally(spam, 1.4);
    DISCARD.enabled = false;
    console.log(`spam @1.4s wins ${farm.wins}/${farm.runs} c/s ${farm.coinsPerSec} (plain ${plain.wins}/${plain.runs} c/s ${plain.coinsPerSec})`);
    expect(farm.coinsPerSec).toBeLessThanOrEqual(plain.coinsPerSec);
  });
});
