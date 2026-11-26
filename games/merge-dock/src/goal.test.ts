import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { endGoal } from "./goal";
import { loadProgress } from "./progress";
import { UPGRADES } from "./upgrades";

const fresh = () => loadProgress(new SafeStorage("t", null));

describe("day-end goal", () => {
  it("points at the cheapest upgrade with progress from the coin balance", () => {
    const p = fresh();
    const cheapest = Math.min(...UPGRADES.map((u) => u.levels[0]!.cost));
    p.coins = Math.floor(cheapest / 2);
    const g = endGoal(p)!;
    expect(g.label).toContain(`/ ${cheapest} coins`);
    expect(g.fraction).toBeCloseTo(Math.floor(cheapest / 2) / cheapest, 5);
  });

  it("is full and says ready when affordable", () => {
    const p = fresh();
    p.coins = 100000;
    const g = endGoal(p)!;
    expect(g.fraction).toBe(1);
    expect(g.label).toMatch(/^Ready to buy/);
  });

  it("is null when everything is maxed", () => {
    const p = fresh();
    for (const u of UPGRADES) p.upgrades[u.id] = u.levels.length;
    expect(endGoal(p)).toBeNull();
  });
});
