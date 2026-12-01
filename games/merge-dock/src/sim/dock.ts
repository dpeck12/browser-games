import { Rng, hashSeed } from "@bg/core";
import { NO_UPGRADES, type DayConfig, type Order, type Upgrades } from "./types";

/**
 * Merge Dock simulation: pure and deterministic, no PixiJS. The scene steps it
 * at 60 Hz with FixedStep and applies the player's drags between steps, so the
 * same day with the same moves at the same times always plays out the same.
 */
export const TUNING = {
  /** Fixed dock slots (the plan's open question: fixed slots read better on phones). */
  cols: 4,
  rows: 3,
  /** Tiers in the cargo line: fish, fish barrel, cold crate, pallet, container. */
  maxTier: 5,
  /** Seconds before the first ship berths. */
  firstShipDelay: 1.5,
  /** Seconds between one ship sailing and the next berthing. */
  shipGap: 2.5,
  /** Coins per tier-1 unit delivered. */
  coinsPerUnit: 1,
  /** Bonus coins per whole second of tide left when an order is filled. */
  tideBonusPerSecond: 1,
  /** Corner slots blocked on the base dock; the "slots" upgrade opens them in this order. */
  baseBlocked: [3, 0] as readonly number[],
  /** Extra tide per tide-upgrade level (fraction of the day's tide). */
  tidePerLevel: 0.1,
  /** Extra chance per lucky-upgrade level that an arriving crate is tier 2. */
  luckyPerLevel: 0.05,
  /** Seconds between crane merges at crane level 1, 2 and 3. */
  craneInterval: [16, 11, 7] as readonly number[],
} as const;

export const SLOT_COUNT = TUNING.cols * TUNING.rows;

/**
 * Overboard (#308): drop one crate into the sea to free a slot. The cost keeps it from replacing order math:
 * the crate's units are simply lost (nothing pays for a discard), there is one charge at the start of a day,
 * and a charge comes back only when a ship sails full, never more than `max` held. So a day gets at most one
 * bail-out per ship, and a bail-out never makes coins. OFF by default: the numbers in
 * `discard.test.ts` decide when it ships (design doc 6.4). Not frozen so tests can switch it on and restore it.
 */
export const DISCARD: { enabled: boolean; start: number; max: number; perShip: number } = { enabled: false, start: 1, max: 1, perShip: 1 };

export const TIER_NAMES = ["", "Fish", "Fish barrel", "Cold crate", "Pallet", "Container"] as const;

/**
 * A crate in a slot is a "code": its tier (1 to 5) plus 10 for each cargo line after the first,
 * so fish are 1 to 5 and tea is 11 to 15. 0 is an empty slot. Merging and delivery compare codes.
 */
export function crateCode(line: number, tier: number): number {
  return line * 10 + tier;
}
export function tierOf(code: number): number {
  return code % 10;
}
export function lineOf(code: number): number {
  return Math.floor(code / 10);
}
/** Length of a `needs` array: indexed by crate code. */
export const CODE_COUNT = 2 * 10 + 1;

/** Tier-1 crates it takes to make one crate of `tier`. */
export function tierUnits(tier: number): number {
  return 2 ** (tier - 1);
}

export type LossReason = "dock-full" | "ship-missed";
export type Status = "playing" | "won" | "lost";

export type DockEvent =
  | { type: "arrive"; slot: number; tier: number }
  | { type: "merge"; from: number; to: number; tier: number }
  | { type: "move"; from: number; to: number }
  | { type: "deliver"; slot: number; tier: number }
  | { type: "discard"; slot: number; tier: number }
  | { type: "ship-arrive" }
  | { type: "ship-sail"; happy: boolean }
  | { type: "won" }
  | { type: "lost"; reason: LossReason };

export interface Ship {
  /** Index into the day's orders. */
  index: number;
  order: Order;
  /** Crates still wanted, by crate code (see crateCode). */
  needs: number[];
  tide: number;
  tideMax: number;
}

