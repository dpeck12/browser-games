import { DAYS } from "./days";
import { simulateDay, sensiblePolicy, type Policy } from "./sim/bots";
import type { DayConfig } from "./sim/types";

/** Seconds a player spends between two days (win screen, reward offer, Next day tap). An assumption, not a measurement. */
export const DEFAULT_BETWEEN_DAYS = 8;

export interface ChainStep {
  day: string;
  /** Seconds of play in this day (the day's own clock). */
  seconds: number;
  /** Seconds since the session started, including time between days. */
  cumulative: number;
  won: boolean;
}

/**
 * A session that plays days in order and stops at the first loss: how long a player stays if they
 * keep tapping Next day. Used to size play-time changes against Playgama's 9:00 average (#257).
 * The bot is deterministic for a given seed, so the numbers are repeatable, but they are a bot's
 * numbers: a person who is slower or faster than `reaction` seconds per drag will differ.
 */
export function chainSession(
  days: readonly DayConfig[] = DAYS,
  policy: Policy = sensiblePolicy,
  reaction = 1.0,
  betweenDays = DEFAULT_BETWEEN_DAYS,
  seed = 1,
): ChainStep[] {
  const steps: ChainStep[] = [];
  let t = 0;
  for (const day of days) {
    const r = simulateDay(day, policy, reaction, seed);
    t += r.time;
    steps.push({ day: day.id, seconds: r.time, cumulative: t, won: r.won });
    if (!r.won) break;
    t += betweenDays;
  }
  return steps;
}

/** Days a session must chain before its running total reaches `target` seconds, or null if the whole campaign falls short. */
export function daysToReach(steps: readonly ChainStep[], target: number): number | null {
  const i = steps.findIndex((s) => s.cumulative >= target);
  return i < 0 ? null : i + 1;
}
