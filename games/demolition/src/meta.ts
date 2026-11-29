import { Meta, type AchievementDef, type SafeStorage, type StreakChange } from "@bg/core";
import { LEVELS } from "./levels";
import type { Result } from "./sim/world";

/**
 * Meta layer for Topple Crew, on the shared `Meta` (packages/core/src/meta.ts).
 * A daily job (a generated tower, see daily.ts), a streak with grace days, gold
 * hats for three-star clears, achievements and a share text. Pure logic: no
 * Pixi, no DOM. A first-time player never sees any of this: the game opens on
 * level 1 as before and the daily button only shows once a level is cleared.
 */

export const STAT = {
  clears: "clears",
  threeStars: "threeStars",
  /** Clears with the cottage untouched. */
  spared: "spared",
  /** Furthest campaign level cleared (1-based). */
  furthest: "furthest",
  dailies: "dailies",
} as const;

/** One gold hat per campaign level, earned by clearing it with three stars. */
export const COLLECTION: readonly string[] = LEVELS.map((l) => `hat-${l.id}`);

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "clears-10", title: "Ten jobs cleared", stat: STAT.clears, target: 10 },
  { id: "clears-50", title: "Fifty jobs cleared", stat: STAT.clears, target: 50 },
  { id: "stars3-5", title: "Five three-star jobs", stat: STAT.threeStars, target: 5 },
  { id: "stars3-12", title: "Twelve three-star jobs", stat: STAT.threeStars, target: 12 },
  { id: "spared-10", title: "Ten jobs with the cottage untouched", stat: STAT.spared, target: 10 },
  { id: "site-closed", title: "Every campaign level cleared", stat: STAT.furthest, target: LEVELS.length },
  { id: "dailies-7", title: "Seven daily jobs", stat: STAT.dailies, target: 7 },
  { id: "dailies-30", title: "Thirty daily jobs", stat: STAT.dailies, target: 30 },
];

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "topple-crew", storage, collection: COLLECTION, achievements: ACHIEVEMENTS });
}

/**
 * A player who has cleared a job before. First-time players never see the daily button.
 * `hasProgress` covers a save from before the meta layer existed (a level already unlocked).
 */
export function isReturning(meta: Meta, hasProgress = false): boolean {
  return hasProgress || meta.stat(STAT.clears) > 0;
}

export interface ClearInfo {
  kind: "campaign" | "daily";
  /** Campaign level id and 0-based index (for the hat and the furthest level). */
  levelId?: string;
  levelIndex?: number;
  result: Result;
}

/**
 * Record a cleared job (call only when `result.cleared`). Returns the lines for
 * the results panel (hat, achievements) and what happened to the streak.
 */
export function recordClear(meta: Meta, c: ClearInfo): { lines: string[]; streak: StreakChange; first: boolean } {
  const won: AchievementDef[] = [];
  const lines: string[] = [];
  const r = c.result;
  let streak: StreakChange;
  let first = true;
  const count = (): void => {
    won.push(...meta.bump(STAT.clears));
    if (r.stars === 3) won.push(...meta.bump(STAT.threeStars));
    if (r.cottageSafe) won.push(...meta.bump(STAT.spared));
  };
  if (c.kind === "daily") {
    const d = meta.submitDaily(r.stars);
    streak = d.streak;
    first = d.first;
    // Counted once per day, so retries cannot farm the counters.
    if (d.first) {
      won.push(...meta.bump(STAT.dailies));
      count();
    }
  } else {
    streak = meta.recordPlay();
    count();
    if (c.levelIndex !== undefined) won.push(...meta.setMax(STAT.furthest, c.levelIndex + 1));
    if (r.stars === 3 && c.levelId !== undefined && meta.unlock(`hat-${c.levelId}`)) lines.push("Gold hat collected");
  }
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, streak, first };
}

const streakOf = (n: number): string => `${n}-day streak`;

/** The streak line, honest about grace days and a streak that was lost. Empty when there is no streak to show. */
export function streakLine(meta: Meta, change?: StreakChange): string {
  const { count, status } = meta.streak();
  if (change?.kind === "saved") return `${streakOf(count)} (grace day used)`;
  if (change?.kind === "reset" && change.previous > 1) return `${streakOf(count)} (was ${change.previous})`;
  if (count === 0) return "";
  if (!change && (status === "at-risk" || status === "protected")) return `${streakOf(count)} · clear a job today to keep it`;
  return streakOf(count);
}

/** Label for the daily button on the planning screen. */
export function dailyButtonLabel(meta: Meta): string {
  return meta.daily().done ? "Daily done" : "Daily job";
}

/** Spoiler-free share text: stars and charges, never where the charges went. */
export function dailyShare(meta: Meta, r: Result, chargesAllowed: number): string {
  return meta.share({
    title: "Topple Crew daily",
    score: `${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)}`,
    extra: [`${r.chargesUsed} of ${chargesAllowed} charges · cottage ${r.cottageSafe ? "untouched" : "dented"}`],
  });
}
