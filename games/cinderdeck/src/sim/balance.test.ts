import { rateAudit, simulate, type RunResult } from "@bg/core/sim-harness";
import { describe, expect, it } from "vitest";
import { botAdapter, greedy, randomBot, type Bot } from "./bots";
import type { DeckId } from "./cards";
import { zoneOf } from "./enemies";

/**
 * The pass lines of the design doc, section 6.3, measured over 500 seeded runs on Heat 0. The bots read only what a
 * player can see. These numbers are the balance contract: if a card or enemy changes, this file says whether the
 * game is still within its lines.
 */
const SEEDS = Array.from({ length: 500 }, (_, i) => i + 1);

function play(bot: (seed: number) => Bot, deckId: DeckId): { runs: RunResult[]; fights: number[]; winRate: number; median: number; mean: number } {
  const rep = simulate(botAdapter({ bot, deckId }), SEEDS, { maxSteps: 5000, stallSteps: 400 });
  expect(rep.softLocks).toEqual([]);
  const fights = rep.runs.map((r) => r.summary.fights as number).sort((a, b) => a - b);
  const wins = rep.runs.filter((r) => r.summary.won).length;
  return { runs: rep.runs, fights, winRate: wins / SEEDS.length, median: fights[Math.floor(fights.length / 2)]!, mean: fights.reduce((a, b) => a + b, 0) / fights.length };
}

const random = play(randomBot, "cinder");
const greedyBy = { cinder: play(() => greedy, "cinder"), ward: play(() => greedy, "ward"), spark: play(() => greedy, "spark") };

describe("pass lines (500 seeded runs, Heat 0)", () => {
  it("random bot wins 3% or less", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.03);
  });

  it("random bot reaches fight 3 or later in the median run", () => {
    expect(random.median).toBeGreaterThanOrEqual(3);
  });

  it("greedy bot wins 20 to 40% on the Cinder starter deck", () => {
    expect(greedyBy.cinder.winRate).toBeGreaterThanOrEqual(0.2);
    expect(greedyBy.cinder.winRate).toBeLessThanOrEqual(0.4);
  });

  it("greedy beats random by at least 1.5 fights per run, on every deck", () => {
    for (const d of ["cinder", "ward", "spark"] as const) expect(greedyBy[d].mean - random.mean).toBeGreaterThanOrEqual(1.5);
  });

  it("the three starter decks' greedy win rates are within 15 points of each other", () => {
    const rates = Object.values(greedyBy).map((g) => g.winRate);
    expect(Math.max(...rates) - Math.min(...rates)).toBeLessThanOrEqual(0.15);
  });

  it("every fight is accepted: the greedy clear rate sits in its zone's band", () => {
    const entered = [0, 0, 0, 0];
    const cleared = [0, 0, 0, 0];
    for (const g of Object.values(greedyBy)) {
      for (const r of g.runs) {
        const reached = r.summary.fights as number;
        const won = r.summary.won as boolean;
        for (let f = 1; f <= reached; f++) {
          const z = zoneOf(f);
          entered[z]!++;
          if (f < reached || won) cleared[z]!++;
        }
      }
    }
    const rate = (z: number): number => cleared[z]! / entered[z]!;
    // Bands: Cellar 90 to 100%, Foundry 80 to 95%, Belfry 70 to 90%.
    expect(rate(1)).toBeGreaterThanOrEqual(0.9);
    expect(rate(2)).toBeGreaterThanOrEqual(0.8);
    expect(rate(2)).toBeLessThanOrEqual(0.95);
    expect(rate(3)).toBeGreaterThanOrEqual(0.7);
    expect(rate(3)).toBeLessThanOrEqual(0.9);
  });

  it("no run needs more than 400 actions between fights won (soft-lock guard)", () => {
    const rep = simulate(botAdapter({ bot: randomBot }), SEEDS.slice(0, 100), { maxSteps: 5000, stallSteps: 400 });
    expect(rep.softLocks).toEqual([]);
  });
});

describe("refresh-rate audit", () => {
  it("the sim has no timers: the same run at 60, 144 and 240 Hz", () => {
    expect(rateAudit(botAdapter({ bot: () => greedy }), [1, 2, 3], { step: 1 / 60 })).toEqual([]);
  });
});
