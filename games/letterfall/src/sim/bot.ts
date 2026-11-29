import { type SimAdapter } from "@bg/core";
import { advance, expired, inLastCall, newBoard, scoreOf, submit, type Board, type ModeId } from "./board";
import { findWords } from "./solver";
import type { WordList } from "./words";

/** The strategies the design doc compares (1.2, 1.3). */
export type BotKind = "short" | "best" | "long6";

/**
 * Seconds of the clock a bot spends finding a word: a base for the kind, plus 1 s for each letter over 3 (a longer word
 * takes longer to find: design doc 1.3 says 3 to 6 s for 6 letters). Without the length term a bot that always sees the
 * longest word would earn more time than it spends and a round would never end.
 */
export const THINK: Readonly<Record<BotKind, number>> = { short: 1.2, best: 1.2, long6: 1.6 };
/** The longest word a bot can find while playing (a strong player: 7 letters; the long-word player reaches 8). Past this it only plays a word when it has nothing else. */
export const SKILL_MAX: Readonly<Record<BotKind, number>> = { short: 10, best: 7, long6: 8 };
export const THINK_PER_LETTER = 1.0;
export function thinkTime(kind: BotKind, len: number): number {
  return THINK[kind] + THINK_PER_LETTER * Math.max(0, len - 3);
}

export interface BotMove {
  path: number[];
  word: string;
}

/** The word this bot would play now, or null when it has none (the board then ends the round for it). */
export function chooseMove(board: Board, kind: BotKind, capped = true): BotMove | null {
  const found = findWords(board.grid.map((t) => t.ch), board.words, { minLen: board.mode.minLen });
  const fresh = [...found].filter(([w]) => !board.found.some((f) => f.word === w));
  const lastCall = inLastCall(board);
  let best: BotMove | null = null;
  let bestKey = Number.NEGATIVE_INFINITY;
  for (const [word, path] of fresh) {
    if (kind === "long6" && word.length < 6) continue;
    if (capped && word.length > SKILL_MAX[kind]) continue;
    const key = kind === "short" ? -word.length * 1000 + scoreOf(board, path, 0, lastCall).points : scoreOf(board, path, 0, lastCall).points;
    if (key > bestKey) {
      bestKey = key;
      best = { path, word };
    }
  }
  if (!best && capped) return chooseMove(board, kind === "long6" ? "best" : kind, false);
  return best;
}

/** One bot word: think (the clock runs), then submit. Returns false when no word could be played. */
export function playBotWord(board: Board, kind: BotKind): boolean {
  const move = chooseMove(board, kind);
  if (!move) {
    board.over = true;
    return false;
  }
  advance(board, thinkTime(kind, move.word.length));
  if (expired(board)) {
    board.over = true;
    return true;
  }
  submit(board, move.path);
  return true;
}

export interface RoundResult {
  score: number;
  words: number;
  longest: number;
  redeals: number;
  elapsed: number;
}

/** A whole round for one bot. */
export function playRound(words: WordList, seed: number, kind: BotKind, mode: ModeId = "classic"): RoundResult {
  const board = newBoard(words, seed, mode);
  // The clock starts at the first word, so the first word is free.
  let guard = 0;
  while (!board.over && guard++ < 1000) playBotWord(board, kind);
  return { score: board.score, words: board.found.length, longest: board.longest, redeals: board.redeals, elapsed: board.elapsed };
}

/** The bot as a core `SimAdapter` (one step is one word), so the shared harness can run and compare it. */
export function adapter(words: WordList, kind: BotKind, mode: ModeId = "classic"): SimAdapter<Board> {
  return {
    init: (seed) => newBoard(words, seed, mode),
    tick: (b) => {
      playBotWord(b, kind);
    },
    over: (b) => b.over,
    summary: (b) => ({ score: b.score, words: b.found.length, longest: b.longest }),
    progress: (b) => b.score,
  };
}
