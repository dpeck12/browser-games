import { describe, expect, it } from "vitest";
import { BANK } from "./bank";
import { CYCLE_DAYS, LAUNCH_DAY, buildCycle, dailyNumber, dailySet, dayNumber } from "./daily";
import { CATEGORY_IDS } from "./questions";
import { Round } from "./rounds";

/** The date key for the nth day after launch. */
function dayKeyFor(n: number): string {
  return new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
}

/** Play a daily and list what the player sees: question ids with the pad order. */
function seen(day: string, roundSeed: number): string[] {
  const set = dailySet(BANK, day);
  const r = new Round({ mode: "daily", bank: BANK, seed: roundSeed, daily: { questions: set.questions, key: set.key } });
  const out: string[] = [];
  while (!r.over) {
    const p = r.begin()!;
    out.push(`${p.question.id}:${p.options.join("/")}`);
    r.answer(p.correct, 5);
  }
  return out;
}

describe("daily set", () => {
  it("gives the same 10 questions in the same order and the same answer order for the same date", () => {
    expect(seen("2026-12-10", 1)).toEqual(seen("2026-12-10", 1));
    expect(seen("2026-12-10", 1)).toHaveLength(10);
  });
  it("does not depend on the round seed, so it is the same for every player and device", () => {
    expect(seen("2027-01-15", 1)).toEqual(seen("2027-01-15", 999));
  });
  it("only reads the day key, so a time zone cannot change it", () => {
    const saved = process.env.TZ;
    const results: string[][] = [];
    for (const tz of ["Pacific/Auckland", "America/Los_Angeles", "Europe/London"]) {
      process.env.TZ = tz;
      results.push(dailySet(BANK, "2027-01-15").questions.map((q) => q.id));
    }
    process.env.TZ = saved;
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });
  it("gives different days different questions", () => {
    expect(dailySet(BANK, "2026-12-10").questions.map((q) => q.id)).not.toEqual(dailySet(BANK, "2026-12-11").questions.map((q) => q.id));
  });
  it("has 10 questions from 10 different categories, easiest first, on every day of a cycle", () => {
    for (let d = 0; d < CYCLE_DAYS; d++) {
      const set = dailySet(BANK, dayKeyFor(d));
      expect(set.questions).toHaveLength(10);
      expect(new Set(set.questions.map((q) => q.cat)).size).toBe(10);
      const tiers = set.questions.map((q) => q.tier);
      expect(tiers).toEqual([...tiers].sort());
    }
  });
});

describe("the 36-day cycle", () => {
  const cycle = buildCycle(BANK, 0);
  it("uses every question exactly once, so none repeats within 36 days", () => {
    const ids = cycle.days.flatMap((d) => d.questions.map((q) => q.id));
    expect(ids).toHaveLength(360);
    expect(new Set(ids).size).toBe(360);
    expect(new Set(ids)).toEqual(new Set(BANK.all.map((q) => q.id)));
  });
  it("keeps every day's mean tier between 1.5 and 2.5", () => {
    for (const d of cycle.days) {
      expect(d.meanTier).toBeGreaterThanOrEqual(1.5);
      expect(d.meanTier).toBeLessThanOrEqual(2.5);
    }
  });
  it("leaves each category out on exactly 6 of the 36 days, so it appears on 30", () => {
    for (const c of CATEGORY_IDS) {
      const appears = cycle.days.filter((d) => d.questions.some((q) => q.cat === c)).length;
      expect(appears, c).toBe(30);
      expect(cycle.days.filter((d) => d.leftOut.includes(c)), c).toHaveLength(6);
    }
  });
  it("is the same cycle every time and a different one for the next cycle", () => {
    const key = (c: typeof cycle) => c.days.map((d) => d.questions.map((q) => q.id).join());
    expect(key(buildCycle(BANK, 0))).toEqual(key(cycle));
    const next = buildCycle(BANK, 1);
    expect(key(next)).not.toEqual(key(cycle));
    for (const d of next.days) {
      expect(d.meanTier).toBeGreaterThanOrEqual(1.5);
      expect(d.meanTier).toBeLessThanOrEqual(2.5);
    }
  });
  it("is found within a few seeds, so building it is fast", () => {
    expect(cycle.attempts).toBeLessThan(100);
  });
});

describe("day numbers", () => {
  it("number launch day as #1 and count on from there", () => {
    expect(dayNumber(LAUNCH_DAY)).toBe(0);
    expect(dailyNumber(LAUNCH_DAY)).toBe(1);
    expect(dailyNumber("2026-12-02")).toBe(2);
  });
  it("repeats day 0 for a clock set before launch", () => {
    expect(dayNumber("2026-01-01")).toBe(0);
  });
  it("starts the second cycle on day 37", () => {
    expect(dailyNumber(dayKeyFor(36))).toBe(37);
    expect(dailySet(BANK, dayKeyFor(36)).questions.map((q) => q.id)).toEqual(buildCycle(BANK, 1).days[0]!.questions.map((q) => q.id));
  });
});
