import { describe, expect, it } from "vitest";
import { newRun } from "./sim/serpent";
import { swipeDir } from "./swipe";
import { teachDir, teachSteps } from "./teach-step";

describe("teachSteps", () => {
  it("turns at right angles towards the food", () => {
    expect(teachDir({ x: 5, y: 5 }, "right", { x: 9, y: 2 })).toBe("up");
    expect(teachDir({ x: 5, y: 5 }, "right", { x: 9, y: 8 })).toBe("down");
    expect(teachDir({ x: 5, y: 5 }, "right", { x: 9, y: 5 })).toBe("down");
    expect(teachDir({ x: 5, y: 5 }, "up", { x: 2, y: 1 })).toBe("left");
    expect(teachDir({ x: 5, y: 5 }, "down", { x: 8, y: 9 })).toBe("right");
  });

  it("is a drag that the swipe tracker would read as the same turn", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = newRun(seed);
      const step = teachSteps(run.body[0]!, run.dir, run.food)[0]!;
      expect(step.kind).toBe("drag");
      if (step.kind !== "drag") continue;
      expect(swipeDir(step.from, step.to)).toBe(teachDir(run.body[0]!, run.dir, run.food));
      expect(step.to.x).toBeGreaterThan(0);
      expect(step.to.x).toBeLessThan(1280);
      expect(step.to.y).toBeGreaterThan(130);
      expect(step.to.y).toBeLessThan(690);
    }
  });
});
