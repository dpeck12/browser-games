import { hashSeed } from "@bg/core";
import { generatePuzzle, weekdayOfDayNumber, type Puzzle } from "./sim/chain";

/** Local calendar date as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Whole days since 1970-01-01 for a YYYY-MM-DD key (calendar days, so DST cannot skip or repeat one). */
export function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** The puzzle everyone gets on a given date. Puzzle number counts from the launch day. */
export const LAUNCH_DAY = "2026-12-01";

export function puzzleNumber(key: string): number {
  return Math.max(1, dayNumber(key) - dayNumber(LAUNCH_DAY) + 1);
}

export function dailyPuzzle(key: string): Puzzle {
  return generatePuzzle(hashSeed(`blast-chain:${key}`), weekdayOfDayNumber(dayNumber(key)));
}

export interface DailySave {
  /** Best (fewest) sparks per solved day, newest 30 days only. The streak lives in the shared Meta (meta.ts). */
  done: Record<string, number>;
}

export const emptyDaily = (): DailySave => ({ done: {} });

const KEEP_DAYS = 30;

/** Records a solve. Re-solving a day only improves its best. */
export function recordDaily(s: DailySave, key: string, taps: number): boolean {
  const prev = s.done[key];
  if (prev !== undefined) {
    if (taps < prev) {
      s.done[key] = taps;
      return true;
    }
    return false;
  }
  s.done[key] = taps;
  const keys = Object.keys(s.done).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete s.done[k];
  return true;
}
