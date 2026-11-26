import { describe, expect, it } from "vitest";
import { toPixels } from "@bg/physics";
import { DROP_Y, JAR_W, RADII } from "./jar";
import { TEACH_JAR_TOP, teachDragStep } from "./teach";

describe("first-drop teach step", () => {
  it("sweeps left to right inside the jar, on one row", () => {
    const s = teachDragStep(440, 0);
    if (s.kind !== "drag") throw new Error("expected drag");
    expect(s.from.x).toBeGreaterThan(440);
    expect(s.to.x).toBeLessThan(440 + toPixels(JAR_W));
    expect(s.to.x).toBeGreaterThan(s.from.x);
    expect(s.to.y).toBe(s.from.y);
    expect(s.label).toBe("Drag to aim, release to drop");
  });

  it("keeps the hand and the caption below the dropper for every starting tier", () => {
    for (let tier = 0; tier < RADII.length; tier++) {
      const s = teachDragStep(440, tier);
      if (s.kind !== "drag") throw new Error("expected drag");
      const dropperBottom = TEACH_JAR_TOP + toPixels(DROP_Y) + toPixels(RADII[tier]!);
      expect(s.from.y - 110 - 17).toBeGreaterThan(dropperBottom);
    }
  });
});
