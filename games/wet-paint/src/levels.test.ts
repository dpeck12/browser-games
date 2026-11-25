import { describe, expect, it } from "vitest";
import { parseLevel } from "./sim/grid";
import { replay, solve } from "./sim/solver";
import { CAMPAIGN, generateLevel } from "./levels";

describe("Wet Paint levels", () => {
  it.each(CAMPAIGN.map((l) => [l.id, l.rows] as const))("campaign level %s is solvable and the route wins", (_id, rows) => {
    const board = parseLevel([...rows]);
    const route = solve(board);
    expect(route, "no solution found").not.toBeNull();
    expect(replay(board, route!).status).toBe("won");
  });

  it("campaign levels get bigger as you go", () => {
    const sizes = CAMPAIGN.map((l) => parseLevel([...l.rows]).floorCount);
    expect(sizes[sizes.length - 1]!).toBeGreaterThanOrEqual(sizes[0]!);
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
