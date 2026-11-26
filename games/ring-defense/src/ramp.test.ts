import { describeRamp, rampReport } from "@bg/core";
import { describe, expect, it } from "vitest";
import { MAP, MAP_ENDLESS, MAP_SWITCHBACK } from "./map";
import { TUNING, groupsFor, type MapDef } from "./sim/battle";
import { waveProfile } from "./sim/bot";

/** Total enemy hit points in wave `i`, with the map's per-wave scaling: what the player has to chew through. */
function threat(map: MapDef, i: number): number {
  const scale = 1 + (map.hpPerWave ?? TUNING.hpPerWave) * i;
  return groupsFor(map, i).reduce((n, g) => n + g.count * TUNING.enemies[g.kind].hp * scale, 0);
}

const CASES: [string, MapDef, number][] = [
  ["Crossroads", MAP, 10],
  ["Switchback", MAP_SWITCHBACK, 12],
  ["Endless (first 30 waves)", MAP_ENDLESS, 30],
];

describe("Ring Keep difficulty ramp (#146)", () => {
  for (const [name, map, waves] of CASES) {
    const series = Array.from({ length: waves }, (_, i) => threat(map, i));

    it(`${name}: each wave is at least as hard as the one before and no step is a wall`, () => {
      for (let i = 1; i < waves; i++) {
        const ratio = series[i]! / series[i - 1]!;
        expect(ratio, `wave ${i + 1} vs ${i}: x${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(1);
        // The first waves are tiny, so the first steps may double; from wave 5 on, at most x1.7.
        expect(ratio, `wave ${i + 1} vs ${i}: x${ratio.toFixed(2)}`).toBeLessThanOrEqual(i < 4 ? 2.1 : 1.7);
      }
    });

    it(`${name}: the curve of log2(total enemy HP) climbs in windows of 5 without a dip or a jump`, () => {
      const r = rampReport(series.map((x) => Math.log2(x)), { window: 5, maxRatio: 1.35 });
      expect(r.ok, describeRamp(r)).toBe(true);
    });
  }

  it("a novice (looks twice a second, turns at half speed, no upgrades) clears the 5-wave quick run untouched, then starts to leak", () => {
    for (const [name, map] of CASES.slice(0, 2) as [string, MapDef][]) {
      const p = waveProfile(map, 12, "novice");
      expect(p.keepLost.slice(0, 5).every((k) => k === 0), `${name} novice ${p.keepLost.join(",")}`).toBe(true);
      expect(p.won, `${name} novice should not breeze it`).toBe(false);
      // No single wave takes more than 60% of the keep from a novice: they lose it over a few waves, not at once.
      expect(Math.max(...p.keepLost), `${name} novice ${p.keepLost.join(",")}`).toBeLessThanOrEqual(0.6 * TUNING.keepHp);
    }
  });

  it("an expert (the bot) wins both authored maps with keep to spare", () => {
    for (const [name, map] of CASES.slice(0, 2) as [string, MapDef][]) {
      const p = waveProfile(map, 12, "expert");
      expect(p.won, name).toBe(true);
      const left = TUNING.keepHp - p.keepLost.reduce((a, b) => a + b, 0);
      expect(left, `${name} keep left ${left}`).toBeGreaterThanOrEqual(5);
    }
  });
});
