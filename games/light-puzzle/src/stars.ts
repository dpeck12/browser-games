import type { Progress } from "./progress";
import type { Level } from "./sim/types";

/** Levels per world. World 1 is always open; later worlds need enough stars. */
export const WORLD_SIZE = 10;
/** Stars needed to open world 2, 3, 4 (index 0 = world 1, always 0). Max is 3 per level. */
export const WORLD_GATES = [0, 10, 25, 45] as const;

/**
 * 3 stars for the fewest possible moves, 2 for at most par + half of par (at least
 * one extra move), 1 for any solve, 0 if not solved.
 */
export function starsFor(moves: number | undefined, par: number): 0 | 1 | 2 | 3 {
  if (moves === undefined) return 0;
  if (moves <= par) return 3;
  if (moves <= par + Math.max(1, Math.ceil(par / 2))) return 2;
  return 1;
}

export function worldOf(levelIndex: number): number {
  return Math.floor(levelIndex / WORLD_SIZE);
}

export function totalStars(p: Progress, levels: readonly Level[]): number {
  return levels.reduce((sum, lv) => sum + starsFor(p.best[lv.id], lv.par), 0);
}

export function maxStars(levels: readonly Level[]): number {
  return levels.length * 3;
}

/** Stars needed to play a level (0 for world 1). */
export function gateFor(levelIndex: number): number {
  return WORLD_GATES[Math.min(worldOf(levelIndex), WORLD_GATES.length - 1)]!;
}

export function worldOpen(p: Progress, levels: readonly Level[], levelIndex: number): boolean {
  return totalStars(p, levels) >= gateFor(levelIndex);
}

/** The next gate the player has not reached yet: { world (1-based), stars needed }, or null if all are open. */
export function nextGate(p: Progress, levels: readonly Level[]): { world: number; stars: number } | null {
  const have = totalStars(p, levels);
  for (let w = 1; w < WORLD_GATES.length; w++) {
    if (w * WORLD_SIZE < levels.length && WORLD_GATES[w]! > have) return { world: w + 1, stars: WORLD_GATES[w]! };
  }
  return null;
}
