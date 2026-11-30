import { Meta, type AchievementDef, type SafeStorage, type StreakChange } from "@bg/core";
import { SHAPES } from "./sim/board";

/**
 * Meta layer for Block Spin, on the shared `Meta` (packages/core/src/meta.ts).
 * A daily board (the piece sequence seeded by the date), a streak with grace
 * days, a shape book (every piece that has been part of a cleared row),
 * achievements and a share text. Pure logic: no Pixi, no DOM. A first-time
 * player never sees any of this: Play goes straight to a run (see `isReturning`).
 */

export const STAT = {
  runs: "runs",
  pieces: "pieces",
  /** Best number of board turns in one run. */
  bestTurns: "bestTurns",
  /** Rows cleared by the turn itself (the second clear of a placement). */
  turnClears: "turnClears",
  bestScore: "bestScore",
  /** Shapes in the book, kept as a counter so achievements can watch it. */
  shapes: "shapes",
  dailies: "dailies",
} as const;

/** One entry per piece shape, unlocked when that shape is part of a cleared row. */
export const COLLECTION: readonly string[] = SHAPES.map((_, i) => `shape-${i}`);

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "runs-10", title: "Ten runs", stat: STAT.runs, target: 10 },
  { id: "pieces-500", title: "500 pieces placed", stat: STAT.pieces, target: 500 },
  { id: "score-500", title: "Score 500", stat: STAT.bestScore, target: 500 },
  { id: "score-2000", title: "Score 2000", stat: STAT.bestScore, target: 2000 },
  { id: "turns-10", title: "Ten turns in one run", stat: STAT.bestTurns, target: 10 },
  { id: "turn-clears-10", title: "Ten clears made by the turn", stat: STAT.turnClears, target: 10 },
  { id: "shapes-12", title: "Twelve shapes in the book", stat: STAT.shapes, target: 12 },
  { id: "shapes-all", title: "Every shape in the book", stat: STAT.shapes, target: SHAPES.length },
  { id: "dailies-7", title: "Seven daily boards", stat: STAT.dailies, target: 7 },
  { id: "dailies-30", title: "Thirty daily boards", stat: STAT.dailies, target: 30 },
];

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "block-spin", storage, collection: COLLECTION, achievements: ACHIEVEMENTS });
}

/**
 * A player who has finished a run before. First-time players get the plain title and no daily button.
 * `hasBest` covers a save from before the meta layer existed (a best score already saved).
 */
export function isReturning(meta: Meta, hasBest = false): boolean {
  return hasBest || meta.stat(STAT.runs) > 0;
}

/** Seed for a run: the date seed for the daily board, a random one otherwise. */
export function seedFor(meta: Meta, daily: boolean, random: () => number = Math.random): number {
  return daily ? meta.daily().seed : (random() * 1e9) >>> 0;
}

/**
 * Put a shape in the book. True only the first time (and only for a real shape).
 * The shape counter that the achievements watch is raised when the run is
 * recorded, so an achievement is reported on the result screen.
 */
export function unlockShape(meta: Meta, shapeIndex: number): boolean {
  const id = COLLECTION[shapeIndex];
  return id !== undefined && meta.unlock(id);
}

export interface RunSummary {
  score: number;
  placed: number;
  turns: number;
  /** Rows cleared by the turn itself during the run. */
  turnClears: number;
  /** Shapes added to the book during the run. */
  newShapes: number;
  daily: boolean;
}

/** Record a finished run. Returns the result-screen lines and what happened to the streak. */
export function recordRun(meta: Meta, run: RunSummary): { lines: string[]; streak: StreakChange; dailyBest?: number; firstDaily?: boolean } {
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  let streak: StreakChange;
  let dailyBest: number | undefined;
  let firstDaily: boolean | undefined;
  if (run.daily) {
    const d = meta.submitDaily(run.score);
    streak = d.streak;
    dailyBest = d.best;
    firstDaily = d.first;
    if (d.first) won.push(...meta.bump(STAT.dailies));
    lines.push(d.newBest && !d.first ? `New daily best: ${d.best}` : `Daily best: ${d.best}`);
  } else {
    streak = meta.recordResult(run.score);
  }
  if (run.newShapes > 0) lines.push(`${run.newShapes} new ${run.newShapes === 1 ? "shape" : "shapes"} in the book (${meta.collectionProgress().have} / ${meta.collectionProgress().total})`);
  won.push(...meta.bump(STAT.runs), ...meta.bump(STAT.pieces, run.placed), ...meta.bump(STAT.turnClears, run.turnClears));
  won.push(...meta.setMax(STAT.bestScore, run.score), ...meta.setMax(STAT.bestTurns, run.turns));
  won.push(...meta.setMax(STAT.shapes, meta.collectionProgress().have));
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, streak, dailyBest, firstDaily };
}

const streakOf = (n: number): string => `${n}-day streak`;

/** The streak line, honest about grace days and a streak that was lost. Empty when there is no streak to show. */
export function streakLine(meta: Meta, change?: StreakChange): string {
  const { count, status } = meta.streak();
  if (change?.kind === "saved") return `${streakOf(count)} (grace day used)`;
  if (change?.kind === "reset" && change.previous > 1) return `${streakOf(count)} (was ${change.previous})`;
  if (count === 0) return "";
  if (!change && (status === "at-risk" || status === "protected")) return `${streakOf(count)} · play today to keep it`;
  return streakOf(count);
}

/** One extra line for the title of a returning player: the streak and today's board. Empty for a first-time player. */
export function titleLine(meta: Meta, hasBest = false): string {
  if (!isReturning(meta, hasBest)) return "";
  const d = meta.daily();
  const board = d.done ? `Daily board done, best ${d.best}` : "Daily board open";
  const { count } = meta.streak();
  return count > 0 ? `${streakOf(count)} · ${board}` : board;
}

/** Text for the player to paste: the score, pieces and turns, never the moves. */
export function dailyShare(meta: Meta, score: number, placed: number, turns: number): string {
  return meta.share({ title: "Block Spin daily", score, extra: [`${placed} pieces · ${turns} ${turns === 1 ? "turn" : "turns"}`] });
}
