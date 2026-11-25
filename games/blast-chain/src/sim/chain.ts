import { Rng } from "@bg/core";

/**
 * Blast Chain sim. No rendering, deterministic from a seed.
 *
 * The rule: tap any square to drop a spark. The spark sets off every bomb touching that square (diagonals count).
 * A bomb with number N, when it goes off, sets off every bomb within N squares of it, and those set off others in turn.
 * Clear the whole board with as few sparks as you can. The fewest possible is the board's "par", proved by `solve()`.
 *
 * Why a spark and not "tap a bomb": if you tap bombs, the bomb with the biggest chain is always part of an optimal
 * answer, so "tap the biggest" solves every board. Free placement makes chains overlap in awkward ways, which is a
 * real set-cover puzzle: the greedy choice is often wrong (see the greedy test).
 */
export const COLS = 7;
export const ROWS = 7;

export interface Bomb {
  x: number;
  y: number;
  /** Blast radius in squares (Chebyshev distance), 1 to 3. */
  r: number;
}

export interface Puzzle {
  bombs: Bomb[];
  par: number;
}

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** True if bomb `a` going off sets off bomb `b`. */
export function reaches(a: Bomb, b: Bomb): boolean {
  return dist(a.x, a.y, b.x, b.y) <= a.r;
}

/** Bombs a spark at (x, y) sets off directly: the ones on or next to that square. */
export function seeds(bombs: readonly Bomb[], alive: ReadonlySet<number>, x: number, y: number): number[] {
  const out: number[] = [];
  for (const i of alive) if (dist(bombs[i]!.x, bombs[i]!.y, x, y) <= 1) out.push(i);
  return out;
}

/** The chain from a spark: waves[0] = bombs touching the spark, waves[1] = the ones they set off, and so on. Empty if the spark touches nothing. */
export function sparkWaves(bombs: readonly Bomb[], alive: ReadonlySet<number>, x: number, y: number): number[][] {
  const first = seeds(bombs, alive, x, y);
  if (first.length === 0) return [];
  const waves: number[][] = [first];
  const done = new Set<number>(first);
  let frontier = first;
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const i of frontier) {
      for (const j of alive) {
        if (done.has(j) || !reaches(bombs[i]!, bombs[j]!)) continue;
        done.add(j);
        next.push(j);
      }
    }
    if (next.length > 0) waves.push(next);
    frontier = next;
  }
  return waves;
}

/** Bitmask of the bombs cleared by a spark at each square, indexed y * COLS + x. Bombs are limited to 30 so a mask fits an int. */
export function coverage(bombs: readonly Bomb[]): number[] {
  if (bombs.length > 30) throw new Error("coverage: at most 30 bombs");
  const all = new Set(bombs.map((_, i) => i));
  const out: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let mask = 0;
      for (const w of sparkWaves(bombs, all, x, y)) for (const i of w) mask |= 1 << i;
      out.push(mask);
    }
  }
  return out;
}

export interface Solution {
  par: number;
  /** One optimal set of squares, as [x, y]. */
  cells: Array<[number, number]>;
}

/**
 * The fewest sparks that clear the board, with one such answer. Exact: iterative deepening over squares that matter.
 * Squares with equal coverage are merged and squares covered by a better square are dropped, which leaves a few dozen at most.
 * Order does not matter: after a spark, the bombs left keep exactly the chains they had, because everything a bomb
 * could have chained through went off in the same blast.
 */
export function solve(bombs: readonly Bomb[]): Solution {
  const full = bombs.length >= 31 ? -1 : (1 << bombs.length) - 1;
  const cov = coverage(bombs);
  const byMask = new Map<number, number>();
  cov.forEach((mask, cell) => {
    if (mask !== 0 && !byMask.has(mask)) byMask.set(mask, cell);
  });
  const masks = [...byMask.keys()].filter((m) => ![...byMask.keys()].some((o) => o !== m && (o & m) === m));
  masks.sort((a, b) => popcount(b) - popcount(a));
  const pick: number[] = [];
  const search = (covered: number, depth: number, start: number): boolean => {
    if (covered === full) return true;
    if (depth === 0) return false;
    // Always cover the lowest uncovered bomb: some chosen mask must contain it.
    let low = 0;
    while (covered & (1 << low)) low++;
    for (const m of masks) {
      if (!(m & (1 << low))) continue;
      pick.push(m);
      if (search(covered | m, depth - 1, start)) return true;
      pick.pop();
    }
    return false;
  };
  for (let k = 1; k <= bombs.length; k++) {
    pick.length = 0;
    if (search(0, k, 0)) {
      const cells = pick.map((m) => {
        const c = byMask.get(m)!;
        return [c % COLS, Math.floor(c / COLS)] as [number, number];
      });
      return { par: k, cells };
    }
  }
  return { par: bombs.length, cells: [] };
}

