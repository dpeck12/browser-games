import { Rng, FixedStep } from "@bg/core";
import { canDeliver, canDiscard, canMerge, crateCode, deliver, discard, emptySlots, filledCount, initialState, merge, stepDay, tierOf, usableCount, SLOT_COUNT, TUNING, type DayState, type LossReason } from "./dock";
import { NO_UPGRADES, type DayConfig, type Upgrades } from "./types";

/**
 * Bot players for tuning days in tests. A bot makes one drag every
 * `reaction` seconds, like a person who needs time to spot and drag a crate.
 */
export type Action = { kind: "merge"; from: number; to: number } | { kind: "deliver"; slot: number } | { kind: "discard"; slot: number };

/** Applies a bot action to the day. */
function apply(s: DayState, a: Action): void {
  if (a.kind === "merge") merge(s, a.from, a.to);
  else if (a.kind === "deliver") deliver(s, a.slot);
  else discard(s, a.slot);
}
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
      if (canDeliver(s, i) && (best < 0 || tierOf(t) > tierOf(s.slots[best]!))) best = i;
    });
    if (best >= 0) return { kind: "deliver", slot: best };
  }
  // Crowded: 4 or fewer free slots (of the ones that can hold crates).
  const crowded = filledCount(s) >= usableCount(s) - 4;
  // Per cargo line: build toward the biggest crate the ship still wants of that line.
  // With no ship in, keep fish at tier 3 ready (as before) and leave tea alone.
  const wanted = (line: number): number => {
    if (!ship) return line === 0 ? 3 : 0;
    for (let t = TUNING.maxTier; t >= 1; t--) if ((ship.needs[crateCode(line, t)] ?? 0) > 0) return t;
    return 0;
  };
  for (const line of [0, 1]) {
    const limit = crowded ? TUNING.maxTier : wanted(line);
    for (let tier = 1; tier < limit; tier++) {
      const pair = findPair(s, crateCode(line, tier));
      if (pair) return { kind: "merge", from: pair[0], to: pair[1] };
    }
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

/**
 * Adds the overboard valve to a policy: when the dock has one free slot or none and the policy has nothing
 * to deliver, throw out the lowest crate that has no pair on the dock (else the lowest crate). A player
 * who uses it only to get out of a crowded dock, never to farm.
 */
export const withDiscard =
  (base: Policy): Policy =>
  (s, rng) => {
    const a = base(s, rng);
    if (a?.kind === "deliver" || emptySlots(s).length > 1 || s.discards <= 0) return a;
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (!canDiscard(s, i)) continue;
      const hasPair = s.slots.some((c, j) => j !== i && c === s.slots[i]);
      const score = (hasPair ? 100 : 0) + (s.slots[i]! % 10);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best >= 0 ? { kind: "discard", slot: best } : a;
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
          apply(s, action);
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

/**
 * Like `simulateDay`, but the way the game really runs: render frames of 1/`hz` seconds (each frame
 * stretched or squeezed by up to `jitter`, seeded), `FixedStep` turning them into 60 Hz steps, and the
 * player's action applied between steps, at a frame, the way `PlayScene` applies a drop. Used to check that
 * the refresh rate does not change what a player can do (#145, #29).
 */
export function simulateDayAtRate(day: DayConfig, policy: Policy, reaction: number, hz: number, jitter = 0, seed = 1, maxSeconds = 900, upgrades: Upgrades = NO_UPGRADES): DayResult & { actions: number } {
  const s = initialState(day, undefined, upgrades);
  const rng = new Rng(seed);
  const jit = new Rng(seed * 7919 + hz);
  const fixed = new FixedStep();
  let wait = reaction;
  let actions = 0;
  let maxFill = filledCount(s);
  let minTideLeft = Infinity;
  while (s.status === "playing" && s.time < maxSeconds) {
    const dt = (1 / hz) * (1 + jitter * (jit.next() * 2 - 1));
    fixed.advance(dt, (step) => stepDay(s, step));
    wait -= dt;
    if (wait <= 0 && s.status === "playing") {
      const action = policy(s, rng);
      if (action) {
        const tide = s.ship?.tide ?? Infinity;
        const done = s.shipsDone;
        apply(s, action);
        if (s.shipsDone > done) minTideLeft = Math.min(minTideLeft, tide);
        actions++;
        wait = reaction;
      }
    }
    maxFill = Math.max(maxFill, filledCount(s));
  }
  return { won: s.status === "won", reason: s.lossReason, time: s.time, coins: s.coins, shipsDone: s.shipsDone, maxFill, minTideLeft, actions };
}

function findPair(s: DayState, code: number): [number, number] | null {
  let first = -1;
  for (let i = 0; i < SLOT_COUNT; i++) {
    if (s.slots[i] !== code || s.fog[i]! > 0) continue;
    if (first < 0) first = i;
    else return [first, i];
  }
  return null;
}