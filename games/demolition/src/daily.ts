import { Rng } from "@bg/core";
import { pyramid, tower, top, wall } from "./levels";
import type { BlockSpec, LevelSpec, Material } from "./sim/world";

/**
 * Daily job: a generated tower, the same for everyone on a date.
 *
 * The generator is deterministic for a seed. Proving a board can be cleared
 * takes a solver search (seconds), so it is done offline: `DAILY_SEEDS` holds
 * only seeds that daily.test.ts has proved solvable within the board's charges.
 * The game never searches at run time.
 */

type Pattern = "tower" | "twins" | "wall" | "pyramid" | "mixed";
const PATTERNS: readonly Pattern[] = ["tower", "twins", "wall", "pyramid", "mixed"];

/** Build the board for a seed. Any seed gives a valid board; only the pool's seeds are proved clearable. */
export function generateDaily(seed: number): LevelSpec {
  const r = new Rng(seed);
  const pattern = r.pick(PATTERNS);
  const m: Material = r.pick(["wood", "wood", "brick"] as const);
  let blocks: BlockSpec[];
  let charges: number;
  let goal: number;
  switch (pattern) {
    case "tower":
      blocks = tower(10, r.int(5, 9), m);
      charges = 2;
      goal = 0.4 + 0.1 * r.int(0, 1);
      break;
    case "twins":
      blocks = [...tower(9.2, r.int(4, 6), m), ...tower(10.8, r.int(4, 6), m)];
      charges = 3;
      goal = 0.4;
      break;
    case "wall":
      blocks = wall(9.2, r.int(2, 3), r.int(3, 5), m);
      charges = 3;
      goal = 0.3 + 0.05 * r.int(0, 1);
      break;
    case "pyramid":
      blocks = pyramid(10.5, r.int(4, 5), m);
      charges = 3;
      goal = 0.2;
      break;
    case "mixed": {
      const base = r.int(2, 3);
      blocks = [...tower(10, base, "brick"), ...tower(10, r.int(3, 5), "wood", 0.8, 0.8, top(base))];
      charges = 2;
      goal = 0.4;
      break;
    }
  }
  const right = Math.max(...blocks.map((b) => b.x + b.w / 2));
  const left = Math.min(...blocks.map((b) => b.x - b.w / 2));
  const x0 = Math.round((right + 0.6) * 10) / 10;
  return {
    id: `daily-${seed}`,
    name: "Daily job",
    blocks,
    target: { x0, x1: x0 + 5.5 },
    cottage: { x: Math.round((left - 2.6) * 10) / 10, w: 1.6, h: 1.2 },
    charges,
    goal,
  };
}

/** Seeds proved solvable by daily.test.ts, in the order the calendar walks them. */
export const DAILY_SEEDS: readonly number[] = [
  4, 6, 7, 8, 9, 11, 12, 13, 14, 15, 18, 19, 21, 23, 24, 27, 29, 30, 32, 35, 36, 37, 39, 41, 43, 44, 45, 46, 48, 49, 50, 51, 52, 53, 54, 56, 58, 59, 60, 63,
];

/** Whole days since 1970-01-01 for a YYYY-MM-DD key (calendar days, so DST cannot skip or repeat one). */
export function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** The pool seed for a date: walks the pool in order, so it never repeats within a cycle. */
export function dailySeedFor(day: string): number {
  const n = DAILY_SEEDS.length;
  return DAILY_SEEDS[((dayNumber(day) % n) + n) % n]!;
}

/** Today's board for a date key. */
export function dailyLevel(day: string): LevelSpec {
  return generateDaily(dailySeedFor(day));
}
