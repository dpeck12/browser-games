import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";
import { BUILDINGS } from "./levels";
import { DECOR, rollDecor, rollLucky, type Decor } from "./sim/rewards";

/** Counters the game bumps. Achievements watch these (design doc 2.4). */
export const STAT = {
  matches: "matches",
  levels: "levels",
  bestCascade: "bestCascade",
  dailies: "dailies",
  ropes: "ropes",
  hearths: "hearths",
  stars3: "stars3",
  /** Kindling spent on boosters. `Meta` does not expose spending, so the balance is rewardTotal minus this. */
  kindlingSpent: "kindlingSpent",
  /** Kindling paid by lucky tiles (added to the balance). */
  kindlingBonus: "kindlingBonus",
  /** The save counter for seeded rewards: levels won so far. Lucky tiles and decorations are rolled from it and the level. */
  rolls: "rolls",
  /** Value of `rolls` after the last level that offered a lucky tile (0 if none yet). */
  luckyAt: "luckyAt",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "matches-500", title: "500 tiles matched", stat: STAT.matches, target: 500 },
  { id: "matches-5000", title: "5,000 tiles matched", stat: STAT.matches, target: 5000 },
  { id: "levels-10", title: "Ten levels mended", stat: STAT.levels, target: 10 },
  { id: "levels-25", title: "Twenty-five levels mended", stat: STAT.levels, target: 25 },
  { id: "levels-36", title: "The whole village lit", stat: STAT.levels, target: 36 },
  { id: "cascade-4", title: "A four-step cascade", stat: STAT.bestCascade, target: 4 },
  { id: "cascade-7", title: "A seven-step cascade", stat: STAT.bestCascade, target: 7 },
  { id: "dailies-7", title: "Seven daily boards", stat: STAT.dailies, target: 7 },
  { id: "dailies-30", title: "Thirty daily boards", stat: STAT.dailies, target: 30 },
  { id: "ropes-25", title: "25 ropes fired", stat: STAT.ropes, target: 25 },
  { id: "hearths-5", title: "Five hearths lit", stat: STAT.hearths, target: 5 },
  { id: "stars3-12", title: "Twelve three-star levels", stat: STAT.stars3, target: 12 },
];

/** Collection ids: `b1` to `b9` for buildings, `f1` to `f9` for their furnishings. */
export const COLLECTION: readonly string[] = [...BUILDINGS.map((_, i) => `b${i + 1}`), ...BUILDINGS.map((_, i) => `f${i + 1}`), ...DECOR.map((d) => d.id)];

export const BOOSTER_COST = { mallet: 10, shuffle: 10, moves: 15 } as const;
export type Booster = keyof typeof BOOSTER_COST;

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "hearthwick", storage, achievements: ACHIEVEMENTS, collection: COLLECTION });
}

/** Kindling in hand: everything the daily reward and lucky tiles have paid, less what boosters cost. */
export const kindling = (meta: Meta): number => Math.max(0, meta.rewardTotal() + meta.stat(STAT.kindlingBonus) - meta.stat(STAT.kindlingSpent));

/** The lucky tile the next run of `levelId` offers (LUCKY_*, 0 for none) and the counter it was rolled from. Teaching boards offer none. */
export function luckyFor(meta: Meta, levelId: number, teaching: boolean): { reward: number; counter: number } {
  const counter = meta.stat(STAT.rolls);
  return { reward: teaching ? 0 : rollLucky(levelId, counter, counter - meta.stat(STAT.luckyAt)), counter };
}

/** Called once per won level: rolls a decoration from the save counter, then advances the counter. */
export function recordRewards(meta: Meta, levelId: number, luckyOffered: boolean): Decor | null {
  const counter = meta.stat(STAT.rolls);
  const decor = rollDecor(levelId, counter, (id) => meta.has(id));
  if (decor) meta.unlock(decor.id);
  meta.bump(STAT.rolls);
  if (luckyOffered) meta.setMax(STAT.luckyAt, counter + 1);
  return decor;
}

/** Spend Kindling on a booster. False (and nothing spent) when there is not enough. */
export function spend(meta: Meta, booster: Booster): boolean {
  const cost = BOOSTER_COST[booster];
  if (kindling(meta) < cost) return false;
  meta.bump(STAT.kindlingSpent, cost);
  return true;
}

export interface WinSummary {
  stars: number;
  /** Stars on every level of the building this level is in, after this win. */
  buildingPerfect: boolean;
  /** Every level of the building is now cleared. */
  buildingDone: boolean;
  matches: number;
  bestCascade: number;
  ropes: number;
  hearths: number;
  /** Levels cleared at least once, after this win (for the `levels` counter). */
  cleared: number;
  stars3Total: number;
}

/** Record a won level. Returns the lines to print on the end screen (achievements, collection). */
export function recordWin(meta: Meta, w: WinSummary, buildingIndex: number): string[] {
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  meta.recordPlay();
  won.push(...meta.setMax(STAT.levels, w.cleared), ...meta.setMax(STAT.stars3, w.stars3Total), ...meta.setMax(STAT.bestCascade, w.bestCascade));
  won.push(...meta.bump(STAT.matches, w.matches), ...meta.bump(STAT.ropes, w.ropes), ...meta.bump(STAT.hearths, w.hearths));
  if (w.buildingDone && meta.unlock(`b${buildingIndex + 1}`)) lines.push(`${BUILDINGS[buildingIndex]} is mended and lit`);
  if (w.buildingPerfect && meta.unlock(`f${buildingIndex + 1}`)) lines.push(`New furnishing for the ${BUILDINGS[buildingIndex]}`);
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return lines;
}

/** A lost level still counts as a day played (the streak is about showing up) and feeds the tile counter. */
export function recordLoss(meta: Meta, matches: number, bestCascade: number): string[] {
  meta.recordPlay();
  const won = [...meta.bump(STAT.matches, matches), ...meta.setMax(STAT.bestCascade, bestCascade)];
  return won.map((a) => `Achievement: ${a.title}`);
}

/** Record a finished daily board. */
export function recordDaily(meta: Meta, score: number, delta: { tiles: number; bestCascade: number; ropes: number; hearths: number }): { lines: string[]; first: boolean; best: number } {
  const r = meta.submitDaily(score);
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  if (r.first) won.push(...meta.bump(STAT.dailies));
  won.push(...meta.bump(STAT.matches, delta.tiles), ...meta.setMax(STAT.bestCascade, delta.bestCascade), ...meta.bump(STAT.ropes, delta.ropes), ...meta.bump(STAT.hearths, delta.hearths));
  lines.push(r.newBest && !r.first ? `New daily best: ${r.best}` : `Daily best: ${r.best}`);
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, first: r.first, best: r.best };
}

/** The share text for a finished daily board: plain text, no link. */
export function dailyShare(meta: Meta, score: number, bestCascade: number): string {
  return meta.share({ title: "Hearthwick Daily", score, extra: bestCascade >= 2 ? [`Best cascade x${bestCascade}`] : [] });
}

const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;

/** One line for the title screen: the streak, and today's daily board once that button is open. */
export function titleLine(meta: Meta, withDaily = true): string {
  const { count, status } = meta.streak();
  const d = meta.daily();
  const streak = count === 0 ? "Play today to start a streak" : status === "at-risk" || status === "protected" ? `${days(count)} streak. Play today to keep it` : `${days(count)} streak`;
  if (!withDaily) return streak;
  return `${streak}. ${d.done ? `Daily board done, best ${d.best}` : "Today's daily board is open"}`;
}