export interface DayState {
  day: DayConfig;
  orders: Order[];
  /** Crate tier in each slot, or 0 for empty. Row-major, `TUNING.cols` wide. */
  slots: number[];
  /** Seconds a crate in each slot stays hidden by fog (0 = visible and usable). */
  fog: number[];
  time: number;
  status: Status;
  lossReason: LossReason | null;
  ship: Ship | null;
  /** Ships that have sailed full. */
  shipsDone: number;
  /** Seconds until the next ship berths (when no ship is in). */
  shipTimer: number;
  /** Seconds until the next crate arrives. */
  arrivalTimer: number;
  /** Upcoming cargo lines (true = tea), a shuffled bag so tea supply is steady, not left to luck. */
  teaBag: boolean[];
  coins: number;
  upgrades: Upgrades;
  /** Blocked slots (true = cannot hold a crate). */
  blocked: boolean[];
  /** Seconds until the crane next merges a pair (only with crane level 1+). */
  craneTimer: number;
  /** Overboard charges held (see `DISCARD`); always 0 while the feature is off. */
  discards: number;
  /** Events since the view last drained them. */
  events: DockEvent[];
  rng: Rng;
}

export function daySeed(day: DayConfig): number {
  return hashSeed(`merge-dock:${day.id}`);
}

/**
 * Orders for a day, from its seed. Each order spends a budget of tier-1 units
 * on at most `maxLines` lines, favouring bigger crates.
 */
export function generateOrders(day: DayConfig): Order[] {
  const rng = new Rng(daySeed(day) ^ 0x5eed);
  const orders: Order[] = [];
  for (let i = 0; i < day.ships; i++) {
    const fixed = day.fixedOrders?.[i];
    if (fixed) {
      orders.push({ lines: fixed.lines.map((l) => ({ ...l })) });
      continue;
    }
    let budget = rng.int(day.orderUnits[0], day.orderUnits[1]);
    const counts = new Array<number>(TUNING.maxTier + 1).fill(0);
    let lines = 0;
    while (budget > 0) {
      const fits = Math.min(day.maxOrderTier, Math.floor(Math.log2(budget)) + 1);
      const newLineAllowed = lines < day.maxLines;
      // Pick among tiers that fit, leaning to the biggest. If no new line is
      // allowed, top up an existing line instead.
      let tier = rng.chance(0.6) ? fits : rng.int(1, fits);
      if (!newLineAllowed && counts[tier] === 0) {
        tier = lastIndexWhere(counts, (c, t) => c > 0 && tierUnits(t) <= budget);
        if (tier <= 0) break;
      }
      if (counts[tier] === 0) lines++;
      counts[tier]!++;
      budget -= tierUnits(tier);
    }
    const order: Order = { lines: [] };
    for (let t = TUNING.maxTier; t >= 1; t--) if (counts[t]! > 0) order.lines.push({ tier: t, count: counts[t]! });
    // Second cargo line: some lines of the order ask for tea instead of fish (same crate counts,
    // so an order's size does not change). Only draws random numbers on days that have tea.
    if (day.second) {
      // Tea can only come from tea arrivals, so cap the tea in one order at half of what is expected
      // to arrive during one tide. Otherwise an order could ask for more tea than can reach the dock in time.
      const expectedTea = (day.tideSeconds / day.arrivalInterval) * day.second.chance * (1 + day.tier2Chance);
      let teaBudget = Math.floor(expectedTea * 0.5);
      let tea = 0;
      for (const l of order.lines) {
        const units = tierUnits(l.tier) * l.count;
        if (l.tier <= day.second.maxOrderTier && units <= teaBudget && rng.chance(day.second.chance * 2)) {
          l.line = 1;
          teaBudget -= units;
          tea++;
        }
      }
      // Keep at least one fish line on orders with several lines.
      if (tea === order.lines.length && order.lines.length > 1) order.lines[0]!.line = 0;
    }
    orders.push(order);
  }
  return orders;
}

/** Which slots are blocked with the given upgrades: the first `slots` levels each open one corner. */
export function blockedSlots(u: Upgrades): boolean[] {
  const blocked = new Array<boolean>(SLOT_COUNT).fill(false);
  TUNING.baseBlocked.slice(Math.min(u.slots, TUNING.baseBlocked.length)).forEach((i) => (blocked[i] = true));
  return blocked;
}

/** Seconds between crane merges, or Infinity with no crane. */
export function craneInterval(u: Upgrades): number {
  return u.crane <= 0 ? Infinity : TUNING.craneInterval[Math.min(u.crane, TUNING.craneInterval.length) - 1]!;
}

