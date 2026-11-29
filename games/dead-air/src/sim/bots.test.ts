import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { BANK } from "./bank";
import { playRound, type StakePolicy } from "./bots";
import { Round } from "./rounds";

const ROUNDS = 2000;

function meanQuick(skill: number, stake: StakePolicy): number {
  let total = 0;
  for (let i = 0; i < ROUNDS; i++) {
    const r = new Round({ mode: "quick", bank: BANK, seed: i + 1 });
    total += playRound(r, { skill, stake, seed: Math.floor(i / 10) + 7 }, new Rng(i + 1)).score;
  }
  return total / ROUNDS;
}

function meanLiveLength(skill: number, rounds = 1000): number {
  let total = 0;
  for (let i = 0; i < rounds; i++) {
    const r = new Round({ mode: "live", bank: BANK, seed: i + 5 });
    total += playRound(r, { skill, stake: "safe", seed: Math.floor(i / 10) + 7 }, new Rng(i + 5)).answered;
  }
  return total / rounds;
}

describe("stake balance (design doc 6.3)", () => {
  const bands = [0.5, 0.7, 0.9];
  const policies: StakePolicy[] = ["safe", "bold", "wild", "calibrated"];
  const table = new Map<number, Record<StakePolicy, number>>();
  for (const s of bands) {
    const row = {} as Record<StakePolicy, number>;
    for (const p of policies) row[p] = meanQuick(s, p);
    table.set(s, row);
  }

  it("a calibrated contestant beats every fixed stake by at least 10% in each skill band", () => {
    for (const s of bands) {
      const row = table.get(s)!;
      for (const p of ["safe", "bold", "wild"] as const) {
        expect(row.calibrated, `skill ${s} vs ${p}: ${JSON.stringify(row)}`).toBeGreaterThanOrEqual(row[p] * 1.1);
      }
    }
  });
  it("no fixed stake is the best fixed stake in all three bands", () => {
    const best = bands.map((s) => {
      const row = table.get(s)!;
      return (["safe", "bold", "wild"] as const).reduce((a, b) => (row[b] > row[a] ? b : a));
    });
    expect(new Set(best).size).toBeGreaterThan(1);
  });
  it("a contestant who knows nothing scores more at Safe than at Wild", () => {
    expect(meanQuick(0, "safe")).toBeGreaterThan(meanQuick(0, "wild"));
  });
});

describe("Go live length (measured: the design doc's first guesses were too long)", () => {
  it("grows with skill and stays inside a band", () => {
    const l5 = meanLiveLength(0.5);
    const l7 = meanLiveLength(0.7);
    const l9 = meanLiveLength(0.9);
    expect(l5).toBeGreaterThanOrEqual(5);
    expect(l5).toBeLessThanOrEqual(8);
    expect(l7).toBeGreaterThan(l5);
    expect(l7).toBeLessThanOrEqual(10);
    expect(l9).toBeGreaterThan(l7);
    expect(l9).toBeLessThanOrEqual(13);
  });
});

describe("speed", () => {
  it("simulates a whole Quick 10 in under 5 ms on average", () => {
    const n = 200;
    const t = performance.now();
    for (let i = 0; i < n; i++) playRound(new Round({ mode: "quick", bank: BANK, seed: i }), { skill: 0.7, stake: "calibrated", seed: 1 }, new Rng(i));
    expect((performance.now() - t) / n).toBeLessThan(5);
  });
});
