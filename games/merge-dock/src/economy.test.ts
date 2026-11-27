import { describe, expect, it } from "vitest";
import { simulateDay, sensiblePolicy } from "./sim/bots";
import { DAYS } from "./days";
import { UPGRADES } from "./upgrades";

/**
 * Coin farming (design doc 6.4): every win on a cleared day banks coins again with no cap. These numbers show how
 * long repeating the easiest day takes to pay for every upgrade, using a 1.4 s sensible bot (the tuning bot).
 */
const REACTION = 1.4;
const SEEDS = [1, 2, 3, 4, 5];
const totalCost = UPGRADES.reduce((n, u) => n + u.levels.reduce((m, l) => m + l.cost, 0), 0);

function perDay(index: number) {
  const runs = SEEDS.map((seed) => simulateDay(DAYS[index]!, sensiblePolicy, REACTION, seed));
  const wins = runs.filter((r) => r.won);
  const coins = wins.length ? wins.reduce((n, r) => n + r.coins, 0) / wins.length : 0;
  const secs = wins.length ? wins.reduce((n, r) => n + r.time, 0) / wins.length : 0;
  return { wins: wins.length, coins, secs, perMinute: secs ? (coins / secs) * 60 : 0 };
}

describe("coin economy (bot, 1.4 s reaction)", () => {
  const rows = DAYS.map((_, i) => perDay(i));

  it("prints coins and coins per minute for each day", () => {
    const lines = rows.map((r, i) => `${DAYS[i]!.id}: ${r.coins.toFixed(0)} coins in ${r.secs.toFixed(0)} s = ${r.perMinute.toFixed(1)}/min (${r.wins}/${SEEDS.length} won)`);
    console.log(`all upgrades cost ${totalCost}\n${lines.join("\n")}`);
    const d1 = rows[0]!;
    console.log(`repeating day 1 pays for everything in ${(totalCost / d1.coins).toFixed(0)} plays, ${(totalCost / d1.perMinute).toFixed(0)} min`);
    expect(rows[0]!.wins).toBeGreaterThan(0);
  });
});

describe("coins per minute never fall as the days get harder", () => {
  const rows = DAYS.map((_, i) => perDay(i));
  it("each day pays at least 95% of the previous day's rate", () => {
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]!.perMinute, `${DAYS[i]!.id} vs ${DAYS[i - 1]!.id}`).toBeGreaterThanOrEqual(rows[i - 1]!.perMinute * 0.95);
    }
  });
  it("day 1 is no longer the best place to farm", () => {
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.perMinute).toBeGreaterThanOrEqual(rows[0]!.perMinute);
  });
});
