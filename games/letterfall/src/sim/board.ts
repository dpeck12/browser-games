import { COLS, ROWS, findWords, touching } from "./solver";
import { ColumnStream, LETTER_VALUE, type Tile } from "./stream";
import { MAX_LEN, type WordList } from "./words";

export type ModeId = "classic" | "long";

export interface ModeDef {
  id: ModeId;
  title: string;
  seconds: number;
  /** Shortest word that counts. */
  minLen: number;
}

export const MODES: Readonly<Record<ModeId, ModeDef>> = {
  classic: { id: "classic", title: "Classic", seconds: 90, minLen: 3 },
  long: { id: "long", title: "Long Words", seconds: 120, minLen: 5 },
};

/** Rules from the design doc (1.4, 6.1). */
export const RULES = {
  clockCap: 120,
  lastCall: 15,
  lastCallMult: 1.5,
  grace: 1.5,
  chainWindow: 3,
  chainStep: 0.1,
  chainMax: 5,
  goldMult: 2,
  /** Time added per letter over this many. */
  bonusAfter: 4,
  /** Most seconds a round can win back in total ("90 s plus up to 30 s": design doc 0), so a round always ends. */
  bonusBudget: 30,
  maxRedeals: 3,
} as const;

/** Score multiplier by word length (design doc 6.1). */
export function lengthMult(len: number): number {
  if (len <= 3) return 1;
  if (len === 4) return 1.5;
  if (len === 5) return 2;
  if (len === 6) return 3;
  if (len === 7) return 4;
  return 5;
}

export interface FoundWord {
  word: string;
  points: number;
  gold: boolean;
  at: number;
}

export interface Board {
  readonly words: WordList;
  /** The seed asked for, and the one used after the quality gate shifted it. */
  readonly seed: number;
  readonly usedSeed: number;
  readonly mode: ModeDef;
  readonly streams: ColumnStream[];
  /** Row 0 is the top. Index = row * COLS + col. */
  grid: Tile[];
  nextId: number;
  /** Seconds left on the clock. The clock only runs after the first word. */
  remaining: number;
  elapsed: number;
  started: boolean;
  over: boolean;
  score: number;
  found: FoundWord[];
  chain: number;
  lastWordAt: number;
  longest: number;
  redeals: number;
  /** Seconds won back so far (at most RULES.bonusBudget). */
  bonusEarned: number;
}

export type SubmitResult =
  | { ok: false; reason: "short" | "path" | "invalid" | "dup" | "time"; word: string }
  | { ok: true; word: string; points: number; gold: boolean; chain: number; lastCall: boolean; bonusSeconds: number; removed: Tile[]; redealt: boolean };

export function wordOf(board: Board, path: readonly number[]): string {
  return path.map((i) => board.grid[i]!.ch).join("");
}

function takeTile(board: Board, col: number): Tile {
  const { ch, gold } = board.streams[col]!.next();
  return { id: board.nextId++, ch, gold };
}

/** Fill the empty cells (null) of the grid: each column, lowest empty cell first, one letter after another. */
function fillColumns(board: Board, cells: (Tile | null)[]): void {
  for (let c = 0; c < COLS; c++) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (cells[r * COLS + c] === null) cells[r * COLS + c] = takeTile(board, c);
    }
  }
}

function isDead(board: Board): boolean {
  return findWords(board.grid.map((t) => t.ch), board.words, { firstOnly: true, minLen: board.mode.minLen }).size === 0;
}

function redeal(board: Board): void {
  const cells: (Tile | null)[] = new Array(COLS * ROWS).fill(null);
  fillColumns(board, cells);
  board.grid = cells as Tile[];
  board.redeals++;
}

/** The starting-grid rules from the design doc (1.5): at least 30 words, 4 of 5+ letters, 7 vowels. */
export function boardQuality(grid: readonly Tile[], words: WordList): { words: number; long: number; vowels: number; ok: boolean } {
  const found = findWords(grid.map((t) => t.ch), words);
  let long = 0;
  for (const w of found.keys()) if (w.length >= 5) long++;
  const vowels = grid.filter((t) => "aeiou".includes(t.ch)).length;
  return { words: found.size, long, vowels, ok: found.size >= 30 && long >= 4 && vowels >= 7 };
}

function freshBoard(words: WordList, seed: number, usedSeed: number, mode: ModeDef): Board {
  const streams = Array.from({ length: COLS }, (_, c) => new ColumnStream(usedSeed, c));
  const board: Board = {
    words, seed, usedSeed, mode, streams, grid: [], nextId: 1, remaining: mode.seconds, elapsed: 0, started: false, over: false,
    score: 0, found: [], chain: 0, lastWordAt: -Infinity, longest: 0, redeals: 0, bonusEarned: 0,
  };
  const cells: (Tile | null)[] = new Array(COLS * ROWS).fill(null);
  fillColumns(board, cells);
  board.grid = cells as Tile[];
  return board;
}

