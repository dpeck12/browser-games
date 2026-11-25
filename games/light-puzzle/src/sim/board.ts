import type { Board, Color, Dir, Level, Move, PieceDef, Rot, Segment, TraceResult } from "./types";

/** Every tunable number in one place. */
export const TUNING = {
  /** Largest grid a level may use (fits the 1280x720 stage with the HUD). */
  maxWidth: 10,
  maxHeight: 7,
  /** Solver gives up after exploring this many board states. */
  maxSolverStates: 400_000,
  /** The first few levels must be solvable in at most this many moves. */
  easyLevels: 5,
  easyMaxMoves: 3,
  /** Pointer travel (design px) before a press on a loose piece becomes a drag. */
  dragThreshold: 18,
  /** Seconds a hint highlight stays on screen. */
  hintSeconds: 6,
} as const;

export const RED = 1;
export const GREEN = 2;
export const BLUE = 4;
export const WHITE = RED | GREEN | BLUE;
export const PRIMARIES = [RED, GREEN, BLUE] as const;

export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;

/** Outgoing direction after hitting a "/" or "\" surface, indexed by incoming direction. */
const SLASH: readonly Dir[] = [3, 2, 1, 0];
const BACKSLASH: readonly Dir[] = [1, 0, 3, 2];

export function reflect(rot: Rot, d: Dir): Dir {
  return rot === 0 ? SLASH[d]! : BACKSLASH[d]!;
}

export function initialBoard(level: Level): Board {
  return level.pieces.map((p) => ({ x: p.x, y: p.y, rot: p.rot }));
}

export function cloneBoard(b: Board): Board {
  return b.map((p) => ({ ...p }));
}

export function boardKey(b: Board): string {
  let s = "";
  for (const p of b) s += `${p.x},${p.y},${p.rot};`;
  return s;
}

function inBounds(level: Level, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < level.width && y < level.height;
}

/** True if a loose piece could be dropped on (x, y): floor with nothing on it. */
export function isFreeCell(level: Level, board: Board, x: number, y: number): boolean {
  if (!inBounds(level, x, y) || level.walls[y * level.width + x]) return false;
  if (level.sources.some((s) => s.x === x && s.y === y)) return false;
  if (level.lanterns.some((l) => l.x === x && l.y === y)) return false;
  if (level.filters.some((f) => f.x === x && f.y === y)) return false;
  return !board.some((p) => p.x === x && p.y === y);
}

export function pieceAt(board: Board, x: number, y: number): number {
  return board.findIndex((p) => p.x === x && p.y === y);
}

export function canRotate(def: PieceDef): boolean {
  return def.mobility !== "fixed";
}

export function isLegal(level: Level, board: Board, move: Move): boolean {
  const def = level.pieces[move.piece];
  if (!def) return false;
  if (move.kind === "rotate") return canRotate(def);
  return def.mobility === "loose" && isFreeCell(level, board, move.x, move.y);
}

/** Returns a new board with the move applied (the input is not changed). */
export function applyMove(board: Board, move: Move): Board {
  const next = cloneBoard(board);
  const p = next[move.piece]!;
  if (move.kind === "rotate") p.rot = p.rot === 0 ? 1 : 0;
  else {
    p.x = move.x;
    p.y = move.y;
  }
  return next;
}

/** Every legal move from this board, in a fixed order (so the solver is deterministic). */
export function legalMoves(level: Level, board: Board): Move[] {
  const moves: Move[] = [];
  level.pieces.forEach((def, i) => {
    if (canRotate(def)) moves.push({ kind: "rotate", piece: i });
  });
  const free: Array<[number, number]> = [];
  for (let y = 0; y < level.height; y++)
    for (let x = 0; x < level.width; x++) if (isFreeCell(level, board, x, y)) free.push([x, y]);
  level.pieces.forEach((def, i) => {
    if (def.mobility !== "loose") return;
    for (const [x, y] of free) moves.push({ kind: "move", piece: i, x, y });
  });
  return moves;
}

/**
 * Traces every beam cell by cell. Beams of different colours pass through each
 * other; lanterns absorb, walls and sources stop, mirrors turn, splitters both
 * pass and turn. Each primary is traced on its own, so mixing is just which
 * primaries reach a lantern. Fast enough to run every frame.
 */
export function trace(level: Level, board: Board): TraceResult {
  const w = level.width;
  const n = w * level.height;
  const solid = new Uint8Array(n);
  const lanternAt = new Int16Array(n).fill(-1);
  const pieceIdx = new Int16Array(n).fill(-1);
  const filterAt = new Int8Array(n).fill(-1);
  level.walls.forEach((wall, i) => wall && (solid[i] = 1));
  for (const s of level.sources) solid[s.y * w + s.x] = 1;
  level.lanterns.forEach((l, i) => (lanternAt[l.y * w + l.x] = i));
  level.filters.forEach((f, i) => (filterAt[f.y * w + f.x] = i));
  board.forEach((p, i) => (pieceIdx[p.y * w + p.x] = i));

  const segs = new Map<string, Segment>();
  const addSeg = (x1: number, y1: number, x2: number, y2: number, bit: Color): void => {
    if (x2 < x1 || y2 < y1) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const key = `${x1},${y1},${x2},${y2}`;
    const s = segs.get(key);
    if (s) s.color |= bit;
    else segs.set(key, { x1, y1, x2, y2, color: bit });
  };

  const received = level.lanterns.map(() => 0);
  for (const src of level.sources) {
    for (const bit of PRIMARIES) {
      if (!(src.color & bit)) continue;
      const seen = new Uint8Array(n * 4);
      // Each entry: a beam leaving cell (x, y) heading d.
      const stack: Array<[number, number, Dir]> = [[src.x, src.y, src.dir]];
      while (stack.length) {
        const [x, y, d] = stack.pop()!;
        const k = (y * w + x) * 4 + d;
        if (seen[k]) continue;
        seen[k] = 1;
        const nx = x + DX[d];
        const ny = y + DY[d];
        const cx = 2 * x + 1;
        const cy = 2 * y + 1;
        if (!inBounds(level, nx, ny) || solid[ny * w + nx]) {
          addSeg(cx, cy, cx + DX[d], cy + DY[d], bit);
          continue;
        }
        addSeg(cx, cy, cx + 2 * DX[d], cy + 2 * DY[d], bit);
        const ni = ny * w + nx;
        const li = lanternAt[ni]!;
        if (li >= 0) {
          received[li]! |= bit;
          continue;
        }
        const fi = filterAt[ni]!;
        if (fi >= 0) {
          // Tinted glass: lets the primary through if it is part of its colour, else absorbs it.
          if (level.filters[fi]!.color & bit) stack.push([nx, ny, d]);
          continue;
        }
        const pi = pieceIdx[ni]!;
        if (pi < 0) {
          stack.push([nx, ny, d]);
          continue;
        }
        stack.push([nx, ny, reflect(board[pi]!.rot, d)]);
        if (level.pieces[pi]!.kind === "splitter") stack.push([nx, ny, d]);
      }
    }
  }

  const lit = level.lanterns.map((l, i) => received[i] === l.color);
  return { segments: [...segs.values()], received, lit, solved: lit.every(Boolean) };
}

export function isSolved(level: Level, board: Board): boolean {
  return trace(level, board).solved;
}
