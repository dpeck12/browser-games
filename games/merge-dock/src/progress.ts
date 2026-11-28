import type { SafeStorage } from "@bg/core";
import { dayNumber } from "./date";
import type { LossReason } from "./sim/dock";
import { NO_UPGRADES, type Upgrades } from "./sim/types";

/** Saved progress, through `game.storage` (CrazyGames' Data module there). Small: well under 1 MB. */
export interface Progress {
  /** Index of the furthest day the player may play. */
  unlocked: number;
  /** Coins earned in total. Upgrades spend from it: balance = coins - spent. */
  coins: number;
  /** Coins spent on dock upgrades in total. */
  spent: number;
  /** Best coins in Rush mode, by base day id. */
  bestRush: Record<string, number>;
  /** Rush mode switched on (only takes effect on days already cleared). */
  rushOn: boolean;
  /** Daily harbour: coins won by date (YYYY-MM-DD), newest 30 days only. */
  dailyDone: Record<string, number>;
  /** Days in a row the daily harbour was cleared, as of `dailyLast`. */
  dailyStreak: number;
  /** Date of the last cleared daily harbour, or "". */
  dailyLast: string;
  /** Dock upgrade levels bought. */
  upgrades: Upgrades;
  /** Most ships filled in one harbour shift (#262); 0 before the first. */
  bestShift: number;
  /** Best coins in one go, by day id. */
  bestCoins: Record<string, number>;
  /** Times each day was started, by day id. */
  plays: Record<string, number>;
  /**
   * Days lost and why, by day id. Kept on the device only; used in testing to
   * find spike days (the plan's "log days lost and the reason").
   */
  losses: Record<string, Record<LossReason, number>>;
}

const KEY = "progress-v1";

export function loadProgress(storage: SafeStorage): Progress {
  const p = storage.get<Partial<Progress>>(KEY, {});
  return {
    unlocked: typeof p.unlocked === "number" ? p.unlocked : 0,
    coins: typeof p.coins === "number" ? p.coins : 0,
    // Added with Rush and the daily harbour: older saves have none.
    bestRush: p.bestRush ?? {},
    rushOn: p.rushOn === true,
    dailyDone: p.dailyDone ?? {},
    dailyStreak: typeof p.dailyStreak === "number" ? p.dailyStreak : 0,
    dailyLast: typeof p.dailyLast === "string" ? p.dailyLast : "",
    // Added with the dock upgrades: older saves have none.
    spent: typeof p.spent === "number" ? p.spent : 0,
    upgrades: validUpgrades(p.upgrades),
    // Added with the harbour shift: older saves have none.
    bestShift: typeof p.bestShift === "number" && Number.isFinite(p.bestShift) ? Math.max(0, Math.floor(p.bestShift)) : 0,
    bestCoins: p.bestCoins ?? {},
    plays: p.plays ?? {},
    losses: p.losses ?? {},
  };
}

function validUpgrades(u: unknown): Upgrades {
  const x = (u ?? {}) as Partial<Upgrades>;
  const level = (n: unknown, max: number): number => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
  return { slots: level(x.slots, 2), tide: level(x.tide, 3), crane: level(x.crane, 3), lucky: level(x.lucky, 3) };
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(KEY, p);
}

export function recordPlay(p: Progress, dayId: string): void {
  p.plays[dayId] = (p.plays[dayId] ?? 0) + 1;
}

export function recordLoss(p: Progress, dayId: string, reason: LossReason): void {
  const l = (p.losses[dayId] ??= { "dock-full": 0, "ship-missed": 0 });
  l[reason]++;
}

/** Records a cleared day: banks coins and unlocks the next day. Returns true on a new best. */
export function recordWin(p: Progress, dayId: string, dayIndex: number, dayCount: number, coins: number): boolean {
  p.unlocked = Math.max(p.unlocked, Math.min(dayIndex + 1, dayCount - 1));
  p.coins += coins;
  const best = coins > (p.bestCoins[dayId] ?? 0);
  if (best) p.bestCoins[dayId] = coins;
  return best;
}

/** Rush needs the base day cleared at least once. */
export function dayCleared(p: Progress, dayId: string): boolean {
  return p.bestCoins[dayId] !== undefined;
}

/** A Rush win: banks the coins and keeps the best, without touching the base day's unlock or best. */
export function recordRush(p: Progress, dayId: string, coins: number): boolean {
  p.coins += coins;
  const best = coins > (p.bestRush[dayId] ?? 0);
  if (best) p.bestRush[dayId] = coins;
  return best;
}

/** Streak bonus per day, capped at STREAK_CAP days. */
export const DAILY_STREAK_STEP = 20;
export const DAILY_STREAK_CAP = 7;
const DAILY_KEEP = 30;

export interface DailyWin {
  /** Streak bonus coins on top of the day's coins (0 on a replay of the same date). */
  bonus: number;
  streak: number;
  /** True if this date had not been cleared before. */
  first: boolean;
}

/** A daily harbour win: banks coins and, on the first clear of a date, the streak bonus. */
export function recordDailyWin(p: Progress, key: string, coins: number): DailyWin {
  const first = p.dailyDone[key] === undefined;
  p.dailyDone[key] = Math.max(p.dailyDone[key] ?? 0, coins);
  let bonus = 0;
  if (first) {
    p.dailyStreak = p.dailyLast !== "" && dayNumber(key) - dayNumber(p.dailyLast) === 1 ? p.dailyStreak + 1 : 1;
    if (key > p.dailyLast) p.dailyLast = key;
    bonus = DAILY_STREAK_STEP * Math.min(p.dailyStreak, DAILY_STREAK_CAP);
    const keys = Object.keys(p.dailyDone).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - DAILY_KEEP))) delete p.dailyDone[k];
  }
  p.coins += coins + bonus;
  return { bonus, streak: p.dailyStreak, first };
}

/** Streak to show today: alive if the last clear was today or yesterday. */
export function liveDailyStreak(p: Progress, today: string): number {
  if (p.dailyLast === "") return 0;
  return dayNumber(today) - dayNumber(p.dailyLast) <= 1 ? p.dailyStreak : 0;
}

/** The rewarded "double today's coins": adds the day's coins again. */
export function addBonusCoins(p: Progress, dayId: string, coins: number): void {
  p.coins += coins;
  p.bestCoins[dayId] = Math.max(p.bestCoins[dayId] ?? 0, coins * 2);
}

/** The harbour shift opens once day 2 is cleared (`unlocked` is the index of the furthest playable day). */
export const SHIFT_UNLOCK_DAYS = 2;
export function shiftUnlocked(p: Progress): boolean {
  return p.unlocked >= SHIFT_UNLOCK_DAYS;
}

/**
 * A harbour shift ended (it always ends by losing): banks the coins earned, unlike a lost day, and keeps the
 * best ship count. Returns true on a new best.
 */
export function recordShift(p: Progress, ships: number, coins: number): boolean {
  p.coins += coins;
  const best = ships > p.bestShift;
  if (best) p.bestShift = ships;
  return best;
}
