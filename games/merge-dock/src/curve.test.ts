import { describeRamp, rampReport } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";

/** Units of cargo a ship asks for, on average, per second of its tide: how hard the day squeezes the player. */
const pressure = DAYS.map((d) => (d.orderUnits[0] + d.orderUnits[1]) / 2 / d.tideSeconds);

// #143: the ten days must climb, not step. (Print the numbers with CURVE_REPORT=1.)
describe("Merge Dock difficulty curve (#143)", () => {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  if (env?.CURVE_REPORT) console.log(pressure.map((p, i) => `${DAYS[i]!.id} ${p.toFixed(3)}`).join("  "));

  it("pressure never falls by more than 5% from one day to the next", () => {
    for (let i = 1; i < DAYS.length; i++) expect(pressure[i]!, `${DAYS[i]!.id} vs ${DAYS[i - 1]!.id}`).toBeGreaterThanOrEqual(pressure[i - 1]! * 0.95);
  });

  it("no day is a wall: pressure grows at most 35% day to day", () => {
    for (let i = 1; i < DAYS.length; i++) expect(pressure[i]! / pressure[i - 1]!, `${DAYS[i]!.id} vs ${DAYS[i - 1]!.id}`).toBeLessThanOrEqual(1.35);
  });

  it("in windows of two days the curve climbs with no dip and no jump", () => {
    const r = rampReport(pressure, { window: 2, maxRatio: 1.15 });
    expect(r.ok, describeRamp(r)).toBe(true);
  });

  it("the last day asks at least twice as much per second as the first", () => {
    expect(pressure[DAYS.length - 1]! / pressure[0]!).toBeGreaterThanOrEqual(2);
  });
});
