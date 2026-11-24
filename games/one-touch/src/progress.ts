import type { SafeStorage } from "@bg/core";

/**
 * Saved progress. Forward speed is fixed per level, so every finish takes the
 * same time; what varies is how many tries a level needed, so that's what we
 * record (stars for collectibles and no-crash runs come later).
 */
export interface Progress {
  /** Index of the furthest level the player may play. */
  unlocked: number;
  /** Attempts it took to clear each level the first time, by level id. */
  clearedOnAttempt: Record<string, number>;
  /** Attempts per level id, for spotting where players get stuck. */
  attempts: Record<string, number>;
  /**
   * Recent crash positions (x, rounded to 50 px) per level id. Kept on the
   * device only; used during development to build difficulty heatmaps.
   */
  crashes: Record<string, number[]>;
}

const KEY = "progress-v2";
const MAX_CRASHES_PER_LEVEL = 200;

export function loadProgress(storage: SafeStorage): Progress {
  const p = storage.get<Partial<Progress>>(KEY, {});
  return {
    unlocked: typeof p.unlocked === "number" ? p.unlocked : 0,
    clearedOnAttempt: p.clearedOnAttempt ?? {},
    attempts: p.attempts ?? {},
    crashes: p.crashes ?? {},
  };
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(KEY, p);
}

export function recordAttempt(p: Progress, levelId: string): void {
  p.attempts[levelId] = (p.attempts[levelId] ?? 0) + 1;
}

export function recordCrash(p: Progress, levelId: string, x: number): void {
  const list = (p.crashes[levelId] ??= []);
  list.push(Math.round(x / 50) * 50);
  if (list.length > MAX_CRASHES_PER_LEVEL) list.splice(0, list.length - MAX_CRASHES_PER_LEVEL);
}

/** Records a finish and unlocks the next level. Returns true on the first clear. */
export function recordFinish(p: Progress, levelId: string, levelIndex: number, levelCount: number): boolean {
  p.unlocked = Math.max(p.unlocked, Math.min(levelIndex + 1, levelCount - 1));
  if (p.clearedOnAttempt[levelId] !== undefined) return false;
  p.clearedOnAttempt[levelId] = Math.max(1, p.attempts[levelId] ?? 1);
  return true;
}
