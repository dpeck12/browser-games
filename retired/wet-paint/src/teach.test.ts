import { describe, expect, it } from "vitest";
import { CAMPAIGN } from "./levels";
import { parseLevel } from "./sim/grid";
import { solve } from "./sim/solver";
import { boardLayout, firstMoveSteps, shouldTeach, tileCenter } from "./teach";

describe("Wet Paint first-move teach", () => {
  it("only teaches on the first level of an untaught save", () => {
    expect(shouldTeach(0, false)).toBe(true);
    expect(shouldTeach(0, true)).toBe(false);
    expect(shouldTeach(1, false)).toBe(false);
  });

  it("level 1 gives one drag from the start tile to the solver's second tile", () => {
    const rows = CAMPAIGN[0]!.rows;
    const board = parseLevel([...rows]);
    const route = solve(board)!;
    const steps = firstMoveSteps(rows);
    expect(steps).toHaveLength(1);
    const step = steps[0]!;
    expect(step.kind).toBe("drag");
    if (step.kind !== "drag") return;
    expect(step.from).toEqual(tileCenter(route[0]!, board.w, board.h));
    expect(step.to).toEqual(tileCenter(route[1]!, board.w, board.h));
    // The target is one tile (not zero, not diagonal) from the start.
    const d = Math.hypot(step.to.x - step.from.x, step.to.y - step.from.y);
    expect(d).toBe(boardLayout(board.w, board.h).size);
  });

  it("tile centres sit inside the field", () => {
    const board = parseLevel([...CAMPAIGN[0]!.rows]);
    for (let i = 0; i < board.w * board.h; i++) {
      const c = tileCenter(i, board.w, board.h);
      expect(c.x).toBeGreaterThan(0);
      expect(c.x).toBeLessThan(1280);
      expect(c.y).toBeGreaterThan(150);
      expect(c.y).toBeLessThan(630);
    }
  });
});
