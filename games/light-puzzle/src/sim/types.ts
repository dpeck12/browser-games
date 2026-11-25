/** Grid directions: east, south, west, north (y grows downward). */
export type Dir = 0 | 1 | 2 | 3;

/** Light colour as a bitmask of primaries: red 1, green 2, blue 4. */
export type Color = number;

export type PieceKind = "mirror" | "splitter";

/**
 * fixed   bolted down: neither turns nor moves
 * rotate  tap to turn, stays in its cell
 * loose   tap to turn, drag to any empty floor cell
 */
export type Mobility = "fixed" | "rotate" | "loose";

/** 0 = "/" (bottom-left to top-right), 1 = "\" (top-left to bottom-right). */
export type Rot = 0 | 1;

export interface Source {
  x: number;
  y: number;
  dir: Dir;
  color: Color;
}

export interface Lantern {
  x: number;
  y: number;
  /** Exact colour that lights it; any extra or missing primary leaves it dark. */
  color: Color;
}

/** Tinted glass: a beam passes straight through only the primaries in `color`; the rest are absorbed. */
export interface Filter {
  x: number;
  y: number;
  color: Color;
}

export interface PieceDef {
  kind: PieceKind;
  mobility: Mobility;
  x: number;
  y: number;
  rot: Rot;
}

export interface Level {
  id: string;
  name: string;
  width: number;
  height: number;
  /** walls[y * width + x] */
  walls: boolean[];
  sources: Source[];
  lanterns: Lantern[];
  /** Fixed colour filters; pieces cannot be dropped on them. */
  filters: Filter[];
  /** Pieces in their starting positions. Board states are parallel to this array. */
  pieces: PieceDef[];
  /** Fewest moves to solve, as proved by the solver (checked in tests). */
  par: number;
  /** One-line tip shown when the level introduces an idea. */
  tip?: string;
}

/** Where a piece is now and which way it faces. */
export interface PieceState {
  x: number;
  y: number;
  rot: Rot;
}

/** Current position of every piece, parallel to `level.pieces`. */
export type Board = PieceState[];

export type Move = { kind: "rotate"; piece: number } | { kind: "move"; piece: number; x: number; y: number };

/** A straight stretch of beam in half-cell units (cell centre = 2x+1, 2y+1). */
export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Every primary that travels along this stretch. */
  color: Color;
}

export interface TraceResult {
  segments: Segment[];
  /** Colour arriving at each lantern, parallel to `level.lanterns`. */
  received: Color[];
  lit: boolean[];
  solved: boolean;
}
