import { sparkWaves, solve, type Bomb } from "./sim/chain";

/**
 * The square the first-minute demo taps: the best square of the solver's proved answer, meaning the one whose
 * spark sets off the most bombs. Pure (no renderer), so it can be tested. Null when the puzzle has no bombs.
 */
export function teachCell(bombs: readonly Bomb[]): { x: number; y: number } | null {
  if (bombs.length === 0) return null;
  const all = new Set(bombs.map((_, i) => i));
  let best: { x: number; y: number } | null = null;
  let bestCount = 0;
  for (const [x, y] of solve(bombs).cells) {
    const count = sparkWaves(bombs, all, x, y).reduce((n, w) => n + w.length, 0);
    if (count > bestCount) {
      best = { x, y };
      bestCount = count;
    }
  }
  return best;
}
