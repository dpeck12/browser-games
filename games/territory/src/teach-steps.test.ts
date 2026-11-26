import { describe, expect, it } from "vitest";
import { MAPS } from "./sim/maps";
import { teachSteps } from "./teach-steps";

describe("teachSteps", () => {
  it("map 1 drags from the player's island to the nearest linked neutral island, shifted by the view offset", () => {
    const [s] = teachSteps(MAPS[0]!, 40);
    expect(s).toMatchObject({ kind: "drag", from: { x: 260, y: 400 }, to: { x: 470, y: 300 } });
  });

  it("every map gives a drag that ends on a neutral island bridged to the start", () => {
    for (const m of MAPS) {
      const steps = teachSteps(m, 0);
      expect(steps).toHaveLength(1);
      const s = steps[0]! as Extract<(typeof steps)[number], { kind: "drag" }>;
      const start = m.towns.findIndex((t) => t.x === s.from.x && t.y === s.from.y && t.owner === 0);
      const end = m.towns.findIndex((t) => t.x === s.to.x && t.y === s.to.y && t.owner === -1);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(end).toBeGreaterThanOrEqual(0);
      expect(m.bridges.some(([a, b]) => (a === start && b === end) || (a === end && b === start))).toBe(true);
    }
  });

  it("returns nothing when there is no player island or no neutral neighbour", () => {
    expect(teachSteps({ id: "x", name: "x", towns: [{ x: 1, y: 1, owner: 1, troops: 1, size: 1 }], bridges: [] }, 0)).toEqual([]);
    expect(teachSteps({ id: "x", name: "x", towns: [{ x: 1, y: 1, owner: 0, troops: 1, size: 1 }], bridges: [] }, 0)).toEqual([]);
  });
});
