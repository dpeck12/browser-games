import { Rng, FixedStep } from "@bg/core";
import { canDeliver, canMerge, deliver, filledCount, initialState, lastIndexWhere, merge, stepDay, usableCount, SLOT_COUNT, TUNING, type DayState, type LossReason } from "./dock";
import { NO_UPGRADES, type DayConfig, type Upgrades } from "./types";

/**
 * Bot players for tuning days in tests. A bot makes one drag every
 * `reaction` seconds, like a person who needs time to spot and drag a crate.
 */
export type Action = { kind: "merge"; from: number; to: number } | { kind: "deliver"; slot: number };
export type Policy = (s: DayState, rng: Rng) => Action | null;

/**
 * A sensible player: deliver anything the ship wants, otherwise build toward
 * the biggest crate it wants by merging the smallest pairs first, and keep
 * space free by merging spare crates when the dock gets crowded.
 */
export const sensiblePolicy: Policy = (s) => {
  const ship = s.ship;
  if (ship) {
    // Biggest wanted crate first: it's the hardest to rebuild.
    let best = -1;
    s.slots.forEach((t, i) => {
      if (t > 0 && (ship.needs[t] ?? 0) > 0 && (best < 0 || t > s.slots[best]!)) best = i;
    });
    if (best >= 0) return { kind: "deliver", slot: best };
  }
  const maxNeed = ship ? lastIndexWhere(ship.needs, (n) => n > 0) : 0;
  // Crowded: 4 or fewer free slots (of the ones that can hold crates).
  const crowded = filledCount(s) >= usableCount(s) - 4;
  const limit = crowded ? TUNING.maxTier : Math.max(maxNeed, ship ? 0 : 3);
  for (let tier = 1; tier < limit; tier++) {
    const pair = findPair(s, tier);
    if (pair) return { kind: "merge", from: pair[0], to: pair[1] };
  }
  return null;
};

/**
 * A careless player: drags slowly and without a plan, picking any legal
 * merge or delivery at random.
 */
export const carelessPolicy: Policy = (s, rng) => {
  const options: Action[] = [];
  for (let a = 0; a < SLOT_COUNT; a++) {
    if (canDeliver(s, a)) options.push({ kind: "deliver", slot: a });
    for (let b = a + 1; b < SLOT_COUNT; b++) if (canMerge(s, a, b)) options.push({ kind: "merge", from: a, to: b });
  }
  return options.length ? rng.pick(options) : null;
};

/** A player who never merges, only drags matching crates to the ship. */
export const noMergePolicy: Policy = (s) => {
  for (let i = 0; i < SLOT_COUNT; i++) if (canDeliver(s, i)) return { kind: "deliver", slot: i };
  return null;
};

export interface DayResult {
  won: boolean;
  reason: LossReason | null;
  time: number;
  coins: number;
  shipsDone: number;
  /** Most slots filled at once. */
  maxFill: number;
  /** Least tide left on any ship that sailed full (seconds). */
  minTideLeft: number;
}

export function simulateDay(day: DayConfig, policy: Policy, reaction: number, seed = 1, maxSeconds = 900, upgrades: Upgrades = NO_UPGRADES): DayResult {
  const s = initialState(day, undefined, upgrades);
  const rng = new Rng(seed);
  const fixed = new FixedStep();
  let cooldown = reaction;
  let maxFill = filledCount(s);
  let minTideLeft = Infinity;
  while (s.status === "playing" && s.time < maxSeconds) {
    fixed.advance(fixed.dt, (dt) => {
      stepDay(s, dt);
      cooldown -= dt;
      if (cooldown <= 0 && s.status === "playing") {
        const action = policy(s, rng);
        if (action) {
          const tide = s.ship?.tide ?? Infinity;
          const done = s.shipsDone;
          if (action.kind === "merge") merge(s, action.from, action.to);
          else deliver(s, action.slot);
          if (s.shipsDone > done) minTideLeft = Math.min(minTideLeft, tide);
          cooldown = reaction;
        }
      }
      maxFill = Math.max(maxFill, filledCount(s));
    });
  }
  return {
    won: s.status === "won",
    reason: s.lossReason,
    time: s.time,
    coins: s.coins,
    shipsDone: s.shipsDone,
    maxFill,
    minTideLeft,
  };
}

function findPair(s: DayState, tier: number): [number, number] | null {
  let first = -1;
  for (let i = 0; i < SLOT_COUNT; i++) {
    if (s.slots[i] !== tier) continue;
    if (first < 0) first = i;
    else return [first, i];
  }
  return null;
}