import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";

/** Counters the game bumps. Achievements watch these. */
export const STAT = {
  blocks: "blocks",
  runs: "runs",
  bestStreak: "bestStreak",
  bestHeight: "bestHeight",
  dailies: "dailies",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "streak-5", title: "Five perfect in a row", stat: STAT.bestStreak, target: 5 },
  { id: "streak-10", title: "Ten perfect in a row", stat: STAT.bestStreak, target: 10 },
  { id: "tower-25", title: "A 25-block tower", stat: STAT.bestHeight, target: 25 },
  { id: "blocks-200", title: "200 blocks dropped", stat: STAT.blocks, target: 200 },
  { id: "dailies-7", title: "Seven daily towers", stat: STAT.dailies, target: 7 },
];

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "perfect-drop", storage, achievements: ACHIEVEMENTS });
}

/** The seed for a run: the date seed for the daily tower, a random one otherwise. */
export function seedFor(meta: Meta, daily: boolean, random: () => number = Math.random): number {
  return daily ? meta.daily().seed % 1_000_000 : Math.floor(random() * 1_000_000);
}

export interface RunSummary {
  score: number;
  height: number;
  perfects: number;
  bestStreak: number;
}

/**
 * Record a finished run. Returns the lines to show on the end screen
 * (achievements won, daily result) so play.ts only has to print them.
 */
export function recordRun(meta: Meta, run: RunSummary, daily: boolean): { lines: string[]; dailyBest?: number; firstDaily?: boolean } {
  const lines: string[] = [];
  let dailyBest: number | undefined;
  let firstDaily: boolean | undefined;
  const won: AchievementDef[] = [];
  if (daily) {
    const r = meta.submitDaily(run.score);
    dailyBest = r.best;
    firstDaily = r.first;
    if (r.first) won.push(...meta.bump(STAT.dailies));
    lines.push(r.newBest && !r.first ? `New daily best: ${r.best}` : `Daily best: ${r.best}`);
  } else {
    meta.recordResult(run.score);
  }
  won.push(...meta.bump(STAT.runs), ...meta.bump(STAT.blocks, run.height), ...meta.setMax(STAT.bestStreak, run.bestStreak), ...meta.setMax(STAT.bestHeight, run.height));
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, dailyBest, firstDaily };
}

/** One line for the title screen: streak and today's daily. */
export function titleLine(meta: Meta): string {
  const { count, status } = meta.streak();
  const d = meta.daily();
  const streak =
    count === 0 ? "Play today to start a streak" : status === "at-risk" || status === "protected" ? `Streak: ${days(count)}. Play today to keep it` : `Streak: ${days(count)}`;
  return `${streak}\n${d.done ? `Daily tower done. Best ${d.best}` : "Today's daily tower is open"}`;
}

const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;
