import { describe, expect, it } from "vitest";
import { endGoal } from "./goal";
import { UPGRADES } from "./sim/economy";

const none = () => UPGRADES.map(() => 0);

describe("launch-screen goal", () => {
  it("points at the cheapest upgrade not bought, with progress from metal", () => {
    const g = endGoal({ metal: 80, upgrades: none() })!;
    expect(g.label).toContain(`80 / ${UPGRADES[0]!.cost} metal`);
    expect(g.fraction).toBeCloseTo(80 / UPGRADES[0]!.cost, 5);
  });

  it("skips bought upgrades", () => {
    const up = none();
    up[0] = 1;
    const g = endGoal({ metal: 0, upgrades: up })!;
    expect(g.label).toContain(UPGRADES[1]!.name);
  });

  it("is full and says ready when affordable", () => {
    const g = endGoal({ metal: 1_000_000, upgrades: none() })!;
    expect(g.fraction).toBe(1);
    expect(g.label).toMatch(/^Ready to buy/);
  });

  it("is null when everything is bought", () => {
    expect(endGoal({ metal: 5, upgrades: UPGRADES.map(() => 1) })).toBeNull();
  });
});