export function initialState(day: DayConfig, orders: Order[] = generateOrders(day), upgrades: Upgrades = NO_UPGRADES, discards: number = DISCARD.enabled ? DISCARD.start : 0): DayState {
  const rng = new Rng(daySeed(day));
  const slots = new Array<number>(SLOT_COUNT).fill(0);
  // Starting crates go in the middle of the dock so the first merge is obvious.
  const startSlots = [5, 6, 1, 2, 9, 10, 4, 7];
  day.startCrates.forEach((tier, i) => (slots[startSlots[i % startSlots.length]!] = tier));
  return {
    day,
    orders,
    slots,
    fog: new Array<number>(SLOT_COUNT).fill(0),
    time: 0,
    status: "playing",
    lossReason: null,
    ship: null,
    shipsDone: 0,
    shipTimer: TUNING.firstShipDelay,
    arrivalTimer: day.arrivalInterval,
    teaBag: [],
    coins: 0,
    upgrades,
    blocked: blockedSlots(upgrades),
    craneTimer: craneInterval(upgrades),
    discards,
    events: [],
    rng,
  };
}

/** Advance time: tide, ship arrivals, crate arrivals. */
export function stepDay(s: DayState, dt: number): void {
  if (s.status !== "playing") return;
  s.time += dt;

  if (s.ship) {
    s.ship.tide -= dt;
    if (s.ship.tide <= 0) {
      s.ship.tide = 0;
      s.events.push({ type: "ship-sail", happy: false });
      lose(s, "ship-missed");
      return;
    }
  } else if (s.shipsDone < s.orders.length) {
    s.shipTimer -= dt;
    if (s.shipTimer <= 0) berth(s);
  }

  // Crane: merges the lowest spare pair on its own, so it never decides what the player builds.
  s.craneTimer -= dt;
  if (s.craneTimer <= 0) {
    s.craneTimer += craneInterval(s.upgrades);
    craneMerge(s);
  }

  for (let i = 0; i < SLOT_COUNT; i++) if (s.fog[i]! > 0) s.fog[i] = Math.max(0, s.fog[i]! - dt);

  s.arrivalTimer -= dt;
  if (s.arrivalTimer <= 0) {
    s.arrivalTimer += s.day.arrivalInterval;
    const tier = s.rng.chance(s.day.tier2Chance + TUNING.luckyPerLevel * s.upgrades.lucky) ? 2 : 1;
    // Which cargo line: only rolled on days that have tea, so single-cargo days replay as before.
    const code = crateCode(s.day.second && nextIsTea(s) ? 1 : 0, tier);
    const empty = emptySlots(s);
    if (empty.length === 0) {
      lose(s, "dock-full");
      return;
    }
    const slot = s.rng.pick(empty);
    s.slots[slot] = code;
    s.fog[slot] = s.day.fog ?? 0;
    s.events.push({ type: "arrive", slot, tier: code });
  }
}

/** Slots that can hold a crate and are empty right now. */
/** Crates per bag of cargo lines: with the tea share this gives whole tea crates per bag. */
const TEA_BAG = 8;

/**
 * Whether the next arriving crate is tea. Draws from a shuffled bag of 8 with exactly
 * round(chance * 8) tea crates (at least 1), so a day cannot go many arrivals without tea
 * and cannot flood with it. A plain per-crate coin flip could leave a day without any tea
 * for 30 seconds, and with a fixed seed per day that would be the same every time.
 */
function nextIsTea(s: DayState): boolean {
  if (s.teaBag.length === 0) {
    const teas = Math.max(1, Math.round(s.day.second!.chance * TEA_BAG));
    const bag = Array.from({ length: TEA_BAG }, (_, i) => i < teas);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = s.rng.int(0, i);
      [bag[i], bag[j]] = [bag[j]!, bag[i]!];
    }
    s.teaBag = bag;
  }
  return s.teaBag.pop()!;
}

export function emptySlots(s: DayState): number[] {
  const out: number[] = [];
  s.slots.forEach((t, i) => t === 0 && !s.blocked[i] && out.push(i));
  return out;
}

/** Slots that can hold a crate at all (not blocked). */
export function usableCount(s: DayState): number {
  return s.blocked.filter((b) => !b).length;
}

export function filledCount(s: DayState): number {
  return usableCount(s) - emptySlots(s).length;
}

export function canMerge(s: DayState, from: number, to: number): boolean {
  const t = s.slots[from] ?? 0;
  return s.status === "playing" && from !== to && t > 0 && tierOf(t) < TUNING.maxTier && s.slots[to] === t && s.fog[from] === 0 && s.fog[to] === 0;
}

