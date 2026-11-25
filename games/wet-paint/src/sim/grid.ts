/**
 * Wet Paint simulation: pure, deterministic, no PixiJS.
 *
 * You stand on one tile and step to an adjacent floor tile. Every tile you
 * step on is painted and stays wet: you can't step on it again. You win when
 * every floor tile is painted. You're stuck when you stand somewhere with no
 * unpainted neighbour and some floor is still unpainted. Undo unpaints the
 * last step (it counts against your stars).
 */

export interface Board {
  w: number;
  h: number;
  /** floor[i] is true for a tile you can walk on. Index = row * w + col. */
  floor: boolean[];
  start: number;
  floorCount: number;
}

export type Status = "playing" | "won" | "stuck";

export interface WetState {
  board: Board;
  /** Tiles painted so far, in the order they were painted (the last one is where you stand). */
  path: number[];
  painted: boolean[];
  undos: number;
  status: Status;
}

/** Parse rows like "..#S." where '#' is a wall, '.' floor and 'S' the start (also floor). */
export function parseLevel(rows: string[]): Board {
  const h = rows.length;
  const w = rows[0]!.length;
  const floor = new Array<boolean>(w * h).fill(false);
  let start = -1;
  let floorCount = 0;
  rows.forEach((row, r) => {
    if (row.length !== w) throw new Error(`row ${r} has width ${row.length}, expected ${w}`);
    [...row].forEach((ch, c) => {
      const i = r * w + c;
      if (ch === "#") return;
      if (ch !== "." && ch !== "S") throw new Error(`unknown tile '${ch}' at ${r},${c}`);
      floor[i] = true;
      floorCount++;
      if (ch === "S") {
        if (start >= 0) throw new Error("more than one start tile");
        start = i;
      }
    });
  });
  if (start < 0) throw new Error("no start tile");
  return { w, h, floor, start, floorCount };
}

export function newState(board: Board): WetState {
  const painted = new Array<boolean>(board.w * board.h).fill(false);
  painted[board.start] = true;
  return { board, path: [board.start], painted, undos: 0, status: "playing" };
}

/** Floor neighbours (up, down, left, right) of tile i. */
export function neighbours(board: Board, i: number): number[] {
  const { w, h } = board;
  const r = Math.floor(i / w);
  const c = i % w;
  const out: number[] = [];
  if (r > 0) out.push(i - w);
  if (r < h - 1) out.push(i + w);
  if (c > 0) out.push(i - 1);
  if (c < w - 1) out.push(i + 1);
  return out.filter((n) => board.floor[n]);
}

export function pos(s: WetState): number {
  return s.path[s.path.length - 1]!;
}

/** Tiles you can step to right now. */
export function openMoves(s: WetState): number[] {
  if (s.status !== "playing") return [];
  return neighbours(s.board, pos(s)).filter((n) => !s.painted[n]);
}

export function paintedCount(s: WetState): number {
  return s.path.length;
}

/** Step to an adjacent unpainted tile. Returns false if that isn't a legal move. */
export function move(s: WetState, to: number): boolean {
  if (!openMoves(s).includes(to)) return false;
  s.painted[to] = true;
  s.path.push(to);
  if (paintedCount(s) === s.board.floorCount) s.status = "won";
  else if (openMoves(s).length === 0) s.status = "stuck";
  return true;
}

/** Undo the last step. Allowed while playing or when stuck. */
export function undo(s: WetState): boolean {
  if (s.status === "won" || s.path.length <= 1) return false;
  const last = s.path.pop()!;
  s.painted[last] = false;
  s.undos++;
  s.status = "playing";
  return true;
}
