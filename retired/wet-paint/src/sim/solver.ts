import { neighbours, newState, move, pos, type Board, type WetState } from "./grid";

/**
 * Finds a full painting route (every floor tile visited once) by depth-first
 * search. A tile with at most one open neighbour can only be the last tile, so
 * more than one such tile means a dead end and the branch is cut.
 * Returns the route as tile indices, or null if none exists within `budget` steps.
 */
export function solve(board: Board, budget = 200_000): number[] | null {
  const s = newState(board);
  let steps = 0;

  const deadEnds = (): number => {
    const here = pos(s);
    let count = 0;
    for (let i = 0; i < board.floor.length; i++) {
      if (!board.floor[i] || s.painted[i]) continue;
      let open = 0;
      for (const n of neighbours(board, i)) if (!s.painted[n] || n === here) open++;
      if (open <= 1) count++;
    }
    return count;
  };

  const search = (): boolean => {
    if (s.path.length === board.floorCount) return true;
    if (++steps > budget) return false;
    if (deadEnds() > 1) return false;
    const here = pos(s);
    for (const n of neighbours(board, here)) {
      if (s.painted[n]) continue;
      move(s, n);
      if (s.status !== "stuck" && search()) return true;
      // Backtrack: unpaint n and drop it from the path.
      s.painted[n] = false;
      s.path.pop();
      s.status = "playing";
    }
    return false;
  };

  return search() ? [...s.path] : null;
}

/** Replays a route on a fresh state, for tests and the autopilot. */
export function replay(board: Board, route: number[]): WetState {
  const s = newState(board);
  for (const t of route.slice(1)) move(s, t);
  return s;
}
