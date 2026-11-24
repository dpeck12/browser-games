import { Rng, hashSeed } from "@bg/core";
import type { DayConfig, Order } from "./types";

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
} as const;

export const SLOT_COUNT = TUNING.cols * TUNING.rows;

export const TIER_NAMES = ["", "Fish", "Fish barrel", "Cold crate", "Pallet", "Container"] as const;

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
  | { type: "ship-arrive" }
  | { type: "ship-sail"; happy: boolean }
  | { type: "won" }
  | { type: "lost"; reason: LossReason };

export interface Ship {
  /** Index into the day's orders. */
  index: number;
  order: Order;
  /** Crates still wanted, by tier (index 0 unused). */
  needs: number[];
  tide: number;
  tideMax: number;
}

export interface DayState {
  day: DayConfig;
  orders: Order[];
  /** Crate tier in each slot, or 0 for empty. Row-major, `TUNING.cols` wide. */
  slots: number[];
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
  coins: number;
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
    orders.push(order);
  }
  return orders;
}

export function initialState(day: DayConfig, orders: Order[] = generateOrders(day)): DayState {
  const rng = new Rng(daySeed(day));
  const slots = new Array<number>(SLOT_COUNT).fill(0);
  // Starting crates go in the middle of the dock so the first merge is obvious.
  const startSlots = [5, 6, 1, 2, 9, 10, 4, 7];
  day.startCrates.forEach((tier, i) => (slots[startSlots[i % startSlots.length]!] = tier));
  return {
    day,
    orders,
    slots,
    time: 0,
    status: "playing",
    lossReason: null,
    ship: null,
    shipsDone: 0,
    shipTimer: TUNING.firstShipDelay,
    arrivalTimer: day.arrivalInterval,
    coins: 0,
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

  s.arrivalTimer -= dt;
  if (s.arrivalTimer <= 0) {
    s.arrivalTimer += s.day.arrivalInterval;
    const tier = s.rng.chance(s.day.tier2Chance) ? 2 : 1;
    const empty = emptySlots(s);
    if (empty.length === 0) {
      lose(s, "dock-full");
      return;
    }
    const slot = s.rng.pick(empty);
    s.slots[slot] = tier;
    s.events.push({ type: "arrive", slot, tier });
  }
}

export function emptySlots(s: DayState): number[] {
  const out: number[] = [];
  s.slots.forEach((t, i) => t === 0 && out.push(i));
  return out;
}

export function filledCount(s: DayState): number {
  return SLOT_COUNT - emptySlots(s).length;
}

export function canMerge(s: DayState, from: number, to: number): boolean {
  const t = s.slots[from] ?? 0;
  return s.status === "playing" && from !== to && t > 0 && t < TUNING.maxTier && s.slots[to] === t;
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
  if (s.status !== "playing" || from === to || !s.slots[from] || s.slots[to] !== 0) return false;
  s.slots[to] = s.slots[from]!;
  s.slots[from] = 0;
  s.events.push({ type: "move", from, to });
  return true;
}

export function canDeliver(s: DayState, slot: number): boolean {
  const t = s.slots[slot] ?? 0;
  return s.status === "playing" && !!s.ship && t > 0 && (s.ship.needs[t] ?? 0) > 0;
}

/** Drop a crate on the ship. Only crates on its order are taken. */
export function deliver(s: DayState, slot: number): boolean {
  if (!canDeliver(s, slot)) return false;
  const ship = s.ship!;
  const tier = s.slots[slot]!;
  ship.needs[tier]!--;
  s.slots[slot] = 0;
  s.coins += tierUnits(tier) * TUNING.coinsPerUnit;
  s.events.push({ type: "deliver", slot, tier });
  if (ship.needs.every((n) => n === 0)) {
    s.coins += Math.ceil(ship.tide) * TUNING.tideBonusPerSecond;
    s.ship = null;
    s.shipsDone++;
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
  const needs = new Array<number>(TUNING.maxTier + 1).fill(0);
  for (const l of order.lines) needs[l.tier]! += l.count;
  s.ship = { index: s.shipsDone, order, needs, tide: s.day.tideSeconds, tideMax: s.day.tideSeconds };
  s.events.push({ type: "ship-arrive" });
}

function lose(s: DayState, reason: LossReason): void {
  s.status = "lost";
  s.lossReason = reason;
  s.events.push({ type: "lost", reason });
}

/** Last index whose item passes `test`, or -1 (Array.findLastIndex is ES2023). */
export function lastIndexWhere<T>(items: readonly T[], test: (item: T, index: number) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (test(items[i]!, i)) return i;
  return -1;
}