/** Most seeds the quality gate may skip before it gives up (the 365-day test fails if any day needs more than 3). */
export const MAX_SHIFTS = 50;

/**
 * A new round. The starting grid must pass the quality gate; a seed that fails is shifted by one and tried again,
 * so the same seed always gives the same round, and no player is ever shown a poor board.
 */
export function newBoard(words: WordList, seed: number, mode: ModeId = "classic"): Board {
  const def = MODES[mode];
  let board = freshBoard(words, seed, seed, def);
  for (let shift = 1; shift <= MAX_SHIFTS && !boardQuality(board.grid, words).ok; shift++) {
    board = freshBoard(words, seed, (seed + shift) >>> 0, def);
  }
  return board;
}

export function expired(board: Board): boolean {
  return board.started && board.remaining <= 0;
}

/** Run the clock. It does nothing before the first word and after the round is over. */
export function advance(board: Board, dt: number): void {
  if (board.over || !board.started) return;
  board.elapsed += dt;
  board.remaining -= dt;
  if (board.remaining <= -RULES.grace) board.over = true;
}

/** End the round (the clock ran out and no swipe is in progress). */
export function finish(board: Board): void {
  board.over = true;
}

export function inLastCall(board: Board): boolean {
  return board.started && board.remaining <= RULES.lastCall;
}

/** Score for a path with the rules in 6.1 (does not change the board). */
export function scoreOf(board: Board, path: readonly number[], chain: number, lastCall: boolean): { points: number; gold: boolean } {
  let base = 0;
  let gold = false;
  for (const i of path) {
    const t = board.grid[i]!;
    base += LETTER_VALUE[t.ch] ?? 1;
    if (t.gold) gold = true;
  }
  let pts = base * lengthMult(path.length) * (1 + RULES.chainStep * Math.min(chain, RULES.chainMax));
  if (gold) pts *= RULES.goldMult;
  if (lastCall) pts *= RULES.lastCallMult;
  return { points: Math.round(pts), gold };
}

/**
 * Submit a swipe. `beganRemaining` is the clock when the swipe began: a swipe begun before 0 s may be released up to
 * 1.5 s later and still count. A valid new word is removed, the columns above fall and refill from their streams.
 */
export function submit(board: Board, path: readonly number[], beganRemaining: number = board.remaining): SubmitResult {
  if (board.over) return { ok: false, reason: "time", word: "" };
  const word = wordOf(board, path);
  if (board.started && board.remaining <= 0 && !(beganRemaining > 0 && board.remaining > -RULES.grace)) return { ok: false, reason: "time", word };
  if (path.length < board.mode.minLen) return { ok: false, reason: "short", word };
  if (path.length > MAX_LEN) return { ok: false, reason: "invalid", word };
  const seen = new Set<number>();
  for (let i = 0; i < path.length; i++) {
    const cell = path[i]!;
    if (cell < 0 || cell >= COLS * ROWS || seen.has(cell) || (i > 0 && !touching(path[i - 1]!, cell))) return { ok: false, reason: "path", word };
    seen.add(cell);
  }
  if (!board.words.has(word)) return { ok: false, reason: "invalid", word };
  if (board.found.some((f) => f.word === word)) return { ok: false, reason: "dup", word };

  const quick = board.found.length > 0 && board.elapsed - board.lastWordAt < RULES.chainWindow;
  board.chain = quick ? board.chain + 1 : 0;
  const lastCall = inLastCall(board);
  const { points, gold } = scoreOf(board, path, board.chain, lastCall);
  const removed = path.map((i) => board.grid[i]!);
  board.score += points;
  board.found.push({ word, points, gold, at: board.elapsed });
  board.lastWordAt = board.elapsed;
  board.longest = Math.max(board.longest, word.length);
  const wanted = Math.max(0, word.length - RULES.bonusAfter);
  const room = Math.max(0, Math.min(RULES.clockCap - board.remaining, RULES.bonusBudget - board.bonusEarned));
  const bonusSeconds = Math.min(wanted, room);
  board.bonusEarned += bonusSeconds;
  board.started = true;
  board.remaining += bonusSeconds;

  // Remove the tiles: each column falls to the bottom, and the stream fills the top.
  const cells: (Tile | null)[] = board.grid.slice();
  for (const i of path) cells[i] = null;
  for (let c = 0; c < COLS; c++) {
    const kept: Tile[] = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      const t = cells[r * COLS + c];
      if (t) kept.push(t);
    }
    for (let r = ROWS - 1, k = 0; r >= 0; r--, k++) cells[r * COLS + c] = k < kept.length ? kept[k]! : null;
  }
  fillColumns(board, cells);
  board.grid = cells as Tile[];

  let redealt = false;
  for (let n = 0; n < RULES.maxRedeals && isDead(board); n++) {
    redeal(board);
    redealt = true;
  }
  return { ok: true, word, points, gold, chain: board.chain, lastCall, bonusSeconds, removed, redealt };
}
