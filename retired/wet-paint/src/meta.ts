import { Meta, type AchievementDef, type SafeStorage, type StreakChange } from "@bg/core";
import { CAMPAIGN } from "./levels";

/**
 * Meta layer for Wet Paint, on the shared `Meta` (packages/core/src/meta.ts).
 * A daily board (the generator seeded by the date), a streak with grace days,
 * paint chips for flawless campaign levels, achievements and a share text.
 * Pure logic: no Pixi, no DOM. A first-time player never sees any of this:
 * Play goes straight to level 1 (see `isReturning`).
 */

export const STAT = {
  boards: "boards",
  flawless: "flawless",
  endless: "endless",
  dailies: "dailies",
} as const;

/** One paint chip per campaign level, earned by clearing it with no undo. */
export const COLLECTION: readonly string[] = CAMPAIGN.map((l) => `chip-${l.id}`);

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "boards-8", title: "Eight boards painted", stat: STAT.boards, target: 8 },
  { id: "boards-50", title: "Fifty boards painted", stat: STAT.boards, target: 50 },
  { id: "flawless-10", title: "Ten boards without an undo", stat: STAT.flawless, target: 10 },
  { id: "endless-10", title: "Ten endless boards", stat: STAT.endless, target: 10 },
  { id: "dailies-7", title: "Seven daily boards", stat: STAT.dailies, target: 7 },
  { id: "dailies-30", title: "Thirty daily boards", stat: STAT.dailies, target: 30 },
];

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "wet-paint", storage, collection: COLLECTION, achievements: ACHIEVEMENTS });
}

/**
 * A player who has painted a board before. First-time players get the plain title and no daily button.
 * `hasProgress` covers a save from before the meta layer existed (a level already unlocked).
 */
export function isReturning(meta: Meta, hasProgress = false): boolean {
  return hasProgress || meta.stat(STAT.boards) > 0;
}

/** The seed for the daily board: the date seed, kept in the range the generator's seeds use. */
export function dailyBoardSeed(meta: Meta): number {
  return meta.daily().seed % 1_000_000;
}

/** Stars as the game scores them: 3 with no undo, 2 with one, 1 with more. */
export function starsForUndos(undos: number): 1 | 2 | 3 {
  return undos === 0 ? 3 : undos === 1 ? 2 : 1;
}

export interface WinResult {
  /** "campaign" for the eight hand-picked levels, "endless" after them, "daily" for today's board. */
  kind: "campaign" | "endless" | "daily";
  /** Campaign level id, for the chip. */
  levelId?: string;
  undos: number;
}

/** Record a won board. Returns the result-screen lines (chip, achievements) and what happened to the streak. */
export function recordWin(meta: Meta, r: WinResult): { lines: string[]; streak: StreakChange; firstDaily: boolean } {
  const won: AchievementDef[] = [];
  const lines: string[] = [];
  let streak: StreakChange;
  let firstDaily = false;
  if (r.kind === "daily") {
    const d = meta.submitDaily(r.undos, false);
    streak = d.streak;
    firstDaily = d.first;
    if (d.first) won.push(...meta.bump(STAT.dailies), ...meta.bump(STAT.boards), ...(r.undos === 0 ? meta.bump(STAT.flawless) : []));
  } else {
    streak = meta.recordPlay();
    won.push(...meta.bump(STAT.boards));
    if (r.undos === 0) won.push(...meta.bump(STAT.flawless));
    if (r.kind === "endless") won.push(...meta.bump(STAT.endless));
    if (r.kind === "campaign" && r.undos === 0 && r.levelId !== undefined && meta.unlock(`chip-${r.levelId}`)) lines.push(`Paint chip ${r.levelId} collected`);
  }
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, streak, firstDaily };
}

const streakOf = (n: number): string => `${n}-day streak`;

/** The streak line, honest about grace days and a streak that was lost. Empty when there is no streak to show. */
export function streakLine(meta: Meta, change?: StreakChange): string {
  const { count, status } = meta.streak();
  if (change?.kind === "saved") return `${streakOf(count)} (grace day used)`;
  if (change?.kind === "reset" && change.previous > 1) return `${streakOf(count)} (was ${change.previous})`;
  if (count === 0) return "";
  if (!change && (status === "at-risk" || status === "protected")) return `${streakOf(count)} · paint a board today to keep it`;
  return streakOf(count);
}

/** One extra line for the title of a returning player: the streak and today's board. Empty for a first-time player. */
export function titleLine(meta: Meta, hasProgress = false): string {
  if (!isReturning(meta, hasProgress)) return "";
  const board = meta.daily().done ? "Daily board done" : "Daily board open";
  const { count } = meta.streak();
  return count > 0 ? `${streakOf(count)} · ${board}` : board;
}

/** Spoiler-free share text for the daily: stars and undos, never the route. */
export function dailyShare(meta: Meta, undos: number): string {
  const n = starsForUndos(undos);
  return meta.share({ title: "Wet Paint daily", score: `${"★".repeat(n)}${"☆".repeat(3 - n)}`, extra: [`${undos} ${undos === 1 ? "undo" : "undos"}`] });
}
