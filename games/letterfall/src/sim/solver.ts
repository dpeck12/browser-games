import { MAX_LEN, MIN_LEN, type WordList } from "./words";

export const COLS = 5;
export const ROWS = 5;

/** Cells touching `cell` in 8 directions on a `cols` x `rows` grid (index = row * cols + col). */
export function neighbours(cell: number, cols = COLS, rows = ROWS): number[] {
  const r = Math.floor(cell / cols);
  const c = cell % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
  }
  return out;
}

export function touching(a: number, b: number, cols = COLS): boolean {
  const dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  const dc = Math.abs((a % cols) - (b % cols));
  return a !== b && dr <= 1 && dc <= 1;
}

export interface SolveOptions {
  cols?: number;
  rows?: number;
  minLen?: number;
  maxLen?: number;
  /** Stop as soon as one word is found (dead-board check). */
  firstOnly?: boolean;
}

/**
 * Every valid word on the board with one path that spells it (the first found). A trie-style search: a branch is
 * dropped as soon as no word starts with the letters so far. Also the hint and the bot's eyes.
 */
export function findWords(cells: readonly string[], words: WordList, opts: SolveOptions = {}): Map<string, number[]> {
  const cols = opts.cols ?? COLS;
  const rows = opts.rows ?? ROWS;
  const minLen = opts.minLen ?? MIN_LEN;
  const maxLen = Math.min(opts.maxLen ?? MAX_LEN, MAX_LEN);
  const found = new Map<string, number[]>();
  const adj: number[][] = [];
  for (let i = 0; i < cols * rows; i++) adj.push(neighbours(i, cols, rows));
  const used = new Array<boolean>(cols * rows).fill(false);
  const path: number[] = [];
  let done = false;

  const dfs = (cell: number, prefix: string): void => {
    if (done) return;
    const word = prefix + cells[cell]!;
    if (!words.hasPrefix(word)) return;
    used[cell] = true;
    path.push(cell);
    if (word.length >= minLen && words.has(word) && !found.has(word)) {
      found.set(word, [...path]);
      if (opts.firstOnly) done = true;
    }
    if (word.length < maxLen && !done) {
      for (const n of adj[cell]!) if (!used[n]) dfs(n, word);
    }
    path.pop();
    used[cell] = false;
  };
  for (let i = 0; i < cols * rows && !done; i++) dfs(i, "");
  return found;
}

/** One path that spells `text` on the board (typing mode), or null. Ignores the word list. */
export function findPath(cells: readonly string[], text: string, cols = COLS, rows = ROWS): number[] | null {
  const adj: number[][] = [];
  for (let i = 0; i < cols * rows; i++) adj.push(neighbours(i, cols, rows));
  const used = new Array<boolean>(cols * rows).fill(false);
  const path: number[] = [];
  const dfs = (cell: number, at: number): boolean => {
    if (cells[cell] !== text[at]) return false;
    used[cell] = true;
    path.push(cell);
    if (at === text.length - 1) return true;
    for (const n of adj[cell]!) if (!used[n] && dfs(n, at + 1)) return true;
    path.pop();
    used[cell] = false;
    return false;
  };
  if (text.length === 0) return null;
  for (let i = 0; i < cols * rows; i++) if (dfs(i, 0)) return path;
  return null;
}
