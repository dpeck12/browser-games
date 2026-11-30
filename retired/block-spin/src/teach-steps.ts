import type { TeachStep } from "@bg/core";
import { SIZE, fits, shapeSize, type Grid, type Shape } from "./sim/board";

export interface TeachLayout {
  /** Left edge of the board, design px. */
  boardX: number;
  boardY: number;
  cell: number;
  /** The dragged piece floats this far above the finger. */
  lift: number;
  /** Centre of the tray slot holding the piece. */
  slotCentre: { x: number; y: number };
  /** Design height; the finger must stay on screen. */
  viewHeight: number;
}

/**
 * The first-run demo: drag the first tray piece to a cell near the middle of the board.
 * Pointer positions are the inverse of the scene's anchorFor (left = p.x - w*cell/2, top = p.y - lift - h*cell/2),
 * so the ghost finger releases exactly where the piece lands on the chosen cell.
 */
export function teachDragStep(grid: Grid, shape: Shape, L: TeachLayout): TeachStep | null {
  const { w, h } = shapeSize(shape);
  const mid = { x: (SIZE - w) / 2, y: (SIZE - h) / 2 };
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = 0; y + h <= SIZE; y++) {
    for (let x = 0; x + w <= SIZE; x++) {
      if (!fits(grid, shape, x, y)) continue;
      const py = L.boardY + y * L.cell + (h * L.cell) / 2 + L.lift;
      if (py > L.viewHeight - 40) continue;
      const d = (x - mid.x) ** 2 + (y - mid.y) ** 2;
      if (!best || d < best.d) best = { x, y, d };
    }
  }
  if (!best) return null;
  return {
    kind: "drag",
    from: { ...L.slotCentre },
    to: { x: L.boardX + best.x * L.cell + (w * L.cell) / 2, y: L.boardY + best.y * L.cell + (h * L.cell) / 2 + L.lift },
    label: "Drag a piece onto the board",
  };
}
