import { hashSeed } from "@bg/core";
import { generatePuzzle, stars, weekdayOfDayNumber, type Puzzle } from "./sim/chain";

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
  /** Best (fewest) sparks per solved day, newest 30 days only. */
  done: Record<string, number>;
  streak: number;
  last: string;
}

export const emptyDaily = (): DailySave => ({ done: {}, streak: 0, last: "" });

const KEEP_DAYS = 30;

/** Records a solve. The streak counts consecutive calendar days; re-solving a day only improves its best. */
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
  s.streak = s.last !== "" && dayNumber(key) - dayNumber(s.last) === 1 ? s.streak + 1 : 1;
  if (key > s.last) s.last = key;
  const keys = Object.keys(s.done).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete s.done[k];
  return true;
}

/** Streak to show today: alive if the last solve was today or yesterday, otherwise 0. */
export function liveStreak(s: DailySave, today: string): number {
  if (s.last === "") return 0;
  return dayNumber(today) - dayNumber(s.last) <= 1 ? s.streak : 0;
}

/** The text a player pastes into a chat. No spoilers: it shows taps against par, not where the bombs were. */
export function shareText(key: string, sparks: number, par: number, streak: number): string {
  const n = stars(sparks, par);
  const boom = "💥".repeat(Math.min(sparks, 8));
  return `Blast Chain #${puzzleNumber(key)}\n${"⭐".repeat(n)}${"☆".repeat(3 - n)} ${sparks} ${sparks === 1 ? "spark" : "sparks"} (par ${par})\n${boom}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}`;
}
