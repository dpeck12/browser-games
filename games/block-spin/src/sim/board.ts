import { Rng } from "@bg/core";

/**
 * Block Spin sim. No rendering, deterministic from a seed.
 *
 * Place three pieces per tray on an 8 by 8 board. Only FULL ROWS clear (not columns). When the tray is used up the
 * whole board turns a quarter turn clockwise, so a column you built becomes a row, and any rows that turn full
 * clear right away. The game ends when no piece in the tray fits.
 *
 * Why this rule: in Block Blast style games rows and columns clear alike, so turning the board would change nothing
 * but the picture. With rows only, the turn matters, and good players stack a column on purpose and let the turn cash it in.
 */
export const SIZE = 8;
export const TRAY = 3;

export type Cell = number; // 0 empty, otherwise shape colour index + 1
export type Grid = Cell[][]; // grid[y][x]

export interface Shape {
  id: string;
  cells: ReadonlyArray<readonly [number, number]>;
  /** Draw weight: higher means more common. */
  weight: number;
}

const S = (id: string, cells: Array<[number, number]>, weight = 1): Shape => ({ id, cells, weight });

export const SHAPES: readonly Shape[] = [
  S("dot", [[0, 0]], 1),
  S("h2", [[0, 0], [1, 0]], 2),
  S("v2", [[0, 0], [0, 1]], 2),
  S("h3", [[0, 0], [1, 0], [2, 0]], 2),
  S("v3", [[0, 0], [0, 1], [0, 2]], 2),
  S("h4", [[0, 0], [1, 0], [2, 0], [3, 0]], 1),
  S("v4", [[0, 0], [0, 1], [0, 2], [0, 3]], 1),
  S("h5", [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], 1),
  S("v5", [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], 1),
  S("sq2", [[0, 0], [1, 0], [0, 1], [1, 1]], 2),
  S("sq3", [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]], 1),
  S("l3a", [[0, 0], [0, 1], [1, 1]], 1),
  S("l3b", [[0, 0], [1, 0], [0, 1]], 1),
  S("l3c", [[0, 0], [1, 0], [1, 1]], 1),
  S("l3d", [[1, 0], [0, 1], [1, 1]], 1),
  S("lA", [[0, 0], [0, 1], [0, 2], [1, 2]], 1),
  S("lB", [[1, 0], [1, 1], [1, 2], [0, 2]], 1),
  S("lC", [[0, 0], [1, 0], [2, 0], [0, 1]], 1),
  S("lD", [[0, 0], [1, 0], [2, 0], [2, 1]], 1),
  S("tA", [[0, 0], [1, 0], [2, 0], [1, 1]], 1),
  S("tB", [[0, 0], [0, 1], [0, 2], [1, 1]], 1),
  S("sA", [[1, 0], [2, 0], [0, 1], [1, 1]], 1),
  S("zA", [[0, 0], [1, 0], [1, 1], [2, 1]], 1),
];

export function shapeSize(s: Shape): { w: number; h: number } {
  let w = 0;
  let h = 0;
  for (const [x, y] of s.cells) {
    w = Math.max(w, x + 1);
    h = Math.max(h, y + 1);
  }
  return { w, h };
}

export const emptyGrid = (): Grid => Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => 0));
export const cloneGrid = (g: Grid): Grid => g.map((r) => [...r]);

/** Quarter turn clockwise: the left column becomes the top row, so what was at the bottom-left goes to the top-left. */
export function rotateClockwise(g: Grid): Grid {
  const out = emptyGrid();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) out[x]![SIZE - 1 - y] = g[y]![x]!;
  return out;
}

export function fits(g: Grid, shape: Shape, ax: number, ay: number): boolean {
  for (const [dx, dy] of shape.cells) {
    const x = ax + dx;
    const y = ay + dy;
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || g[y]![x] !== 0) return false;
  }
  return true;
}

export function canPlaceAnywhere(g: Grid, shape: Shape): boolean {
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (fits(g, shape, x, y)) return true;
  return false;
}

/** Full rows, top to bottom. */
export function fullRows(g: Grid): number[] {
  const rows: number[] = [];
  for (let y = 0; y < SIZE; y++) if (g[y]!.every((c) => c !== 0)) rows.push(y);
  return rows;
}

function clearRows(g: Grid, rows: number[]): void {
  for (const y of rows) g[y]!.fill(0);
}

export interface TrayPiece {
  shape: Shape;
  used: boolean;
}

export interface GameState {
  grid: Grid;
  tray: TrayPiece[];
  score: number;
  /** Rows cleared in a row of placements; resets after a placement that clears nothing. */
  combo: number;
  placed: number;
  turns: number;
  over: boolean;
  rng: Rng;
}

