import { describe, expect, it } from "vitest";
import { endGoal } from "./goal";
import { loadProgress } from "./progress";
import { ITEMS } from "./shop";
import { SafeStorage } from "@bg/core";

const fresh = () => loadProgress(new SafeStorage("t", null));

describe("end-of-run goal", () => {
  it("points at the cheapest item not owned, with progress from the stardust balance", () => {
    const p = fresh();
    const g = endGoal(p)!;
    expect(g).not.toBeNull();
    expect(g.fraction).toBeGreaterThanOrEqual(0);
    expect(g.fraction).toBeLessThanOrEqual(1);
    expect(g.label).toMatch(/^Next: .+ ◆ \d+ \/ \d+$/);
  });

  it("is full when the player can already afford it", () => {
    const p = fresh();
    p.stardust = 1_000_000;
    expect(endGoal(p)!.fraction).toBe(1);
  });

  it("is null when every item is owned", () => {
    const p = fresh();
    p.stardust = 1_000_000;
    for (const i of ITEMS) if (!p.owned.includes(i.id)) p.owned.push(i.id);
    expect(endGoal(p)).toBeNull();
  });
});
