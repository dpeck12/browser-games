import { Meta, type AchievementDef, type SafeStorage, type StreakChange } from "@bg/core";
import type { Progress } from "./progress";
import { WORLD_SIZE, starsFor, totalStars } from "./stars";
import type { Level } from "./sim/types";

/**
 * Meta layer for Beam Blend, on the shared `Meta` (packages/core/src/meta.ts).
 * The daily puzzle itself (the level pool, the saved moves per date) stays in
 * daily.ts and progress.ts; Meta adds the streak with grace days, achievements,
 * the world badges and the share text. Pure logic: no Pixi, no DOM.
 */

/** Counters the game bumps. Achievements watch these. */
export const STAT = {
  solves: "solves",
  perfects: "perfects",
  stars: "stars",
  dailies: "dailies",
} as const;

/** One badge per world, earned when every level of the world has been solved. */
export const COLLECTION: readonly string[] = [1, 2, 3, 4].map((n) => `world-${n}`);

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "stars-10", title: "Ten stars", stat: STAT.stars, target: 10 },
  { id: "stars-45", title: "Every world open", stat: STAT.stars, target: 45 },
  { id: "stars-120", title: "Every star", stat: STAT.stars, target: 120 },
  { id: "solves-20", title: "Twenty levels lit", stat: STAT.solves, target: 20 },
  { id: "perfects-10", title: "Ten at the fewest moves", stat: STAT.perfects, target: 10 },
  { id: "dailies-7", title: "Seven daily puzzles", stat: STAT.dailies, target: 7 },
  { id: "dailies-30", title: "Thirty daily puzzles", stat: STAT.dailies, target: 30 },
];

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "light-puzzle", storage, collection: COLLECTION, achievements: ACHIEVEMENTS });
}

export interface SolveResult {
  daily: boolean;
  moves: number;
  par: number;
  /** Fewest moves before this solve (undefined the first time). */
  prevBest: number | undefined;
  /** A hint was used: the solve does not count as "at the fewest moves". */
  assisted?: boolean;
}

/** True when every level of world `world` (0-based) has a saved best. */
export function worldSolved(p: Progress, levels: readonly Level[], world: number): boolean {
  const from = world * WORLD_SIZE;
  const group = levels.slice(from, from + WORLD_SIZE);
  return group.length > 0 && group.every((lv) => p.best[lv.id] !== undefined);
}

/**
 * Record a finished level or daily. Call after the progress record is updated
 * (so stars and world badges see this solve). Returns the lines for the result
 * screen, best first.
 */
export function recordSolveMeta(meta: Meta, p: Progress, levels: readonly Level[], r: SolveResult): { lines: string[]; streak: StreakChange } {
  const won: AchievementDef[] = [];
  const badges: number[] = [];
  let streak: StreakChange;
  if (r.daily) {
    const d = meta.submitDaily(r.moves, false);
    streak = d.streak;
    if (d.first) won.push(...meta.bump(STAT.dailies));
  } else {
    streak = meta.recordPlay();
    won.push(...meta.bump(STAT.solves, r.prevBest === undefined ? 1 : 0));
    if (!r.assisted && r.moves <= r.par && (r.prevBest === undefined || r.prevBest > r.par)) won.push(...meta.bump(STAT.perfects));
    won.push(...meta.setMax(STAT.stars, totalStars(p, levels)));
    for (let w = 0; w * WORLD_SIZE < levels.length; w++) {
      if (worldSolved(p, levels, w) && meta.unlock(`world-${w + 1}`)) badges.push(w);
    }
  }
  const lines: string[] = [];
  for (const w of badges) lines.push(`Badge: world ${w + 1} cleared`);
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, streak };
}

const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;

/** Result-screen line for a daily: the streak, with honest wording when a grace day carried it. */
export function dailyStreakLine(meta: Meta, change: StreakChange): string {
  const { count } = meta.streak();
  if (change.kind === "saved") return `Daily streak: ${days(count)} (grace day used)`;
  if (change.kind === "reset" && change.previous > 1) return `Daily streak: ${days(count)} (was ${change.previous})`;
  return `Daily streak: ${days(count)}`;
}

/** The line under the Daily button on the level select screen. */
export function dailyLine(meta: Meta): string {
  const { count, status } = meta.streak();
  const done = meta.daily().done;
  if (done) return `Done today · ${days(count)} streak`;
  if (count === 0) return "New puzzle every day";
  if (status === "at-risk" || status === "protected") return `${days(count)} streak · play today`;
  return `${days(count)} streak`;
}

/** Spoiler-free text for the player to paste: moves against par, stars, the streak. */
export function dailyShare(meta: Meta, moves: number, par: number, assisted = false): string {
  const n = starsFor(moves, par, assisted);
  return meta.share({ title: "Beam Blend daily", score: `${moves} ${moves === 1 ? "move" : "moves"} (par ${par})`, extra: [`${"★".repeat(n)}${"☆".repeat(3 - n)}`] });
}
