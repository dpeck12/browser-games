import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { carelessPolicy, noMergePolicy, sensiblePolicy, simulateDay } from "./sim/bots";
import { generateOrders, tierUnits } from "./sim/dock";

/** Seconds per drag for a sensible player, and a slower one who should still win. */
const SENSIBLE_REACTION = 1.0;
const SLOW_SENSIBLE_REACTION = 1.4;
/** A careless player drags this often, at random. */
const CARELESS_REACTION = 3.0;
const CARELESS_SEEDS = [1, 2, 3, 4, 5];

describe("days (bot simulation)", () => {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  if (env?.DAY_REPORT) {
    it("prints the tuning table", () => {
      const rows = DAYS.map((day) => {
        const s = simulateDay(day, sensiblePolicy, SENSIBLE_REACTION);
        const slow = simulateDay(day, sensiblePolicy, SLOW_SENSIBLE_REACTION);
        const careless = CARELESS_SEEDS.map((seed) => simulateDay(day, carelessPolicy, CARELESS_REACTION, seed));
        return {
          day: day.id,
          won: s.won,
          secs: Math.round(s.time),
          maxFill: s.maxFill,
          minTide: Math.round(s.minTideLeft),
          slowWon: slow.won,
          slowTide: Math.round(slow.minTideLeft),
          carelessWins: careless.filter((r) => r.won).length,
          carelessWhy: careless.map((r) => r.reason ?? "won").join(","),
          noMerge: simulateDay(day, noMergePolicy, SENSIBLE_REACTION).reason,
        };
      });
      console.table(rows);
    });
  }

  it("gets harder: a 2.5 s player wins day 1 but not day 10", () => {
    expect(simulateDay(DAYS[0]!, sensiblePolicy, 2.5).won).toBe(true);
    expect(simulateDay(DAYS[DAYS.length - 1]!, sensiblePolicy, 2.5).won).toBe(false);
  });

  it("has ten days with unique ids", () => {
    expect(DAYS).toHaveLength(10);
    expect(new Set(DAYS.map((d) => d.id)).size).toBe(10);
  });

  it("orders stay within each day's limits and are the same every time", () => {
    for (const day of DAYS) {
      const orders = generateOrders(day);
      expect(orders).toEqual(generateOrders(day));
      expect(orders).toHaveLength(day.ships);
      orders.forEach((o, i) => {
        if (day.fixedOrders?.[i]) return;
        const units = o.lines.reduce((sum, l) => sum + tierUnits(l.tier) * l.count, 0);
        expect(units).toBeGreaterThanOrEqual(day.orderUnits[0]);
        expect(units).toBeLessThanOrEqual(day.orderUnits[1]);
        expect(o.lines.length).toBeLessThanOrEqual(day.maxLines);
        for (const l of o.lines) expect(l.tier).toBeLessThanOrEqual(day.maxOrderTier);
      });
    }
  });

  it("every order fits in the tide at the day's arrival rate", () => {
    for (const day of DAYS) {
      const unitsPerArrival = 1 + day.tier2Chance;
      for (const o of generateOrders(day)) {
        const units = o.lines.reduce((sum, l) => sum + tierUnits(l.tier) * l.count, 0);
        // Ignoring crates already on the dock, the order's crates must be able to arrive in time.
        expect((units / unitsPerArrival) * day.arrivalInterval).toBeLessThan(day.tideSeconds);
      }
    }
  });

  for (const day of DAYS) {
    describe(`${day.id} ${day.name}`, () => {
      it("is won by a sensible player, with room to spare", () => {
        const r = simulateDay(day, sensiblePolicy, SENSIBLE_REACTION);
        expect(r, JSON.stringify(r)).toMatchObject({ won: true });
        // Not a squeaker: some tide left on every ship and the dock never full.
        expect(r.minTideLeft).toBeGreaterThan(5);
        expect(r.maxFill).toBeLessThan(12);
      });

      it("is still won by a slower sensible player", () => {
        expect(simulateDay(day, sensiblePolicy, SLOW_SENSIBLE_REACTION).won).toBe(true);
      });

      it("is lost by a careless player (slow, random drags)", () => {
        for (const seed of CARELESS_SEEDS) {
          const r = simulateDay(day, carelessPolicy, CARELESS_REACTION, seed);
          expect(r.won, `seed ${seed}: ${JSON.stringify(r)}`).toBe(false);
        }
      });

      it("is lost by a player who never merges", () => {
        expect(simulateDay(day, noMergePolicy, SENSIBLE_REACTION).won).toBe(false);
      });
    });
  }
});