/** What one placement did, in order, so the scene can animate each step. Each grid is a snapshot after that step. */
export interface PlaceResult {
  afterPlace: Grid;
  /** Rows that cleared straight after placing. */
  rows1: number[];
  afterClear1: Grid;
  /** True if this was the last piece of the tray and the board turned. */
  turned: boolean;
  afterTurn: Grid;
  /** Rows that were full after the turn and cleared. */
  rows2: number[];
  gained: number;
}

function drawShape(rng: Rng): Shape {
  const total = SHAPES.reduce((a, s) => a + s.weight, 0);
  let roll = rng.next() * total;
  for (const s of SHAPES) {
    roll -= s.weight;
    if (roll < 0) return s;
  }
  return SHAPES[0]!;
}

/** Three new pieces, redrawn (up to 40 times) until at least one fits, so the player is never dead on arrival unless no shape fits at all. */
export function drawTray(grid: Grid, rng: Rng): TrayPiece[] {
  let pieces: TrayPiece[] = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    pieces = Array.from({ length: TRAY }, () => ({ shape: drawShape(rng), used: false }));
    if (pieces.some((p) => canPlaceAnywhere(grid, p.shape))) return pieces;
  }
  // Redraws kept failing (a nearly full board where only a few shapes fit): hand over one that fits, if any does.
  const fitting = SHAPES.filter((sh) => canPlaceAnywhere(grid, sh));
  if (fitting.length > 0) pieces[0] = { shape: rng.pick(fitting), used: false };
  return pieces;
}

export function newGame(seed: number): GameState {
  const rng = new Rng(seed);
  const grid = emptyGrid();
  return { grid, tray: drawTray(grid, rng), score: 0, combo: 0, placed: 0, turns: 0, over: false, rng };
}

/** Pieces left in the tray before the board turns. */
export function untilTurn(s: GameState): number {
  return s.tray.filter((p) => !p.used).length;
}

/** Points: one per cell placed, plus 10 per row cleared, multiplied up by the combo (consecutive clearing placements). */
export function rowPoints(rows: number, combo: number): number {
  return rows === 0 ? 0 : rows * 10 * rows * Math.max(1, combo);
}

/**
 * What the board would look like straight after the next turn, for the preview: optionally with a piece placed
 * first (and any rows it fills cleared, as `place` does). Does not change `g`. `rows` are the rows that would be
 * full after the turn and clear. Returns null if the piece does not fit.
 */
export function previewTurn(g: Grid, shape?: Shape, ax = 0, ay = 0): { grid: Grid; rows: number[] } | null {
  const copy = cloneGrid(g);
  if (shape) {
    if (!fits(copy, shape, ax, ay)) return null;
    for (const [dx, dy] of shape.cells) copy[ay + dy]![ax + dx] = 1;
    clearRows(copy, fullRows(copy));
  }
  const grid = rotateClockwise(copy);
  return { grid, rows: fullRows(grid) };
}

/** Place tray piece `i` with its top-left cell at (ax, ay). Returns null if it does not fit or was already used. */
export function place(s: GameState, i: number, ax: number, ay: number): PlaceResult | null {
  const piece = s.tray[i];
  if (!piece || piece.used || s.over || !fits(s.grid, piece.shape, ax, ay)) return null;
  const colour = (SHAPES.indexOf(piece.shape) % 7) + 1;
  for (const [dx, dy] of piece.shape.cells) s.grid[ay + dy]![ax + dx] = colour;
  piece.used = true;
  s.placed++;
  let gained = piece.shape.cells.length;
  const afterPlace = cloneGrid(s.grid);

  const rows1 = fullRows(s.grid);
  clearRows(s.grid, rows1);
  const afterClear1 = cloneGrid(s.grid);
  let cleared = rows1.length;
  if (rows1.length > 0) gained += rowPoints(rows1.length, s.combo + 1);

  let turned = false;
  let rows2: number[] = [];
  if (s.tray.every((p) => p.used)) {
    turned = true;
    s.turns++;
    s.grid = rotateClockwise(s.grid);
  }
  const afterTurn = cloneGrid(s.grid);
  if (turned) {
    rows2 = fullRows(s.grid);
    clearRows(s.grid, rows2);
    cleared += rows2.length;
    if (rows2.length > 0) gained += rowPoints(rows2.length, s.combo + 1 + (rows1.length > 0 ? 1 : 0));
  }

  s.combo = cleared > 0 ? s.combo + 1 : 0;
  s.score += gained;
  if (turned) s.tray = drawTray(s.grid, s.rng);
  s.over = !s.tray.some((p) => !p.used && canPlaceAnywhere(s.grid, p.shape));
  return { afterPlace, rows1, afterClear1, turned, afterTurn, rows2, gained };
}
