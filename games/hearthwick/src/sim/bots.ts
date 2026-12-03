import { Rng } from "@bg/core";
import { CELLS, COLS, LANTERN, NONE, applySwap, bonusesMade, cloneState, idx, quickCells, quickClear, validSwaps, xOf, yOf, type MoveResult, type State } from "./board";

/**
 * Bots for the balance tests. A bot picks one swap per call; the sim applies it. None sees the refill sequence.
 *  random      any valid swap
 *  greedy      the swap that clears the most tiles straight away (ties go to the lowest swap on the board)
 *  bottomFirst the lowest valid swap, so the board settles from the bottom
 *  plain       greedy that never swaps a bonus tile (a player who ignores the special tiles; they still fire inside matches)
 *  smart       greedy that also values making a bonus tile (4 in a line, an L or T, 5 in a line) and uses a bonus tile when it clears most
 */
export type Bot = (s: State, rng: Rng) => [number, number] | null;

export const random: Bot = (s, rng) => {
  const swaps = validSwaps(s);
  return swaps.length === 0 ? null : rng.pick(swaps);
};

/** What one cleared cell is worth towards the goals still open: 1 for any tile, more for the goal's kind, for thawing, for freeing a lantern. */
function cellWeight(s: State, c: number): number {
  let w = 1;
  s.level.goals.forEach((g, gi) => {
    if ((s.progress[gi] ?? 0) >= g.n) return;
    if (g.type === "collect" && s.kind[c] === g.kind) w += 2;
    else if (g.type === "thaw") {
      for (const n of [c - 1, c + 1, c - COLS, c + COLS]) if (n >= 0 && n < CELLS && Math.abs(xOf(n) - xOf(c)) <= 1 && s.frost[n]) w += 3;
    } else if (g.type === "lantern") {
      for (let y = 0; y < yOf(c); y++) if (s.kind[idx(xOf(c), y)] === LANTERN) w += 3;
    }
  });
  return w;
}

export const greedy: Bot = (s) => {
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (const [a, b] of validSwaps(s)) {
    let score = 0;
    for (const c of quickCells(s, a, b)) score += cellWeight(s, c);
    score = score * 100 + Math.max(yOf(a), yOf(b)) * 10 - Math.min(xOf(a), xOf(b));
    if (score > bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
};

/** Greedy over the swaps `ok` allows, each swap scored by what it clears plus `extra` (in cleared-tile units). */
function greedyBy(s: State, ok: (a: number, b: number) => boolean, extra: (a: number, b: number) => number): [number, number] | null {
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (const [a, b] of validSwaps(s)) {
    if (!ok(a, b)) continue;
    let score = extra(a, b);
    for (const c of quickCells(s, a, b)) score += cellWeight(s, c);
    score = score * 100 + Math.max(yOf(a), yOf(b)) * 10 - Math.min(xOf(a), xOf(b));
    if (score > bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
}

const usesBonus = (s: State, a: number, b: number): boolean => s.bonus[a] !== NONE || s.bonus[b] !== NONE;
/** A made bonus tile is worth about this many extra cleared tiles to the smart bot. */
const BONUS_MADE_VALUE = 6;

export const plain: Bot = (s) => greedyBy(s, (a, b) => !usesBonus(s, a, b), () => 0) ?? greedyBy(s, () => true, () => 0);

export const smart: Bot = (s) => greedyBy(s, () => true, (a, b) => BONUS_MADE_VALUE * bonusesMade(s, a, b));

export const bottomFirst: Bot = (s) => {
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (const [a, b] of validSwaps(s)) {
    const score = Math.max(yOf(a), yOf(b)) * 100 + quickClear(s, a, b);
    if (score > bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
};

export const BOTS: Record<string, Bot> = { random, greedy, bottomFirst, plain, smart };

/** Plays a level to the end (won or lost) and returns the final state. */
export function playOut(s: State, bot: Bot, seed = 1): State {
  const rng = new Rng(seed);
  for (let guard = 0; s.status === "playing" && guard < 200; guard++) {
    const move = bot(s, rng);
    if (!move) break;
    applySwap(s, move[0], move[1]);
  }
  return s;
}

export type Played = { state: State; moves: MoveResult[] };

/** Like playOut but keeps every move's result, for tests that check the events. */
export function playRecorded(s: State, bot: Bot, seed = 1): Played {
  const rng = new Rng(seed);
  const moves: MoveResult[] = [];
  for (let guard = 0; s.status === "playing" && guard < 200; guard++) {
    const move = bot(s, rng);
    if (!move) break;
    moves.push(applySwap(s, move[0], move[1]));
  }
  return { state: s, moves };
}

export { cloneState };
