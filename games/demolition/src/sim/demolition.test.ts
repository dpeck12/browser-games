import { describe, expect, it } from "vitest";
import { LEVELS } from "../levels";
import { solve } from "./solver";
import { Demolition, simulate } from "./world";

describe("levels", () => {
  it("has 12 levels with unique ids", () => {
    expect(LEVELS).toHaveLength(12);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(12);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s stands still until a charge goes off", (_id, lv) => {
    const d = new Demolition(lv);
    const start = d.blocks.map((b) => ({ ...b.body.getPosition() }));
    for (let i = 0; i < 300; i++) d.step();
    d.blocks.forEach((b, i) => {
      const p = b.body.getPosition();
      expect(Math.hypot(p.x - start[i]!.x, p.y - start[i]!.y)).toBeLessThan(0.1);
    });
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s can be cleared within its charges", (_id, lv) => {
    const s = solve(lv);
    expect(s, `${lv.id} unsolvable`).not.toBeNull();
    expect(s!.charges.length).toBeLessThanOrEqual(lv.charges);
    expect(s!.result.cleared).toBe(true);
  });
});

describe("simulation", () => {
  const lv = LEVELS[0]!;

  it("is deterministic", () => {
    const c = [{ x: 9.6, y: 9.5 }];
    expect(simulate(lv, c)).toEqual(simulate(lv, c));
  });

  it("does nothing with no charges", () => {
    const r = simulate(lv, []);
    expect(r.cleared).toBe(false);
    expect(r.stars).toBe(0);
  });

  it("awards a spare-charge star only when charges are left over", () => {
    const s = solve(lv)!;
    expect(s.charges.length).toBeLessThan(lv.charges);
    expect(s.result.stars).toBeGreaterThanOrEqual(2);
  });
});
