import { describe, expect, it } from "vitest";
import { dailyPuzzle } from "./daily";
import { sparkWaves, generatePuzzle } from "./sim/chain";
import { teachCell } from "./teach-step";

describe("teachCell", () => {
  it("is null with no bombs", () => {
    expect(teachCell([])).toBeNull();
  });

  it("picks a square from the proved solution that sets off a chain", () => {
    const bombs = [
      { x: 1, y: 1, r: 2 },
      { x: 3, y: 1, r: 1 },
      { x: 5, y: 5, r: 1 },
    ];
    const cell = teachCell(bombs)!;
    const all = new Set(bombs.map((_, i) => i));
    expect(sparkWaves(bombs, all, cell.x, cell.y).flat().length).toBeGreaterThanOrEqual(2);
  });

  it("always sets off at least one bomb on real puzzles", () => {
    const puzzles = [dailyPuzzle("2026-11-26"), ...[1, 2, 3, 4, 5].map((s) => generatePuzzle(s, s))];
    for (const p of puzzles) {
      const cell = teachCell(p.bombs)!;
      expect(cell).not.toBeNull();
      const all = new Set(p.bombs.map((_, i) => i));
      expect(sparkWaves(p.bombs, all, cell.x, cell.y).length).toBeGreaterThan(0);
    }
  });
});
