import { describe, expect, it } from "vitest";
import { chainSession, daysToReach } from "./session-length";
import { DAYS } from "./days";
import { carelessPolicy } from "./sim/bots";

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;

describe("session length (bot chains days; Playgama target is 9:00 average)", () => {
  it("prints the table with SESSION_REPORT=1", () => {
    if (!env?.SESSION_REPORT) return;
    for (const reaction of [0.8, 1.0, 1.4]) {
      const steps = chainSession(DAYS, undefined, reaction);
      const rows = steps.map((s) => `${s.day} ${s.seconds.toFixed(0)}s  total ${s.cumulative.toFixed(0)}s`);
      console.log(`reaction ${reaction}s per drag, 8 s between days:\n${rows.join("\n")}\n9:00 reached after ${daysToReach(steps, 540)} days`);
    }
  });

  it("a sensible bot chains the whole campaign", () => {
    const steps = chainSession();
    expect(steps).toHaveLength(DAYS.length);
    expect(steps.every((s) => s.won)).toBe(true);
  });

  it("the running total only grows and includes time between days", () => {
    const steps = chainSession(DAYS, undefined, 1.0, 8);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.cumulative).toBeCloseTo(steps[i - 1]!.cumulative + 8 + steps[i]!.seconds, 5);
  });

  it("stops at the first loss", () => {
    const steps = chainSession(DAYS, carelessPolicy, 3.0, 8, 1);
    expect(steps.at(-1)!.won).toBe(false);
    expect(steps.slice(0, -1).every((s) => s.won)).toBe(true);
  });

  it("daysToReach finds the first day that crosses a target", () => {
    const steps = [{ day: "a", seconds: 100, cumulative: 100, won: true }, { day: "b", seconds: 100, cumulative: 208, won: true }];
    expect(daysToReach(steps, 150)).toBe(2);
    expect(daysToReach(steps, 500)).toBeNull();
  });
});
