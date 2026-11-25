import type { SafeStorage } from "@bg/core";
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
  /** Dock upgrade levels bought. */
  upgrades: Upgrades;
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
    // Added with the dock upgrades: older saves have none.
    spent: typeof p.spent === "number" ? p.spent : 0,
    upgrades: validUpgrades(p.upgrades),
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

/** The rewarded "double today's coins": adds the day's coins again. */
export function addBonusCoins(p: Progress, dayId: string, coins: number): void {
  p.coins += coins;
  p.bestCoins[dayId] = Math.max(p.bestCoins[dayId] ?? 0, coins * 2);
}
