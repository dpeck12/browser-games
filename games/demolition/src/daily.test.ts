import { describe, expect, it } from "vitest";
import { DAILY_SEEDS, dailyLevel, dailySeedFor, dayNumber, generateDaily } from "./daily";
import { Demolition } from "./sim/world";
import { solve } from "./sim/solver";

describe("daily job generator", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    expect(generateDaily(7)).toEqual(generateDaily(7));
    const names = new Set(DAILY_SEEDS.map((s) => JSON.stringify(generateDaily(s).blocks)));
    expect(names.size).toBeGreaterThan(DAILY_SEEDS.length / 2);
  });

  it("the pool has enough seeds for a month without a repeat, and no duplicates", () => {
    expect(DAILY_SEEDS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(DAILY_SEEDS).size).toBe(DAILY_SEEDS.length);
  });

  it("walks the pool by calendar day: same board all day, a new one the next day, a full cycle before a repeat", () => {
    expect(dailyLevel("2026-12-01")).toEqual(dailyLevel("2026-12-01"));
    expect(dailySeedFor("2026-12-02")).not.toBe(dailySeedFor("2026-12-01"));
    expect(dayNumber("2026-12-01") - dayNumber("2026-11-30")).toBe(1);
    expect(dayNumber("2027-03-01") - dayNumber("2027-02-28")).toBe(1);
    const cycle = new Set<number>();
    let day = dayNumber("2026-12-01");
    for (let i = 0; i < DAILY_SEEDS.length; i++, day++) {
      const key = new Date(day * 86_400_000).toISOString().slice(0, 10);
      cycle.add(dailySeedFor(key));
    }
    expect(cycle.size).toBe(DAILY_SEEDS.length);
  });

  it("every board has its target to the right of the tower and the cottage to the left, and more than 4 blocks", () => {
    for (const s of DAILY_SEEDS) {
      const lv = generateDaily(s);
      const right = Math.max(...lv.blocks.map((b) => b.x + b.w / 2));
      const left = Math.min(...lv.blocks.map((b) => b.x - b.w / 2));
      expect(lv.target.x0, `seed ${s}`).toBeGreaterThan(right);
      expect(lv.cottage.x + lv.cottage.w / 2, `seed ${s}`).toBeLessThan(left);
      expect(lv.blocks.length, `seed ${s}`).toBeGreaterThan(4);
      expect(lv.charges).toBeGreaterThanOrEqual(2);
    }
  });

  it("every pool board stands still until a charge goes off", () => {
    for (const s of DAILY_SEEDS) {
      const d = new Demolition(generateDaily(s));
      const start = d.blocks.map((b) => ({ ...b.body.getPosition() }));
      for (let i = 0; i < 200; i++) d.step();
      d.blocks.forEach((b, i) => {
        const p = b.body.getPosition();
        expect(Math.hypot(p.x - start[i]!.x, p.y - start[i]!.y), `seed ${s}`).toBeLessThan(0.1);
      });
    }
  }, 120_000);

  it("every pool board can be cleared within its charges (proved by the solver)", () => {
    for (const s of DAILY_SEEDS) {
      const lv = generateDaily(s);
      const sol = solve(lv);
      expect(sol, `seed ${s} unsolvable`).not.toBeNull();
      expect(sol!.charges.length, `seed ${s}`).toBeLessThanOrEqual(lv.charges);
      expect(sol!.result.cleared, `seed ${s}`).toBe(true);
    }
  }, 600_000);
});
