import { Box, Edge } from "planck";
import { describe, expect, it } from "vitest";
import { PhysicsWorld } from "./world";
import { toMetres, toPixels } from "./units";

describe("units", () => {
  it("round-trips pixels and metres", () => {
    expect(toMetres(toPixels(3.2))).toBeCloseTo(3.2);
  });
});

describe("PhysicsWorld", () => {
  it("drops a box onto the ground (y-down) and lets it come to rest", () => {
    const pw = new PhysicsWorld();
    const ground = pw.world.createBody();
    ground.createFixture(new Edge({ x: -10, y: 5 }, { x: 10, y: 5 }));
    const box = pw.world.createDynamicBody({ x: 0, y: 0 });
    box.createFixture(new Box(0.5, 0.5), { density: 1, friction: 0.6 });

    for (let i = 0; i < 300; i++) pw.step(1 / 60);

    // Fell down (positive y) and rests on the ground at y = 5 - half height.
    expect(box.getPosition().y).toBeCloseTo(4.5, 1);
    expect(pw.bodyCount()).toBe(2);
    expect(pw.time).toBeCloseTo(5);
  });

  it("is deterministic for identical inputs", () => {
    const run = () => {
      const pw = new PhysicsWorld();
      const b = pw.world.createDynamicBody({ x: 0, y: 0 }, 0.3);
      b.createFixture(new Box(0.4, 0.2), { density: 1 });
      b.setLinearVelocity({ x: 2, y: -3 });
      for (let i = 0; i < 120; i++) pw.step(1 / 60);
      return [b.getPosition().x, b.getPosition().y, b.getAngle()];
    };
    expect(run()).toEqual(run());
  });
});
