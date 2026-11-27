import { hashSeed } from "@bg/core";
import { DAYS } from "./days";
import { sensiblePolicy, simulateDay } from "./sim/bots";
import type { DayConfig } from "./sim/types";

/** Coins paid for everything delivered in Rush mode. */
export const RUSH_COIN_MULT = 2;
/** Coins paid in the daily harbour (plus the streak bonus). */
export const DAILY_COIN_MULT = 1.5;

/**
 * Rush: a cleared day replayed with a shorter tide and faster crates for double coins, the
 * pressure an expert player is missing (the sensible bot never fills more than 4 slots on the
 * normal days). Orders are regenerated from the new id, so a Rush day is its own puzzle.
 */
export function rushOf(day: DayConfig): DayConfig | null {
  if (!day.rush) return null;
  return {
    ...day,
    id: `${day.id}-rush`,
    name: `${day.name} (Rush)`,
    tideSeconds: day.tideSeconds * day.rush.tide,
    arrivalInterval: day.arrivalInterval * day.rush.interval,
    coinMult: RUSH_COIN_MULT * (day.coinMult ?? 1),
    rush: undefined,
    fixedOrders: undefined,
  };
}

/** Days the daily harbour is built from: the later, busier ones. */
export const DAILY_TEMPLATES = DAYS.slice(4);

/** A sensible, slowish player must clear the daily with at least this many seconds of tide to spare. */
const DAILY_MIN_TIDE = 4;
const MAX_TRIES = 24;

/**
 * The daily harbour for a date: one of the later days with orders and crate arrivals drawn from
 * the date, the same for everyone. Because a day is fixed once its seed is chosen, each candidate
 * is played by the sensible bot first and only kept if it can be cleared with room to spare; a
 * date that gives an unlucky seed moves on to the next.
 */
export function dailyConfig(key: string): DayConfig {
  const template = DAILY_TEMPLATES[hashSeed(`merge-dock-daily-${key}`) % DAILY_TEMPLATES.length]!;
  let config: DayConfig = template;
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    config = {
      ...template,
      id: attempt === 0 ? `daily-${key}` : `daily-${key}-${attempt}`,
      name: "Daily harbour",
      coinMult: DAILY_COIN_MULT * (template.coinMult ?? 1),
      rush: undefined,
      fixedOrders: undefined,
    };
    const r = simulateDay(config, sensiblePolicy, 1.4);
    if (r.won && r.minTideLeft >= DAILY_MIN_TIDE) return config;
  }
  return config;
}
