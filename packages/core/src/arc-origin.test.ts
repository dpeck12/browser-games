import { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";

/**
 * Pixi's `arc` has no start point of its own. Drawn after another shape on the same Graphics it is joined to the
 * origin (0, 0), which showed as a stray line from the top-left corner (Merge Dock padlocks, the mute button, #175).
 * Always `moveTo` the arc's first point. `scripts/check-conventions.mjs` enforces that in source; this test pins the
 * Pixi behaviour the rule exists for, so a Pixi upgrade that changes it shows up here.
 */
const arcBounds = (g: Graphics) => g.getLocalBounds();

describe("arc and the origin", () => {
  it("is joined to the origin when drawn after another shape without a moveTo", () => {
    const g = new Graphics().circle(500, 500, 30).fill(0xffffff).arc(500, 500, 20, 0, 1).stroke({ color: 0xffffff, width: 3 });
    expect(arcBounds(g).minX).toBeLessThan(10);
  });

  it("stays at its own position after a moveTo to its start", () => {
    const g = new Graphics().circle(500, 500, 30).fill(0xffffff).moveTo(520, 500).arc(500, 500, 20, 0, 1).stroke({ color: 0xffffff, width: 3 });
    expect(arcBounds(g).minX).toBeGreaterThan(400);
    expect(arcBounds(g).minY).toBeGreaterThan(400);
  });
});
