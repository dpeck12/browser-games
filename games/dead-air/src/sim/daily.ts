import { Rng, daysBetween, hashSeed } from "@bg/core";
import { CATEGORY_IDS, shuffled, type Bank, type CategoryId, type Question } from "./questions";

/** Day 1 of the Daily Broadcast. The daily number in the share text is the days since this date, plus one. */
export const LAUNCH_DAY = "2026-12-01";

/** Days in one cycle. Each category has 30 questions and sits out 6 of the 36 days, so every question is used once per cycle. */
export const CYCLE_DAYS = 36;
export const DAILY_CATEGORIES = 10;
const QUESTIONS_PER_CATEGORY = 30;
const LEFT_OUT_PER_DAY = CATEGORY_IDS.length - DAILY_CATEGORIES;
const MEAN_TIER_MIN = 1.5;
const MEAN_TIER_MAX = 2.5;
const MAX_ATTEMPTS = 400;

export interface DailyDay {
  /** The day's 10 questions, easiest first. */
  questions: readonly Question[];
  /** The categories left out that day. */
  leftOut: readonly CategoryId[];
  meanTier: number;
}

export interface DailyCycle {
  cycle: number;
  days: readonly DailyDay[];
  /** How many seeds were tried before every day's mean tier fitted (1 is the first). */
  attempts: number;
}

/** Day number since launch, never below 0 (a clock set before launch repeats day 0). */
export function dayNumber(today: string): number {
  return Math.max(0, daysBetween(LAUNCH_DAY, today));
}

/** The number shown to players: Dead Air #1 is launch day. */
export const dailyNumber = (today: string): number => dayNumber(today) + 1;

const cache = new Map<string, DailyCycle>();

function trySchedule(rng: Rng): CategoryId[][] | null {
  const slots: CategoryId[] = [];
  const perCategory = (CYCLE_DAYS * LEFT_OUT_PER_DAY) / CATEGORY_IDS.length;
  for (const c of CATEGORY_IDS) for (let i = 0; i < perCategory; i++) slots.push(c);
  for (let tries = 0; tries < 2000; tries++) {
    const order = shuffled(slots, rng);
    const days: CategoryId[][] = [];
    let ok = true;
    for (let d = 0; d < CYCLE_DAYS && ok; d++) {
      const pair = order.slice(d * LEFT_OUT_PER_DAY, (d + 1) * LEFT_OUT_PER_DAY);
      if (new Set(pair).size !== pair.length) ok = false;
      days.push(pair);
    }
    if (ok) return days;
  }
  return null;
}

/** Build one 36-day cycle: seeded shuffles, retried with fixed seeds until every day's mean tier is between 1.5 and 2.5. */
export function buildCycle(bank: Bank, cycle: number): DailyCycle {
  const hit = cache.get(`${cycle}:${bank.all.length}`);
  if (hit) return hit;
  for (const c of CATEGORY_IDS) {
    if ((bank.byCat.get(c)?.length ?? 0) !== QUESTIONS_PER_CATEGORY) throw new Error(`category ${c} needs ${QUESTIONS_PER_CATEGORY} questions for the daily cycle`);
  }
  let best: DailyCycle | null = null;
  let bestBad = Number.POSITIVE_INFINITY;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const rng = new Rng(hashSeed(`dead-air:cycle:${cycle}:${attempt}`));
    const leftOut = trySchedule(rng);
    if (!leftOut) continue;
    const perDay: Question[][] = Array.from({ length: CYCLE_DAYS }, () => []);
    for (const cat of CATEGORY_IDS) {
      const order = shuffled(bank.byCat.get(cat)!, rng);
      let n = 0;
      for (let d = 0; d < CYCLE_DAYS; d++) {
        if (leftOut[d]!.includes(cat)) continue;
        perDay[d]!.push(order[n++]!);
      }
    }
    let bad = 0;
    const days: DailyDay[] = perDay.map((qs, d) => {
      const mean = qs.reduce((s, q) => s + q.tier, 0) / qs.length;
      if (mean < MEAN_TIER_MIN || mean > MEAN_TIER_MAX) bad++;
      // Easiest first; the shuffled order breaks ties, so the order is still seeded.
      const ordered = [...qs].sort((a, b) => a.tier - b.tier);
      return { questions: ordered, leftOut: leftOut[d]!, meanTier: mean };
    });
    if (bad < bestBad) {
      bestBad = bad;
      best = { cycle, days, attempts: attempt };
    }
    if (bad === 0) break;
  }
  const result = best!;
  cache.set(`${cycle}:${bank.all.length}`, result);
  return result;
}

/** The Daily Broadcast for a day key (YYYY-MM-DD): the same 10 questions in the same order for every player. */
export function dailySet(bank: Bank, today: string): { questions: readonly Question[]; key: string; number: number } {
  const n = dayNumber(today);
  const cycle = buildCycle(bank, Math.floor(n / CYCLE_DAYS));
  return { questions: cycle.days[n % CYCLE_DAYS]!.questions, key: `daily:${n}`, number: n + 1 };
}
