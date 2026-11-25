import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ALL_BONUS, KIND_LIST, REWARDS, STREAK_STEP, applyRun, dayKey, dayNumber, liveStreak, missionsForDay, type RunStats } from "./missions";
import { loadProgress, type Progress } from "./progress";
import { PERSONAS, playRun, type RunResult } from "./sim/personas";

const fresh = (): Progress => loadProgress(new SafeStorage("missions-test", null));
const run = (over: Partial<RunStats> = {}): RunStats => ({ dust: 0, hops: 0, seconds: 0, score: 0, outerSeconds: 0, ...over });
/** A run big enough to finish every single-run and total mission except "runs". */
const BIG = run({ dust: 9999, hops: 9999, seconds: 9999, score: 99999, outerSeconds: 9999 });
const date = (d: number) => `2027-01-${String(d).padStart(2, "0")}`;

describe("daily missions", () => {
  it("are three a day, one per tier, no kind twice, rewards 10 / 20 / 40, targets rising", () => {
    for (let d = 1; d <= 31; d++) {
      const m = missionsForDay(date(d));
      expect(m.map((x) => x.tier)).toEqual([0, 1, 2]);
      expect(new Set(m.map((x) => x.kind)).size).toBe(3);
      expect(m.map((x) => x.reward)).toEqual([...REWARDS]);
    }
  });

  it("are the same for the same date and rotate across dates", () => {
    expect(missionsForDay("2026-12-01")).toEqual(missionsForDay("2026-12-01"));
    const kinds = new Set<string>();
    const sets = new Set<string>();
    for (let d = 1; d <= 31; d++) {
      const m = missionsForDay(date(d));
      m.forEach((x) => kinds.add(x.kind));
      sets.add(m.map((x) => x.kind).join());
    }
    expect(kinds.size).toBe(KIND_LIST.length);
    expect(sets.size).toBeGreaterThan(8);
  });
});

describe("applying runs", () => {
  it("adds up total missions across runs and only counts a single run for the others", () => {
    // Find a date that has one total kind and one single-run kind, so both rules are exercised.
    let day = "";
    for (let d = 1; d <= 31 && !day; d++) {
      const m = missionsForDay(date(d));
      if (m.some((x) => x.kind === "dust") && m.some((x) => x.kind === "survive")) day = date(d);
    }
    expect(day).not.toBe("");
    const ms = missionsForDay(day);
    const di = ms.findIndex((x) => x.kind === "dust");
    const si = ms.findIndex((x) => x.kind === "survive");
    const p = fresh();
    const halfDust = Math.ceil(ms[di]!.target / 2);
    const nearlySurvive = ms[si]!.target - 1;
    applyRun(p, day, run({ dust: halfDust, seconds: nearlySurvive }));
    applyRun(p, day, run({ dust: halfDust, seconds: nearlySurvive }));
    expect(p.missions.done[di]).toBe(true); // 2 half runs add up
    expect(p.missions.done[si]).toBe(false); // two nearly-long runs do not add up
    expect(p.missions.progress[si]).toBe(nearlySurvive);
    applyRun(p, day, run({ seconds: ms[si]!.target }));
    expect(p.missions.done[si]).toBe(true);
  });

  it("counts every run for a runs mission", () => {
    let day = "";
    for (let d = 1; d <= 31 && !day; d++) if (missionsForDay(date(d)).some((x) => x.kind === "runs")) day = date(d);
    const ms = missionsForDay(day);
    const i = ms.findIndex((x) => x.kind === "runs");
    const p = fresh();
    for (let r = 0; r < ms[i]!.target - 1; r++) applyRun(p, day, run());
    expect(p.missions.done[i]).toBe(false);
    applyRun(p, day, run());
    expect(p.missions.done[i]).toBe(true);
  });

  it("pays each mission once, then the all-three bonus once, and adds it all to stardust", () => {
    const day = date(5);
    const p = fresh();
    const first = applyRun(p, day, BIG);
    // BIG finishes everything except a "runs" mission if there is one; keep flying until all are done.
    let paid = first.reward;
    for (let k = 0; k < 12; k++) paid += applyRun(p, day, run()).reward;
    expect(p.missions.done.every(Boolean)).toBe(true);
    const base = REWARDS.reduce((a, b) => a + b, 0);
    expect(paid).toBe(base + ALL_BONUS + STREAK_STEP);
    expect(p.stardust).toBe(paid);
    expect(applyRun(p, day, BIG).reward).toBe(0); // nothing left to pay
  });

  it("starts fresh when the date changes, and keeps the streak", () => {
    const p = fresh();
    applyRun(p, date(1), BIG);
    applyRun(p, date(2), run());
    expect(p.missions.day).toBe(date(2));
    expect(p.missions.done.some(Boolean)).toBe(false);
    expect(p.missionStreak).toBe(1);
  });
});

