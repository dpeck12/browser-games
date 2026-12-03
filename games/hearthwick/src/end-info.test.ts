import { describe, expect, it } from "vitest";
import { CLOSE_MOVES, missInfo } from "./end-info";
import { LEVELS } from "./levels";
import { newLevel } from "./sim/board";

/** A level's state as if `moves` moves were spent and `progress` made on each goal. */
function after(levelId: number, moves: number, progress: number[]) {
  const s = newLevel(LEVELS[levelId - 1]!);
  s.stats.moves = moves;
  s.progress = progress;
  s.movesLeft = 0;
  s.status = "lost";
  return s;
}

describe("how close a lost level was", () => {
  it("names what was short and about how many more moves it needed, when close", () => {
    // Level 1 asks for 36; 30 in 22 moves is 1.36 a move, so 6 short is 5 moves.
    const m = missInfo(after(1, 22, [30]));
    expect(m.line).toBe("So close: 6 Wool short");
    expect(m.movesShort).toBe(5);
    expect(m.movesLine).toBe("About 5 more moves would do it");
    expect(m.bar.label).toBe("83% of the goal");
    expect(m.bar.fraction).toBeCloseTo(30 / 36);
  });

  it("says one move in the singular", () => {
    const m = missInfo(after(1, 22, [35]));
    expect(m.movesLine).toBe("About 1 more move would do it");
  });

  it("does not claim a near miss when it was far, and still shows the bar", () => {
    const m = missInfo(after(1, 22, [10]));
    expect(m.movesShort).toBeGreaterThan(CLOSE_MOVES);
    expect(m.line.startsWith("Not quite")).toBe(true);
    expect(m.movesLine).toBe("");
    expect(m.bar.label).toBe("27% of the goal");
  });

  it("reads thaw and lantern goals in their own words, and joins two goals", () => {
    const thaw = missInfo(after(7, 16, [9]));
    expect(thaw.line).toContain("frost to go");
    const lantern = missInfo(after(17, 31, [2]));
    expect(lantern.line).toContain("1 lantern still up");
    const two = missInfo(after(25, 21, [8, 3]));
    expect(two.line).toContain(" and ");
    expect(two.line).toContain("Wool short");
  });

  it("a goal with no progress is never called close", () => {
    expect(missInfo(after(1, 22, [0])).movesShort).toBe(99);
  });
});
