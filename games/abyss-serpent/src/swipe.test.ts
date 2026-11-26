import { describe, expect, it } from "vitest";
import { SwipeTracker, swipeDir } from "./swipe";

describe("swipes", () => {
  it("picks the dominant axis and ignores tiny drags", () => {
    expect(swipeDir({ x: 0, y: 0 }, { x: 5, y: 5 })).toBeNull();
    expect(swipeDir({ x: 0, y: 0 }, { x: 40, y: 10 })).toBe("right");
    expect(swipeDir({ x: 0, y: 0 }, { x: -40, y: 10 })).toBe("left");
    expect(swipeDir({ x: 0, y: 0 }, { x: 5, y: -40 })).toBe("up");
    expect(swipeDir({ x: 0, y: 0 }, { x: 5, y: 40 })).toBe("down");
  });

  it("turns while the finger is still down, once per swipe", () => {
    const t = new SwipeTracker();
    expect(t.update(true, true, false, { x: 100, y: 100 })).toBeNull();
    expect(t.update(false, true, false, { x: 110, y: 100 })).toBeNull();
    expect(t.update(false, true, false, { x: 140, y: 100 })).toBe("right");
    // Still dragging the same way: no second turn until it moves again.
    expect(t.update(false, true, false, { x: 150, y: 100 })).toBeNull();
    // Re-armed from the new point: a downward drag turns again.
    expect(t.update(false, true, false, { x: 150, y: 140 })).toBe("down");
    // Releasing right after fires nothing extra.
    expect(t.update(false, false, true, { x: 150, y: 142 })).toBeNull();
    expect(t.update(false, false, false, { x: 150, y: 142 })).toBeNull();
  });

  it("ignores a finger that pressed a button until it lifts, then swipes normally", () => {
    const t = new SwipeTracker();
    t.ignoreCurrent();
    expect(t.update(true, true, false, { x: 0, y: 0 })).toBeNull();
    expect(t.update(false, true, false, { x: 80, y: 0 })).toBeNull();
    expect(t.update(false, false, true, { x: 160, y: 0 })).toBeNull();
    expect(t.update(true, true, false, { x: 0, y: 0 })).toBeNull();
    expect(t.update(false, true, false, { x: 60, y: 0 })).toBe("right");
  });

  it("a tap on a button that lifts in the same frame does not leave the tracker ignoring", () => {
    const t = new SwipeTracker();
    t.ignoreCurrent();
    expect(t.update(true, false, true, { x: 0, y: 0 })).toBeNull();
    expect(t.update(true, true, false, { x: 0, y: 0 })).toBeNull();
    expect(t.update(false, true, false, { x: 60, y: 0 })).toBe("right");
  });

  it("a flick that ends in the frame it is read still turns on release", () => {
    const t = new SwipeTracker();
    expect(t.update(true, true, false, { x: 0, y: 0 })).toBeNull();
    expect(t.update(false, false, true, { x: 0, y: -50 })).toBe("up");
  });
});
