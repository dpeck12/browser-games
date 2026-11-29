import { Meta, type AchievementDef, type SafeStorage, type StreakChange } from "@bg/core";
import { dayNumber, puzzleNumber } from "./daily";
import { stars, weekdayOfDayNumber } from "./sim/chain";

/**
 * Meta layer for Blast Chain, on the shared `Meta` (packages/core/src/meta.ts).
 * The daily board (the generator, the best sparks per date) stays in daily.ts;
 * Meta adds the streak with grace days, achievements, the weekday collection and
 * the share text. Pure logic: no Pixi, no DOM.
 */

export const STAT = {
  clears: "clears",
  /** Clears at par or better. */
  pars: "pars",
  /** Par clears on a trap board (Friday to Sunday, where "tap the biggest" needs more than par). */
  trapPars: "trapPars",
  dailies: "dailies",
} as const;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** One badge per weekday, earned by clearing that weekday's daily board at par. */
export const COLLECTION: readonly string[] = WEEKDAYS.map((d) => `par-${d.toLowerCase()}`);

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "clears-10", title: "Ten boards cleared", stat: STAT.clears, target: 10 },
  { id: "clears-50", title: "Fifty boards cleared", stat: STAT.clears, target: 50 },
  { id: "pars-10", title: "Ten clears at par", stat: STAT.pars, target: 10 },
  { id: "trap-par", title: "Beat a trap board at par", stat: STAT.trapPars, target: 1 },
  { id: "dailies-7", title: "Seven daily boards", stat: STAT.dailies, target: 7 },
  { id: "dailies-30", title: "Thirty daily boards", stat: STAT.dailies, target: 30 },
];

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "blast-chain", storage, collection: COLLECTION, achievements: ACHIEVEMENTS });
}

/** Friday, Saturday and Sunday boards are traps (see sim/chain.ts). */
export const isTrapWeekday = (weekday: number): boolean => weekday >= 4;

export interface ClearResult {
  daily: boolean;
  sparks: number;
  par: number;
  /** The date key of the board, for the weekday badge. */
  day: string;
}

/**
 * Record a cleared board. Returns the lines for the result screen (badge,
 * achievements) and what happened to the streak.
 */
export function recordClear(meta: Meta, r: ClearResult): { lines: string[]; streak: StreakChange } {
  const won: AchievementDef[] = [];
  const lines: string[] = [];
  let streak: StreakChange;
  const atPar = r.sparks <= r.par;
  if (r.daily) {
    // Par counts once per day: retries after reaching par cannot farm the counters.
    const before = meta.daily();
    const parAlready = before.done && before.best <= r.par;
    const d = meta.submitDaily(r.sparks, false);
    streak = d.streak;
    if (d.first) won.push(...meta.bump(STAT.dailies), ...meta.bump(STAT.clears));
    if (atPar && !parAlready) {
      won.push(...meta.bump(STAT.pars));
      const weekday = weekdayOfDayNumber(dayNumber(r.day));
      if (isTrapWeekday(weekday)) won.push(...meta.bump(STAT.trapPars));
      if (meta.unlock(COLLECTION[weekday]!)) lines.push(`Badge: ${WEEKDAYS[weekday]} board at par`);
    }
  } else {
    streak = meta.recordPlay();
    won.push(...meta.bump(STAT.clears));
    if (atPar) won.push(...meta.bump(STAT.pars));
  }
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, streak };
}

const streakOf = (n: number): string => `${n}-day streak`;

/** The streak line for the title and the result: honest about grace days and a streak that was lost. */
export function streakLine(meta: Meta, change?: StreakChange): string {
  const { count, status } = meta.streak();
  if (change?.kind === "saved") return `${streakOf(count)} (grace day used)`;
  if (change?.kind === "reset" && change.previous > 1) return `${streakOf(count)} (was ${change.previous})`;
  if (count === 0) return "";
  if (!change && (status === "at-risk" || status === "protected")) return `${streakOf(count)} · solve today to keep it`;
  return streakOf(count);
}

/** The text a player pastes into a chat. No spoilers: sparks against par, never where the bombs were. */
export function clearShare(meta: Meta, day: string, sparks: number, par: number): string {
  const n = stars(sparks, par);
  const boom = "💥".repeat(Math.min(sparks, 8));
  return meta.share({
    title: `Blast Chain #${puzzleNumber(day)}`,
    score: `${"⭐".repeat(n)}${"☆".repeat(3 - n)} ${sparks} ${sparks === 1 ? "spark" : "sparks"} (par ${par})`,
    extra: [boom],
  });
}
