import { rateAudit, simulate } from "@bg/core";
import { describe, expect, it } from "vitest";
import { adapter, playRound, type BotKind } from "./bot";
import { WORDS } from "./test-words";

const SEEDS = Array.from({ length: 200 }, (_, i) => 1000 + i * 37);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const scores = (kind: BotKind, mode: "classic" | "long" = "classic"): number[] => SEEDS.map((s) => playRound(WORDS, s, kind, mode).score);

describe("bots play full rounds", () => {
  const short = scores("short");
  const best = scores("best");
  const long6 = scores("long6");

  it("a round ends, scores points and finds words for every bot", () => {
    for (const kind of ["short", "best", "long6"] as const) {
      const r = playRound(WORDS, 77, kind);
      expect(r.score).toBeGreaterThan(50);
      expect(r.words).toBeGreaterThan(5);
      expect(r.elapsed).toBeGreaterThan(60);
    }
  });

  it("the best-word bot scores at least 25% more than the short-word bot over 200 rounds", () => {
    expect(mean(best)).toBeGreaterThanOrEqual(mean(short) * 1.25);
  });

  it("no strategy dominates: neither main bot scores 2x the other; the 6+ bot is within 15% above the best-word bot", () => {
    expect(mean(best)).toBeLessThan(mean(short) * 2);
    expect(mean(short)).toBeLessThan(mean(best) * 2);
    expect(mean(long6)).toBeLessThanOrEqual(mean(best) * 1.15);
  });

  it("scores are not flat: the difficulty curve is a real spread, not one number", () => {
    expect(new Set(best).size).toBeGreaterThan(50);
  });

  it("long words mode plays out too", () => {
    const r = playRound(WORDS, 12, "best", "long");
    expect(r.score).toBeGreaterThan(30);
    expect(r.longest).toBeGreaterThanOrEqual(5);
  });
});

describe("shared sim harness", () => {
  it("runs the best-word bot over seeds with no soft-lock", () => {
    const report = simulate(adapter(WORDS, "best"), [1, 2, 3, 4, 5], { maxSteps: 400, stallSteps: 0 });
    expect(report.softLocks).toEqual([]);
    expect(report.runs.every((r) => r.over)).toBe(true);
  });

  it("gives the same result at 60, 144 and 240 Hz (a round is event-driven, not frame-driven)", () => {
    const audit = rateAudit(adapter(WORDS, "best"), [3, 4], { maxFrames: 5000 });
    expect(audit).toEqual([]);
  });
});
