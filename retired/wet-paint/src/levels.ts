import { parseLevel, type Board } from "./sim/grid";
import { solve } from "./sim/solver";

export interface Level {
  id: string;
  rows: string[];
}

/**
 * Campaign boards, picked from the generator and checked by the solver in
 * levels.test.ts. They get bigger as you go. Hand-typed boards were easy to
 * get wrong (two starts, or no route), so the solver chooses them.
 */
export const CAMPAIGN: Level[] = [
  { id: "1", rows: ["....", "...#", "...S", "##.."] },
  { id: "2", rows: ["....", "#..S", "....", "...."] },
  { id: "3", rows: ["...#", "...#", "#...", "S...", "##.#", "...#"] },
  { id: "4", rows: ["..#..", ".....", ".#S..", ".##.."] },
  { id: "5", rows: [".....", ".S...", ".....", "....."] },
  { id: "6", rows: ["......", "......", "..S...", "..#..."] },
  { id: "7", rows: [".....", ".....", ".....", "...S.", ".##.."] },
  { id: "8", rows: ["......", "......", "...##.", "S.....", "..#...", "....#."] },
];

/** Small deterministic PRNG so a seed always gives the same level. */
function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Endless-level bounds: keep worst-case generation well under 100 ms on a phone (see levels.test.ts). */
export const MIN_FLOOR = 12;
export const MIN_WALLS = 3;
const MAX_ATTEMPTS = 40;
const SOLVE_BUDGET = 3_000;

/**
 * Endless levels: random boards, kept only if the solver finds a full route.
 * Deterministic for a given seed. Returns the first solvable board found.
 */
export function generateLevel(seed: number): Level {
  const random = rng(seed);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const w = 4 + Math.floor(random() * 3);
    const h = 4 + Math.floor(random() * 3);
    const wallChance = 0.1 + random() * 0.15;
    const rows: string[] = [];
    for (let r = 0; r < h; r++) {
      let row = "";
      for (let c = 0; c < w; c++) row += random() < wallChance ? "#" : ".";
      rows.push(row);
    }
    // Place the start on a random floor tile.
    const floorTiles: [number, number][] = [];
    rows.forEach((row, r) => [...row].forEach((ch, c) => ch === "." && floorTiles.push([r, c])));
    const walls = w * h - floorTiles.length;
    if (floorTiles.length < MIN_FLOOR || walls < MIN_WALLS) continue;
    const [sr, sc] = floorTiles[Math.floor(random() * floorTiles.length)]!;
    rows[sr] = rows[sr]!.slice(0, sc) + "S" + rows[sr]!.slice(sc + 1);
    const board: Board = parseLevel(rows);
    if (solve(board, SOLVE_BUDGET)) return { id: `g${seed}`, rows };
  }
  // Fallback: campaign level 8 (solvable, has walls). Practically never reached.
  return { id: `g${seed}`, rows: [...CAMPAIGN[7]!.rows] };
}
