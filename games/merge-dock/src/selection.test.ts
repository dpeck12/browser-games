import { describe, expect, it } from "vitest";
import { afterFailedAct, dirOfKey, isTap, moveCursor, resolveTap, startCursor, TAP_SLOP, type Act } from "./selection";

const pickable = new Set([1, 2, 5]);
const canPick = (s: number): boolean => pickable.has(s);

describe("resolveTap", () => {
  it("selects a crate that can be picked up", () => {
    expect(resolveTap(null, { kind: "slot", slot: 1 }, canPick)).toEqual({ selected: 1, act: null });
  });

  it("ignores an empty slot, fogged crate, ship and empty water when nothing is selected", () => {
    expect(resolveTap(null, { kind: "slot", slot: 0 }, canPick)).toEqual({ selected: null, act: null });
    expect(resolveTap(null, { kind: "ship" }, canPick)).toEqual({ selected: null, act: null });
    expect(resolveTap(null, { kind: "none" }, canPick)).toEqual({ selected: null, act: null });
  });

  it("deselects on the same crate and on empty water", () => {
    expect(resolveTap(1, { kind: "slot", slot: 1 }, canPick)).toEqual({ selected: null, act: null });
    expect(resolveTap(1, { kind: "none" }, canPick)).toEqual({ selected: null, act: null });
  });

  it("asks for a merge or move when another slot is tapped, filled or empty", () => {
    expect(resolveTap(1, { kind: "slot", slot: 2 }, canPick)).toEqual({ selected: null, act: { from: 1, to: { kind: "slot", slot: 2 } } });
    expect(resolveTap(1, { kind: "slot", slot: 7 }, canPick)).toEqual({ selected: null, act: { from: 1, to: { kind: "slot", slot: 7 } } });
  });

  it("asks for a delivery when the ship is tapped", () => {
    expect(resolveTap(1, { kind: "ship" }, canPick)).toEqual({ selected: null, act: { from: 1, to: { kind: "ship" } } });
  });

  it("asks for a discard when the overboard pad is tapped, and ignores it with nothing selected", () => {
    expect(resolveTap(1, { kind: "discard" }, canPick)).toEqual({ selected: null, act: { from: 1, to: { kind: "discard" } } });
    expect(resolveTap(null, { kind: "discard" }, canPick)).toEqual({ selected: null, act: null });
  });
});

describe("afterFailedAct", () => {
  it("moves the selection to a pickable crate that was tapped", () => {
    const act: Act = { from: 1, to: { kind: "slot", slot: 2 } };
    expect(afterFailedAct(act, canPick)).toBe(2);
  });

  it("deselects when the tapped slot cannot be picked up", () => {
    expect(afterFailedAct({ from: 1, to: { kind: "slot", slot: 7 } }, canPick)).toBeNull();
  });

  it("keeps the crate selected after a refused delivery or discard", () => {
    expect(afterFailedAct({ from: 1, to: { kind: "ship" } }, canPick)).toBe(1);
    expect(afterFailedAct({ from: 1, to: { kind: "discard" } }, canPick)).toBe(1);
  });
});

describe("isTap", () => {
  it("is a tap within the slop and a drag beyond it", () => {
    expect(isTap(0, 0)).toBe(true);
    expect(isTap(TAP_SLOP, 0)).toBe(true);
    expect(isTap(TAP_SLOP, 1)).toBe(false);
    expect(isTap(20, 20)).toBe(false);
  });
});

describe("moveCursor", () => {
  // 4 x 3 grid, slot 5 blocked.
  const open = (s: number): boolean => s !== 5;
  it("steps by one and by a row", () => {
    expect(moveCursor(0, "right", 4, 3, open)).toBe(1);
    expect(moveCursor(0, "down", 4, 3, open)).toBe(4);
    expect(moveCursor(7, "left", 4, 3, open)).toBe(6);
  });

  it("skips a blocked slot", () => {
    expect(moveCursor(4, "right", 4, 3, open)).toBe(6);
    expect(moveCursor(6, "left", 4, 3, open)).toBe(4);
    expect(moveCursor(1, "down", 4, 3, open)).toBe(9);
  });

  it("stays put at an edge and does not wrap", () => {
    expect(moveCursor(0, "left", 4, 3, open)).toBe(0);
    expect(moveCursor(3, "right", 4, 3, open)).toBe(3);
    expect(moveCursor(0, "up", 4, 3, open)).toBe(0);
    expect(moveCursor(11, "down", 4, 3, open)).toBe(11);
  });

  it("stays put when every slot beyond is blocked", () => {
    expect(moveCursor(4, "right", 4, 3, (s) => s <= 4)).toBe(4);
  });
});

describe("startCursor", () => {
  it("starts on the first pickable crate, else the first open slot, else 0", () => {
    expect(startCursor(12, canPick, () => true)).toBe(1);
    expect(startCursor(12, () => false, (s) => s >= 3)).toBe(3);
    expect(startCursor(12, () => false, () => false)).toBe(0);
  });
});

describe("dirOfKey", () => {
  it("maps arrow keys and nothing else", () => {
    expect(dirOfKey("ArrowLeft")).toBe("left");
    expect(dirOfKey("ArrowRight")).toBe("right");
    expect(dirOfKey("ArrowUp")).toBe("up");
    expect(dirOfKey("ArrowDown")).toBe("down");
    expect(dirOfKey("KeyW")).toBeNull();
  });
});
