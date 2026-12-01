import { describe, expect, it } from "vitest";
import { newColony } from "./sim/economy";
import { simulate, type CrewPolicy } from "./sim/player";

/**
 * Crew is meant to be a decision, not a free multiplier: the best way to staff the lines should depend on how the
 * player plays. Three simulated players (tapping 3, 1 and 0.3 times a second, noticing more or fewer events) each play
 * rock 1 with every fixed policy. Same idea as the doctrine test: no option wins for everyone.
 */
const PLAYERS = [
  { name: "tapper (3 taps/s)", tapsPerSecond: 3, attention: 1 },
  { name: "casual (1 tap/s)", tapsPerSecond: 1, attention: 0.7 },
  { name: "hands-off (0.3 taps/s)", tapsPerSecond: 0.3, attention: 0.4 },
];
const POLICIES: CrewPolicy[] = ["none", "ore", "tap", "metal", "cost", "spread", "chase"];
const SEEDS = [1, 2, 3, 4];

const minutes = (tapsPerSecond: number, attention: number, crew: CrewPolicy): number => {
  let sum = 0;
  for (const seed of SEEDS) sum += simulate(newColony(), { tapsPerSecond, upgrades: true, events: { attention, seed }, crew }).launchAt;
  return sum / SEEDS.length / 60;
};

describe("crew balance (rock 1, simulated players, mean of 4 event seeds)", () => {
  const table = PLAYERS.map((p) => Object.fromEntries(POLICIES.map((c) => [c, minutes(p.tapsPerSecond, p.attention, c)])) as Record<CrewPolicy, number>);
  const best = (row: Record<CrewPolicy, number>) => POLICIES.filter((c) => c !== "none").reduce((a, b) => (row[b] < row[a] ? b : a));

  it("every way of staffing the lines beats leaving crew idle, for every player", () => {
    table.forEach((row, i) => {
      for (const c of POLICIES) if (c !== "none") expect(row[c], `${PLAYERS[i]!.name} with ${c}`).toBeLessThan(row.none);
    });
  });

  it("no single way of staffing is the fastest for all three players", () => {
    const winners = new Set(table.map(best));
    expect(winners.size).toBeGreaterThan(1);
  });

  it("staffing a single line forever is not always right: spreading beats at least one single-line policy for the casual player", () => {
    const casual = table[1]!;
    expect(casual.spread).toBeLessThan(Math.max(casual.ore, casual.tap, casual.metal, casual.cost));
  });

  it("crew speeds up the first rock a lot but does not run away (the best policy is at least 35% of the idle time)", () => {
    table.forEach((row, i) => {
      expect(row[best(row)] / row.none, PLAYERS[i]!.name).toBeGreaterThan(0.35);
    });
  });
});
