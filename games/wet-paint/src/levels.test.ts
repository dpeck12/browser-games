import { describe, expect, it } from "vitest";
import { parseLevel } from "./sim/grid";
import { replay, solve } from "./sim/solver";
import { CAMPAIGN, generateLevel, MIN_FLOOR, MIN_WALLS } from "./levels";

describe("Wet Paint levels", () => {
  it.each(CAMPAIGN.map((l) => [l.id, l.rows] as const))("campaign level %s is solvable and the route wins", (_id, rows) => {
    const board = parseLevel([...rows]);
    const route = solve(board);
    expect(route, "no solution found").not.toBeNull();
    expect(replay(board, route!).status).toBe("won");
  });

  it("campaign levels stay in the intended size range and ramp up", () => {
    const boards = CAMPAIGN.map((l) => parseLevel([...l.rows]));
    for (const b of boards) {
      expect(b.floorCount).toBeGreaterThanOrEqual(10);
      expect(b.floorCount).toBeLessThanOrEqual(36);
      expect(b.w).toBeGreaterThanOrEqual(4);
      expect(b.w).toBeLessThanOrEqual(6);
      expect(b.h).toBeGreaterThanOrEqual(4);
      expect(b.h).toBeLessThanOrEqual(6);
      expect(solve(b)).not.toBeNull();
    }
    const half = boards.length / 2;
    const avg = (xs: number[]) => xs.reduce((a, c) => a + c, 0) / xs.length;
    const counts = boards.map((b) => b.floorCount);
    expect(avg(counts.slice(half))).toBeGreaterThan(avg(counts.slice(0, half)));
  });

  it("many seeds give solvable, non-trivial levels within the time bound", () => {
    let worst = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const t0 = performance.now();
      const level = generateLevel(seed);
      worst = Math.max(worst, performance.now() - t0);
      const board = parseLevel([...level.rows]);
      expect(solve(board), `seed ${seed} unsolvable`).not.toBeNull();
      expect(board.floorCount).toBeGreaterThanOrEqual(MIN_FLOOR);
      expect(board.w * board.h - board.floorCount).toBeGreaterThanOrEqual(MIN_WALLS);
    }
    // Generous bound (CI machines vary); the real target is well under 100 ms.
    expect(worst).toBeLessThan(100);
  });

  it("generated levels are deterministic and solvable", () => {
    for (const seed of [1, 2, 3, 42]) {
      const a = generateLevel(seed);
      const b = generateLevel(seed);
      expect(a).toEqual(b);
      const board = parseLevel([...a.rows]);
      expect(solve(board, 100_000)).not.toBeNull();
    }
  });
});
