import type { SafeStorage } from "@bg/core";

/**
 * Saved progress, kept small (well under the 1 MB portal limit). Attempts,
 * hints and time per level stay on the device; the plan uses them to re-order
 * levels after testing.
 */
export interface Progress {
  /** Index of the furthest level the player may play. */
  unlocked: number;
  /** Fewest moves each solved level took, by level id. */
  best: Record<string, number>;
  /** Times each level was started, by level id. */
  attempts: Record<string, number>;
  /** Hints used per level id. */
  hints: Record<string, number>;
  /** Seconds spent playing each level id (rounded). */
  seconds: Record<string, number>;
  /** On-screen hints the player has dismissed or used ("goal", "undo", "restart", "loose"); never shown again. */
  seenHints: string[];
  /** Level ids whose best was solved with a hint (stars capped at 2). Absent in older saves: those bests count as clean. */
  assisted: Record<string, boolean>;
  /** Daily puzzle: fewest moves by date (YYYY-MM-DD), newest 30 days only. */
  dailyDone: Record<string, number>;
}

const KEY = "progress-v1";

export function loadProgress(storage: SafeStorage): Progress {
  const p = storage.get<Partial<Progress>>(KEY, {});
  return {
    unlocked: typeof p.unlocked === "number" ? p.unlocked : 0,
    best: p.best ?? {},
    attempts: p.attempts ?? {},
    hints: p.hints ?? {},
    seconds: p.seconds ?? {},
    seenHints: Array.isArray(p.seenHints) ? p.seenHints.filter((h) => typeof h === "string") : [],
    assisted: p.assisted && typeof p.assisted === "object" ? p.assisted : {},
    // Added with the daily puzzle: older saves have none of these.
    dailyDone: p.dailyDone ?? {},
  };
}

export function hasSeenHint(p: Progress, id: string): boolean {
  return p.seenHints.includes(id);
}

/** Remembers that a hint was dismissed or its action used. Returns true if this is news (so the caller should save). */
export function markHintSeen(p: Progress, id: string): boolean {
  if (p.seenHints.includes(id)) return false;
  p.seenHints.push(id);
  return true;
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(KEY, p);
}

export function recordAttempt(p: Progress, levelId: string): void {
  p.attempts[levelId] = (p.attempts[levelId] ?? 0) + 1;
}

export function recordHint(p: Progress, levelId: string): void {
  p.hints[levelId] = (p.hints[levelId] ?? 0) + 1;
}

export function recordTime(p: Progress, levelId: string, seconds: number): void {
  p.seconds[levelId] = Math.round((p.seconds[levelId] ?? 0) + seconds);
}

/**
 * Records a solve and unlocks the next level. Returns true if this beat the previous best.
 * `assisted` is true when a hint was used: that best then earns at most 2 stars until a
 * hint-free solve matches or beats it.
 */
export function recordSolve(p: Progress, levelId: string, moves: number, levelIndex: number, levelCount: number, assisted = false): boolean {
  p.unlocked = Math.max(p.unlocked, Math.min(levelIndex + 1, levelCount - 1));
  const prev = p.best[levelId];
  if (prev !== undefined && prev <= moves) {
    if (prev === moves && !assisted) delete p.assisted[levelId];
    return false;
  }
  p.best[levelId] = moves;
  if (assisted) p.assisted[levelId] = true;
  else delete p.assisted[levelId];
  return true;
}
