import { describe, expect, it } from "vitest";
import { move, neighbours, newState, openMoves, parseLevel, pos, undo } from "./grid";
import { replay, solve } from "./solver";

describe("Wet Paint grid", () => {
  it("parses walls, floor and the start tile", () => {
    const b = parseLevel(["S.#", "..."]);
    expect(b.w).toBe(3);
    expect(b.h).toBe(2);
    expect(b.start).toBe(0);
    expect(b.floorCount).toBe(5);
    expect(b.floor[2]).toBe(false);
  });

  it("rejects a level with no start, two starts or uneven rows", () => {
    expect(() => parseLevel(["...", "..."])).toThrow();
    expect(() => parseLevel(["S.S"])).toThrow();
    expect(() => parseLevel(["S..", ".."])).toThrow();
  });

  it("neighbours are the four adjacent floor tiles only", () => {
    const b = parseLevel(["S.#", "..."]);
    expect(neighbours(b, 1).sort()).toEqual([0, 4].sort());
  });

  it("a step paints the tile and moves you onto it", () => {
    const s = newState(parseLevel(["S.", ".."]));
    expect(move(s, 1)).toBe(true);
    expect(pos(s)).toBe(1);
    expect(s.painted[1]).toBe(true);
    expect(move(s, 0)).toBe(false);
  });

  it("you can't step on a painted tile or onto a wall", () => {
    const s = newState(parseLevel(["S#", ".."]));
    expect(openMoves(s)).toEqual([2]);
    expect(move(s, 1)).toBe(false);
  });

  it("painting every floor tile wins", () => {
    const s = newState(parseLevel(["S.", ".."]));
    move(s, 1);
    move(s, 3);
    move(s, 2);
    expect(s.status).toBe("won");
  });

  it("running out of unpainted neighbours before the end is stuck", () => {
    // Start in a corner with the rest walled off from the route.
    const s = newState(parseLevel(["S.#", "##."]));
    move(s, 1);
    expect(s.status).toBe("stuck");
  });

  it("undo unpaints the last tile and counts against you", () => {
    const s = newState(parseLevel(["S..", "..."]));
    move(s, 1);
    move(s, 2);
    expect(undo(s)).toBe(true);
    expect(pos(s)).toBe(1);
    expect(s.painted[2]).toBe(false);
    expect(s.undos).toBe(1);
  });

  it("undo can't go back past the start", () => {
    const s = newState(parseLevel(["S.", ".."]));
    expect(undo(s)).toBe(false);
  });

  it("undo gets you out of a stuck position", () => {
    const s = newState(parseLevel(["S.#", "##."]));
    move(s, 1);
    expect(s.status).toBe("stuck");
    expect(undo(s)).toBe(true);
    expect(s.status).toBe("playing");
  });

  it("the solver finds a route that wins a small board", () => {
    const b = parseLevel(["S..", "...", "..."]);
    const route = solve(b);
    expect(route).not.toBeNull();
    expect(replay(b, route!).status).toBe("won");
  });

  it("the solver says no when a board can't be fully painted", () => {
    // The start is cut off from the other floor tiles, so they can't all be painted.
    const b = parseLevel(["S#.", "##."]);
    expect(solve(b)).toBeNull();
  });
});
