import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";
import type { MetaBonus } from "./sim/arena";
import type { Progress } from "./meta";

/**
 * Hold Still's return loop (#250), on the shared `Meta` from `@bg/core`. The shop in `meta.ts` is already the
 * permanent-unlock layer, so this adds the reasons to come back to it: a daily run (the same arena for everyone on a
 * date), a day streak, a small daily coin bonus that feeds the shop, and six achievements.
 *
 * There is no collection: the player disc and enemies are told apart by colour, so skins would break that.
 * A save with no finished run sees none of it (`isReturning`), so a new player still meets Play and Upgrades only.
 */

export const STAT = {
  runs: "runs",
  kills: "kills",
  wins: "wins",
  /** Total shop levels bought (a best, so it only goes up). */
  upgrades: "upgrades",
  /** Longest day streak seen. */
  streak: "streak",
  dailies: "dailies",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "runs-10", title: "Ten runs", stat: STAT.runs, target: 10 },
  { id: "kills-1000", title: "1000 kills", stat: STAT.kills, target: 1000 },
  { id: "held-on", title: "Held on to the end", stat: STAT.wins, target: 1 },
  { id: "upgrades-10", title: "Ten upgrade levels", stat: STAT.upgrades, target: 10 },
  { id: "upgrades-20", title: "Shop maxed out", stat: STAT.upgrades, target: 20 },
  { id: "streak-3", title: "Three days in a row", stat: STAT.streak, target: 3 },
  { id: "dailies-3", title: "Three daily runs", stat: STAT.dailies, target: 3 },
];

/** Daily coin bonus: 10, plus 1 per streak day, up to 25. The whole shop costs 945 (`META` in `meta.ts`). */
export const REWARD = { base: 10, perStreakDay: 1, cap: 25 };

export function createReturnMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "hold-still", storage, achievements: ACHIEVEMENTS, reward: REWARD });
}

/** The return loop shows only once the player has finished a run: a new save sees Play and Upgrades only. */
export function isReturning(p: Progress): boolean {
  return p.runs > 0;
}

/** The daily run's arena seed: the date seed, the same for every player on a date. */
export function dailySeed(meta: Meta): number {
  return meta.daily().seed >>> 0;
}

export const shopLevels = (levels: MetaBonus): number => levels.hp + levels.damage + levels.speed + levels.magnet;

export interface RunResult {
  kills: number;
  won: boolean;
  daily: boolean;
  /** Total shop levels bought at the end of the run. */
  upgradeLevels: number;
}

/**
 * Record a finished run. `bonus` is the daily coin bonus (0 after the first run of the day): the caller adds it to the
 * wallet. `lines` are for the end screen, at most three: the daily result, the bonus, then achievements.
 */
export function recordReturnRun(meta: Meta, run: RunResult): { lines: string[]; bonus: number } {
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  if (run.daily) {
    const r = meta.submitDaily(run.kills);
    if (r.first) won.push(...meta.bump(STAT.dailies));
    lines.push(r.newBest && !r.first ? `New daily best: ${r.best} kills` : `Daily best: ${r.best} kills`);
  } else {
    meta.recordResult(run.kills);
  }
  const bonus = meta.claimReward() ?? 0;
  if (bonus > 0) lines.push(`Daily bonus +${bonus} coins`);
  won.push(...meta.bump(STAT.runs), ...meta.bump(STAT.kills, run.kills), ...meta.setMax(STAT.upgrades, run.upgradeLevels), ...meta.setMax(STAT.streak, meta.streak().count));
  if (run.won) won.push(...meta.bump(STAT.wins));
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines: lines.slice(0, 3), bonus };
}

/** The streak and daily line for the title. Empty for a new save. */
export function titleLine(meta: Meta): string {
  const { count, status } = meta.streak();
  const d = meta.daily();
  const streak = count === 0 ? "" : status === "at-risk" || status === "protected" ? `Streak: ${count} ${count === 1 ? "day" : "days"}. Play today to keep it` : `Streak: ${count} ${count === 1 ? "day" : "days"}`;
  const daily = d.done ? `Daily run done: ${d.best} kills` : "Today's daily run is open";
  return streak ? `${streak} · ${daily}` : daily;
}