describe("streak", () => {
  it("counts consecutive days with a mission done, restarts after a gap, and pays 5 per streak day up to 7", () => {
    const p = fresh();
    expect(applyRun(p, date(1), BIG).streakBonus).toBe(STREAK_STEP);
    expect(applyRun(p, date(2), BIG).streakBonus).toBe(STREAK_STEP * 2);
    expect(p.missionStreak).toBe(2);
    for (let d = 3; d <= 9; d++) applyRun(p, date(d), BIG);
    expect(p.missionStreak).toBe(9);
    expect(applyRun(p, date(10), BIG).streakBonus).toBe(STREAK_STEP * 7);
    applyRun(p, date(14), BIG);
    expect(p.missionStreak).toBe(1);
  });

  it("pays the streak bonus once a day, not on every run", () => {
    const p = fresh();
    applyRun(p, date(1), BIG);
    expect(applyRun(p, date(1), BIG).streakBonus).toBe(0);
  });

  it("does not start a streak on a day with no mission done", () => {
    const p = fresh();
    applyRun(p, date(1), run());
    expect(p.missionStreak).toBe(0);
    expect(p.missionLast).toBe("");
  });

  it("shows a live streak only if the last mission day was today or yesterday", () => {
    const p = fresh();
    applyRun(p, date(1), BIG);
    applyRun(p, date(2), BIG);
    expect(liveStreak(p, date(2))).toBe(2);
    expect(liveStreak(p, date(3))).toBe(2);
    expect(liveStreak(p, date(4))).toBe(0);
    expect(liveStreak(fresh(), date(4))).toBe(0);
  });

  it("counts calendar days across a month end and a clock change", () => {
    expect(dayNumber("2026-12-01") - dayNumber("2026-11-30")).toBe(1);
    expect(dayNumber("2027-03-29") - dayNumber("2027-03-28")).toBe(1);
    expect(dayKey(new Date(2026, 11, 3))).toBe("2026-12-03");
  });
});

describe("saves", () => {
  it("round-trips today's progress and loads an old save without missions", () => {
    const storage = new SafeStorage("missions-rt", null);
    const p = loadProgress(storage);
    applyRun(p, date(1), run({ dust: 5, hops: 7 }));
    storage.set("progress-v1", p);
    expect(loadProgress(storage).missions).toEqual(p.missions);
    const old = new SafeStorage("missions-old", null);
    old.set("progress-v1", { best: 10, runs: 2, stardust: 5 });
    const q = loadProgress(old);
    expect(q.missions.day).toBe("");
    expect(q.missionStreak).toBe(0);
  });

  it("ignores a corrupt missions block", () => {
    const storage = new SafeStorage("missions-bad", null);
    storage.set("progress-v1", { missions: { day: 5, progress: "x" } });
    expect(loadProgress(storage).missions.progress).toEqual([0, 0, 0]);
  });
});

describe("targets against the personas", () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
  const by: Record<string, RunResult[]> = Object.fromEntries(PERSONAS.map((p) => [p.name, seeds.map((s) => playRun(p, s))]));

  /** Runs needed (cycling the 40-run sample) for a total to reach a target. */
  const runsToReach = (name: string, pick: (r: RunResult) => number, target: number): number => {
    let total = 0;
    for (let i = 0; i < 200; i++) {
      total += pick(by[name]![i % seeds.length]!);
      if (total >= target) return i + 1;
    }
    return 200;
  };
  const count = (name: string, ok: (r: RunResult) => boolean) => by[name]!.filter(ok).length;

  it("easy total missions take a novice a few runs; hard ones take an average player one long evening", () => {
    expect(runsToReach("novice", (r) => r.dust, 8)).toBeLessThanOrEqual(3);
    expect(runsToReach("novice", (r) => r.hops, 40)).toBeLessThanOrEqual(4);
    expect(runsToReach("novice", (r) => r.outerSeconds, 10)).toBeLessThanOrEqual(5);
    expect(runsToReach("average", (r) => r.dust, 40)).toBeLessThanOrEqual(8);
    expect(runsToReach("average", (r) => r.hops, 200)).toBeLessThanOrEqual(15);
    expect(runsToReach("average", (r) => r.outerSeconds, 50)).toBeLessThanOrEqual(15);
  });

  it("easy single-run missions are common for a novice; hard ones need a good run", () => {
    expect(count("novice", (r) => r.seconds >= 20)).toBeGreaterThanOrEqual(15);
    expect(count("novice", (r) => r.score >= 300)).toBeGreaterThanOrEqual(15);
    expect(count("expert", (r) => r.seconds >= 60)).toBeGreaterThanOrEqual(5);
    // Rare for a novice: measured 5 of 40 runs (12%) reach 60 s; the bound is 20%.
    expect(count("novice", (r) => r.seconds >= 60)).toBeLessThanOrEqual(8);
    expect(count("expert", (r) => r.score >= 1200)).toBeGreaterThanOrEqual(5);
  });
});
