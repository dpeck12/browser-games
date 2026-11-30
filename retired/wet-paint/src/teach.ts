import type { TeachStep } from "@bg/core";
import { solve } from "./sim/solver";
import { parseLevel } from "./sim/grid";

/** Board placement in design space (1280 x 720): the board is centred in the field area. */
export const FIELD_TOP = 150;
export const FIELD_H = 480;

export function boardLayout(w: number, h: number): { size: number; x0: number; y0: number } {
  const size = Math.min(84, Math.floor(FIELD_H / Math.max(w, h)));
  return { size, x0: 640 - (w * size) / 2, y0: FIELD_TOP + (FIELD_H - h * size) / 2 };
}

/** Centre of tile `i` of a `w`-wide, `h`-tall board in design space. */
export function tileCenter(i: number, w: number, h: number): { x: number; y: number } {
  const { size, x0, y0 } = boardLayout(w, h);
  return { x: x0 + (i % w) * size + size / 2, y: y0 + Math.floor(i / w) * size + size / 2 };
}

/** Only the first level of a fresh save gets the demo. */
export function shouldTeach(levelIndex: number, taught: boolean): boolean {
  return levelIndex === 0 && !taught;
}

/**
 * One drag from the start tile to the next tile on the solver's route. Dragging onto an adjacent open tile is
 * the real input (see PlayScene.inputTarget), so the demo is the actual first move. Empty if there is no route.
 */
export function firstMoveSteps(rows: string[]): TeachStep[] {
  const board = parseLevel([...rows]);
  const route = solve(board);
  if (!route || route.length < 2) return [];
  return [{ kind: "drag", from: tileCenter(route[0]!, board.w, board.h), to: tileCenter(route[1]!, board.w, board.h), label: "Drag to the next tile" }];
}
