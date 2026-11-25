import { hashSeed } from "@bg/core";
import type { Progress } from "./progress";

/**
 * Daily missions: three a day (easy, medium, hard), picked from the date so
 * everyone gets the same ones. Progress and rewards are saved per day; only
 * today's missions are kept. A streak counts days in a row with at least one
 * mission done. Rewards are stardust, granted at the end of the run that
 * completes the mission, so nothing is ever gated behind an ad.
 */
export type MissionKind = "dust" | "hops" | "survive" | "score" | "outer" | "runs";
export type Tier = 0 | 1 | 2;

/** What one finished run contributes. */
export interface RunStats {
  dust: number;
  hops: number;
  seconds: number;
  score: number;
  /** Seconds spent on the outer ring. */
  outerSeconds: number;
}

export interface Mission {
  kind: MissionKind;
  tier: Tier;
  target: number;
  reward: number;
  text: string;
}

/**
 * Targets by tier [easy, medium, hard], tuned against the personas in missions.test.ts.
 * `total` kinds add up over the day's runs; the others keep the best single run.
 */
const KINDS: Record<MissionKind, { targets: [number, number, number]; text: (n: number) => string; total: boolean }> = {
  dust: { targets: [8, 20, 40], text: (n) => `Collect ${n} stardust`, total: true },
  hops: { targets: [40, 100, 200], text: (n) => `Hop ${n} times`, total: true },
  runs: { targets: [3, 6, 10], text: (n) => `Fly ${n} runs`, total: true },
  outer: { targets: [10, 25, 50], text: (n) => `Spend ${n} s on the outer ring`, total: true },
  survive: { targets: [20, 40, 60], text: (n) => `Survive ${n} s in one run`, total: false },
  score: { targets: [300, 700, 1200], text: (n) => `Score ${n} in one run`, total: false },
};

export const KIND_LIST = Object.keys(KINDS) as MissionKind[];
/** Stardust for an easy, medium and hard mission. */
export const REWARDS: [number, number, number] = [10, 20, 40];
/** Extra for finishing all three in a day. */
export const ALL_BONUS = 30;
/** Streak bonus per streak day, capped at STREAK_CAP days. */
export const STREAK_STEP = 5;
export const STREAK_CAP = 7;

export interface MissionDay {
  day: string;
  /** Progress per mission (totals for cumulative kinds, best single run for the others). */
  progress: number[];
  done: boolean[];
  /** All-three bonus already paid. */
  bonus: boolean;
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole calendar days since 1970-01-01 for a YYYY-MM-DD key (DST cannot skip or repeat a day). */
export function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** The three missions for a date: one of each tier, no kind twice, the same for everyone. */
export function missionsForDay(day: string): Mission[] {
  let seed = hashSeed(`ringhop-missions-${day}`);
  const next = (): number => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = [...KIND_LIST];
  const out: Mission[] = [];
  for (const tier of [0, 1, 2] as const) {
    const kind = pool.splice(Math.floor(next() * pool.length), 1)[0]!;
    const k = KINDS[kind];
    const target = k.targets[tier];
    out.push({ kind, tier, target, reward: REWARDS[tier], text: k.text(target) });
  }
  return out;
}

export function emptyDay(day: string): MissionDay {
  return { day, progress: [0, 0, 0], done: [false, false, false], bonus: false };
}

/** Today's saved state, or a fresh one if the save is from another day. */
export function missionDay(p: Progress, day: string): MissionDay {
  return p.missions.day === day ? p.missions : emptyDay(day);
}

export interface MissionResult {
  /** Missions completed by this run. */
  completed: Mission[];
  /** Total stardust granted: mission rewards plus the all-three and streak bonuses. */
  reward: number;
  allBonus: number;
  streakBonus: number;
  /** Streak after this run. */
  streak: number;
}

/** Streak to show today: alive if the last mission day was today or yesterday. */
export function liveStreak(p: Progress, today: string): number {
  if (p.missionLast === "") return 0;
  return dayNumber(today) - dayNumber(p.missionLast) <= 1 ? p.missionStreak : 0;
}

/** Adds a finished run to today's missions, grants rewards to `p.stardust`, and updates the streak. */
export function applyRun(p: Progress, day: string, run: RunStats): MissionResult {
  const missions = missionsForDay(day);
  const state = missionDay(p, day);
  p.missions = state;
  const completed: Mission[] = [];
  let reward = 0;
  missions.forEach((m, i) => {
    if (state.done[i]) return;
    const gain = { dust: run.dust, hops: run.hops, runs: 1, outer: run.outerSeconds, survive: run.seconds, score: run.score }[m.kind];
    state.progress[i] = KINDS[m.kind].total ? state.progress[i]! + gain : Math.max(state.progress[i]!, gain);
    if (state.progress[i]! >= m.target) {
      state.done[i] = true;
      completed.push(m);
      reward += m.reward;
    }
  });

  let streakBonus = 0;
  if (completed.length > 0 && p.missionLast !== day) {
    p.missionStreak = p.missionLast !== "" && dayNumber(day) - dayNumber(p.missionLast) === 1 ? p.missionStreak + 1 : 1;
    p.missionLast = day;
    streakBonus = STREAK_STEP * Math.min(p.missionStreak, STREAK_CAP);
  }
  let allBonus = 0;
  if (!state.bonus && state.done.every(Boolean)) {
    state.bonus = true;
    allBonus = ALL_BONUS;
  }
  const total = reward + streakBonus + allBonus;
  p.stardust += total;
  return { completed, reward: total, allBonus, streakBonus, streak: p.missionStreak };
}
