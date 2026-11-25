import { TUNING, applyMove, boardKey, initialBoard, isSolved, legalMoves } from "./board";
import type { Board, Level, Move } from "./types";

export interface SolveResult {
  solvable: boolean;
  /** Fewest moves from the start board (0 if already solved, -1 if unsolvable). */
  minMoves: number;
  /** One shortest solution. */
  path: Move[];
  /** Board states explored: a rough size of the puzzle. */
  states: number;
  /** Average legal moves per explored state: how many choices the player faces. */
  branching: number;
}

/**
 * Breadth-first search over board states, so the first solved board found is
 * a minimum-move solution. Every move costs one: turning a piece or dropping
 * a loose piece on a new cell. Used by tests (every shipped level must be
 * solvable at its par) and by the in-game hint.
 */
export function solve(level: Level, start: Board = initialBoard(level), maxStates: number = TUNING.maxSolverStates): SolveResult {
  const startKey = boardKey(start);
  if (isSolved(level, start)) return { solvable: true, minMoves: 0, path: [], states: 1, branching: 0 };

  const parent = new Map<string, { prev: string; move: Move } | null>([[startKey, null]]);
  let frontier: Board[] = [start];
  let explored = 0;
  let movesSeen = 0;

  while (frontier.length && parent.size < maxStates) {
    const next: Board[] = [];
    for (const board of frontier) {
      const key = boardKey(board);
      const moves = legalMoves(level, board);
      explored++;
      movesSeen += moves.length;
      for (const move of moves) {
        const b = applyMove(board, move);
        const k = boardKey(b);
        if (parent.has(k)) continue;
        parent.set(k, { prev: key, move });
        if (isSolved(level, b)) {
          const path: Move[] = [];
          for (let at = parent.get(k); at; at = parent.get(at.prev)) path.unshift(at.move);
          return { solvable: true, minMoves: path.length, path, states: parent.size, branching: movesSeen / explored };
        }
        next.push(b);
      }
    }
    frontier = next;
  }
  return { solvable: false, minMoves: -1, path: [], states: parent.size, branching: explored ? movesSeen / explored : 0 };
}

/** Plays moves from the start board; returns the final board. */
export function replay(level: Level, moves: Move[]): Board {
  return moves.reduce(applyMove, initialBoard(level));
}