function popcount(n: number): number {
  let c = 0;
  for (let v = n >>> 0; v; v &= v - 1) c++;
  return c;
}

export const par = (bombs: readonly Bomb[]): number => solve(bombs).par;

export interface BoardState {
  puzzle: Puzzle;
  alive: Set<number>;
  sparks: number;
}

export function newBoard(puzzle: Puzzle): BoardState {
  return { puzzle, alive: new Set(puzzle.bombs.map((_, i) => i)), sparks: 0 };
}

/** Drop a spark at (x, y). Returns the waves that went off; empty means it fizzled (and still counts). */
export function spark(s: BoardState, x: number, y: number): number[][] {
  const waves = sparkWaves(s.puzzle.bombs, s.alive, x, y);
  for (const w of waves) for (const j of w) s.alive.delete(j);
  s.sparks++;
  return waves;
}

export function cleared(s: BoardState): boolean {
  return s.alive.size === 0;
}

/** 3 stars at par, 2 at one over, 1 otherwise. */
export function stars(sparks: number, parSparks: number): 1 | 2 | 3 {
  return sparks <= parSparks ? 3 : sparks === parSparks + 1 ? 2 : 1;
}

/**
 * How many sparks "always spark the biggest blast" takes. Greedy is the obvious strategy; on a trap board it needs more
 * than par, so thinking beats reflex. Used by the generator, and by tests as the novice bot.
 */
export function greedySparks(bombs: readonly Bomb[]): number {
  const s = newBoard({ bombs: [...bombs], par: 0 });
  while (!cleared(s)) {
    let best: [number, number] = [0, 0];
    let bestN = -1;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const n = sparkWaves(bombs, s.alive, x, y).flat().length;
        if (n > bestN) {
          bestN = n;
          best = [x, y];
        }
      }
    }
    spark(s, best[0], best[1]);
  }
  return s.sparks;
}

/**
 * Difficulty by weekday: Monday is gentlest, Sunday the hardest. Index 0 = Monday. More bombs does not mean harder:
 * a crowded board chains into one blast, so the bands below come from measuring random boards (par is mostly 1 to 3).
 * `trap` days only accept boards where the greedy player loses a spark.
 */
export const WEEKDAY_TUNING: ReadonlyArray<{ bombs: number; parMin: number; parMax: number; trap: boolean }> = [
  { bombs: 10, parMin: 2, parMax: 2, trap: false },
  { bombs: 10, parMin: 2, parMax: 3, trap: false },
  { bombs: 11, parMin: 3, parMax: 3, trap: false },
  { bombs: 12, parMin: 3, parMax: 3, trap: false },
  { bombs: 12, parMin: 3, parMax: 4, trap: true },
  { bombs: 12, parMin: 4, parMax: 4, trap: true },
  { bombs: 11, parMin: 4, parMax: 5, trap: true },
];

/** Monday = 0 .. Sunday = 6 for a calendar day number (days since 1970-01-01, a Thursday). */
export function weekdayOfDayNumber(n: number): number {
  return (((n + 3) % 7) + 7) % 7;
}

function candidate(rng: Rng, count: number): Bomb[] {
  const bombs: Bomb[] = [];
  const taken = new Set<number>();
  while (bombs.length < count) {
    const x = rng.int(0, COLS - 1);
    const y = rng.int(0, ROWS - 1);
    if (taken.has(y * COLS + x)) continue;
    taken.add(y * COLS + x);
    // Mostly small radii: big ones flatten the puzzle into one spark.
    const roll = rng.next();
    bombs.push({ x, y, r: roll < 0.8 ? 1 : roll < 0.97 ? 2 : 3 });
  }
  return bombs;
}

/**
 * A puzzle for a seed. Keeps drawing random boards until one fits the day's par band (and is a trap board, on trap days). The search is bounded and
 * falls back to the closest board found, so it always returns.
 */
export function generatePuzzle(seed: number, weekday = 2): Puzzle {
  const t = WEEKDAY_TUNING[weekday]!;
  const rng = new Rng(seed);
  let best: Puzzle | null = null;
  let bestMiss = Infinity;
  for (let attempt = 0; attempt < 2500; attempt++) {
    const bombs = candidate(rng, t.bombs);
    const p = par(bombs);
    const parMiss = p < t.parMin ? t.parMin - p : p > t.parMax ? p - t.parMax : 0;
    // The greedy run is the slow part, so only run it on boards already in the par band.
    const trapMiss = t.trap && parMiss === 0 && greedySparks(bombs) <= p ? 1 : t.trap && parMiss > 0 ? 1 : 0;
    const miss = parMiss * 10 + trapMiss;
    if (miss < bestMiss) {
      bestMiss = miss;
      best = { bombs, par: p };
    }
    if (miss === 0) break;
  }
  return best!;
}