/** Drop `from` onto a matching crate at `to`: it becomes one crate a tier up. */
export function merge(s: DayState, from: number, to: number): boolean {
  if (!canMerge(s, from, to)) return false;
  const tier = s.slots[to]! + 1;
  s.slots[to] = tier;
  s.slots[from] = 0;
  s.events.push({ type: "merge", from, to, tier });
  return true;
}

/** Drop a crate on an empty slot. */
export function move(s: DayState, from: number, to: number): boolean {
  if (s.status !== "playing" || from === to || !s.slots[from] || s.slots[to] !== 0 || s.blocked[to] || s.fog[from]! > 0) return false;
  s.slots[to] = s.slots[from]!;
  s.slots[from] = 0;
  s.events.push({ type: "move", from, to });
  return true;
}

/**
 * A crate can go overboard when there is a charge, it is not hidden by fog, and the ship does not want it
 * (a wanted crate is delivered instead, so a drop near the edge of the ship zone never throws away cargo).
 */
export function canDiscard(s: DayState, slot: number): boolean {
  return s.status === "playing" && s.discards > 0 && (s.slots[slot] ?? 0) > 0 && s.fog[slot] === 0 && !canDeliver(s, slot);
}

/** Drop the crate in `slot` into the sea. Costs one charge and pays nothing. */
export function discard(s: DayState, slot: number): boolean {
  if (!canDiscard(s, slot)) return false;
  const tier = s.slots[slot]!;
  s.slots[slot] = 0;
  s.discards--;
  s.events.push({ type: "discard", slot, tier });
  return true;
}

export function canDeliver(s: DayState, slot: number): boolean {
  const t = s.slots[slot] ?? 0;
  return s.status === "playing" && !!s.ship && t > 0 && (s.ship.needs[t] ?? 0) > 0 && s.fog[slot] === 0;
}

/** Drop a crate on the ship. Only crates on its order are taken. */
export function deliver(s: DayState, slot: number): boolean {
  if (!canDeliver(s, slot)) return false;
  const ship = s.ship!;
  const tier = s.slots[slot]!;
  ship.needs[tier]!--;
  s.slots[slot] = 0;
  const mult = s.day.coinMult ?? 1;
  s.coins += Math.round(tierUnits(tierOf(tier)) * TUNING.coinsPerUnit * mult);
  s.events.push({ type: "deliver", slot, tier });
  if (ship.needs.every((n) => n === 0)) {
    s.coins += Math.round(Math.ceil(ship.tide) * TUNING.tideBonusPerSecond * mult);
    s.ship = null;
    s.shipsDone++;
    if (s.discards < DISCARD.max && DISCARD.enabled) s.discards = Math.min(DISCARD.max, s.discards + DISCARD.perShip);
    s.events.push({ type: "ship-sail", happy: true });
    if (s.shipsDone >= s.orders.length) {
      s.status = "won";
      s.events.push({ type: "won" });
    } else {
      s.shipTimer = TUNING.shipGap;
    }
  }
  return true;
}

function berth(s: DayState): void {
  const order = s.orders[s.shipsDone]!;
  const needs = new Array<number>(CODE_COUNT).fill(0);
  for (const l of order.lines) needs[crateCode(l.line ?? 0, l.tier)]! += l.count;
  const tide = (order.tide ?? s.day.tideSeconds) * (1 + TUNING.tidePerLevel * s.upgrades.tide);
  s.ship = { index: s.shipsDone, order, needs, tide, tideMax: tide };
  s.events.push({ type: "ship-arrive" });
}

function lose(s: DayState, reason: LossReason): void {
  s.status = "lost";
  s.lossReason = reason;
  s.events.push({ type: "lost", reason });
}

/** Merges the lowest-tier pair on the dock (below the top tier). Returns true if it merged. */
export function craneMerge(s: DayState): boolean {
  for (let tier = 1; tier < TUNING.maxTier; tier++) {
    for (const line of [0, 1]) {
      const code = crateCode(line, tier);
      let first = -1;
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (s.slots[i] !== code || s.fog[i]! > 0) continue;
        if (first < 0) first = i;
        else return merge(s, first, i);
      }
    }
  }
  return false;
}

/** Last index whose item passes `test`, or -1 (Array.findLastIndex is ES2023). */
export function lastIndexWhere<T>(items: readonly T[], test: (item: T, index: number) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (test(items[i]!, i)) return i;
  return -1;
}