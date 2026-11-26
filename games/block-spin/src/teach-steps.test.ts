import { describe, expect, it } from "vitest";
import { SHAPES, SIZE, fits, newGame, shapeSize } from "./sim/board";
import { teachDragStep, type TeachLayout } from "./teach-steps";

const L: TeachLayout = { boardX: 300, boardY: 40, cell: 80, lift: 130, slotCentre: { x: 1100, y: 195 }, viewHeight: 720 };

/** Inverse of the scene's anchorFor. */
function anchor(shapeW: number, shapeH: number, p: { x: number; y: number }) {
  return { x: Math.round((p.x - (shapeW * L.cell) / 2 - L.boardX) / L.cell), y: Math.round((p.y - L.lift - (shapeH * L.cell) / 2 - L.boardY) / L.cell) };
}

describe("teachDragStep", () => {
  it("lands every shape on a fitting cell, on screen, starting at the slot", () => {
    for (const shape of SHAPES) {
      const grid = newGame(1).grid;
      const step = teachDragStep(grid, shape, L);
      expect(step?.kind).toBe("drag");
      if (!step || step.kind !== "drag") continue;
      const { w, h } = shapeSize(shape);
      const a = anchor(w, h, step.to);
      expect(fits(grid, shape, a.x, a.y)).toBe(true);
      expect(step.to.y).toBeLessThanOrEqual(L.viewHeight);
      expect(step.from).toEqual(L.slotCentre);
      expect(Math.abs(a.x + w / 2 - SIZE / 2)).toBeLessThanOrEqual(1);
    }
  });

  it("is deterministic for a seed and uses the first tray piece", () => {
    const g = newGame(42);
    const shape = g.tray[0]!.shape;
    expect(teachDragStep(g.grid, shape, L)).toEqual(teachDragStep(newGame(42).grid, shape, L));
  });

  it("returns null when nothing fits", () => {
    const full = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(1));
    expect(teachDragStep(full, SHAPES[0]!, L)).toBeNull();
  });
});
