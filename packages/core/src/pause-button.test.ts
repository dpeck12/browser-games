import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";
import { PauseButton } from "./pause-button";

describe("PauseButton", () => {
  it("hit-tests its square once placed", () => {
    const b = new PauseButton();
    b.place(1000, 12);
    expect(b.contains({ x: 1044, y: 56 })).toBe(true);
    expect(b.contains({ x: 999, y: 56 })).toBe(false);
    expect(b.contains({ x: 1044, y: 101 })).toBe(false);
  });

  it("is at least a comfortable tap target (88 design px)", () => {
    const b = new PauseButton();
    b.place(0, 0);
    expect(b.bounds.w).toBeGreaterThanOrEqual(88);
    expect(b.bounds.h).toBeGreaterThanOrEqual(88);
  });

  it("ignores taps while it or a parent is hidden", () => {
    const hud = new Container();
    const b = new PauseButton();
    hud.addChild(b.root);
    b.place(100, 100);
    expect(b.contains({ x: 120, y: 120 })).toBe(true);
    b.root.visible = false;
    expect(b.contains({ x: 120, y: 120 })).toBe(false);
    b.root.visible = true;
    hud.visible = false;
    expect(b.contains({ x: 120, y: 120 })).toBe(false);
  });

  it("draws only inside its own square", () => {
    const b = new PauseButton();
    b.place(1000, 400);
    const box = b.root.getLocalBounds();
    expect(box.minX).toBeGreaterThanOrEqual(999);
    expect(box.minY).toBeGreaterThanOrEqual(399);
    expect(box.maxX).toBeLessThanOrEqual(1089);
    expect(box.maxY).toBeLessThanOrEqual(489);
  });
});
