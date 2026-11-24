import { simulate, type LevelSpec, type Result } from "./world";

export interface Solution {
  charges: Array<{ x: number; y: number }>;
  result: Result;
}

/** Candidate charge spots: a grid over the structure's bounding box. */
export function candidates(level: LevelSpec, step = 0.6): Array<{ x: number; y: number }> {
  const xs = level.blocks.flatMap((b) => [b.x - b.w / 2, b.x + b.w / 2]);
  const ys = level.blocks.flatMap((b) => [b.y - b.h / 2, b.y + b.h / 2]);
  const x0 = Math.min(...xs) - 0.4;
  const x1 = Math.max(...xs) + 0.4;
  const y0 = Math.min(...ys) - 0.2;
  const y1 = Math.max(...ys);
  const out: Array<{ x: number; y: number }> = [];
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) out.push({ x, y });
  return out;
}

function better(a: Result, b: Result | undefined): boolean {
  if (!b) return true;
  if (a.stars !== b.stars) return a.stars > b.stars;
  return a.onTarget > b.onTarget;
}

/**
 * Search for a placement that clears the level: every single charge spot,
 * then pairs of the most promising singles. Proves levels are solvable and
 * gives a reference answer for difficulty tuning.
 */
export function solve(level: LevelSpec): Solution | null {
  const singles = candidates(level).map((c) => ({ charges: [c], result: simulate(level, [c]) }));
  let best: Solution | undefined;
  for (const s of singles) if (better(s.result, best?.result)) best = s;
  if (best?.result.cleared) return best;
  if (level.charges < 2) return null;

  const top = [...singles].sort((a, b) => b.result.onTarget - a.result.onTarget).slice(0, 8);
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      const charges = [top[i]!.charges[0]!, top[j]!.charges[0]!];
      const s = { charges, result: simulate(level, charges) };
      if (better(s.result, best?.result)) best = s;
      if (s.result.cleared) return s;
    }
  }
  return best?.result.cleared ? best : null;
}
