import { DAILY_POOL } from "./daily-pool";
import type { Progress } from "./progress";
import { parseLevel } from "./sim/parse";
import type { Level } from "./sim/types";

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

/** The same level for everyone on a given date; walks the pool in order so it never repeats within a cycle. */
export function dailyLevel(key: string): Level {
  const n = DAILY_POOL.length;
  const entry = DAILY_POOL[((dayNumber(key) % n) + n) % n]!;
  return parseLevel({ id: `daily-${key}`, name: "Daily Puzzle", par: entry.par, map: entry.map });
}

/** Keeps only the newest this many solved days, so saves stay tiny. */
const KEEP_DAYS = 30;

/**
 * Records a daily solve. The streak counts consecutive calendar days; solving a day
 * you already solved only improves the best moves. Returns true if this beat the day's best.
 */
export function recordDaily(p: Progress, key: string, moves: number): boolean {
  const prev = p.dailyDone[key];
  if (prev !== undefined) {
    if (moves < prev) {
      p.dailyDone[key] = moves;
      return true;
    }
    return false;
  }
  p.dailyDone[key] = moves;
  p.dailyStreak = p.dailyLast !== "" && dayNumber(key) - dayNumber(p.dailyLast) === 1 ? p.dailyStreak + 1 : 1;
  if (key > p.dailyLast) p.dailyLast = key;
  const keys = Object.keys(p.dailyDone).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete p.dailyDone[k];
  return true;
}

/** Streak to show today: still alive if the last solve was today or yesterday, otherwise 0. */
export function liveStreak(p: Progress, today: string): number {
  if (p.dailyLast === "") return 0;
  return dayNumber(today) - dayNumber(p.dailyLast) <= 1 ? p.dailyStreak : 0;
}
