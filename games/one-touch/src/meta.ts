import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";
import type { Progress } from "./progress";

/**
 * Gust's return loop (#250), on the shared `Meta` from `@bg/core`: a daily flight, a day streak, five achievements
 * and a collection of kite colours. A new save sees none of it: nothing here shows until the player has cleared a
 * level once (see `isReturning`), so the first minute stays "press to fly".
 */

/** Counters the game bumps. Achievements watch these. */
export const STAT = {
  /** Distinct levels cleared at least once (a best, so it only goes up). */
  cleared: "cleared",
  /** First-try clears: a level cleared on the first flight of its first visit. */
  firstTry: "firstTry",
  dailies: "dailies",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "levels-5", title: "Five levels cleared", stat: STAT.cleared, target: 5 },
  { id: "levels-10", title: "Ten levels cleared", stat: STAT.cleared, target: 10 },
  { id: "levels-15", title: "Every level cleared", stat: STAT.cleared, target: 15 },
  { id: "first-try-5", title: "Five first-try clears", stat: STAT.firstTry, target: 5 },
  { id: "dailies-3", title: "Three daily flights", stat: STAT.dailies, target: 3 },
];

export interface Skin {
  id: string;
  name: string;
  /** The achievement that unlocks it; none for the starting kite. */
  from?: string;
}

/** Kite colours. The colour itself lives in `render.ts` (SKIN_COLORS), keyed by id. */
export const SKINS: readonly Skin[] = [
  { id: "orchid", name: "Orchid" },
  { id: "sky", name: "Sky", from: "levels-5" },
  { id: "lime", name: "Lime", from: "levels-10" },
  { id: "glow", name: "Glow", from: "levels-15" },
  { id: "crystal", name: "Crystal", from: "dailies-3" },
];

const SKIN_KEY = "skin";

export function createMeta(storage: SafeStorage): Meta {
  const meta = new Meta({ gameId: "gust", storage, achievements: ACHIEVEMENTS, collection: SKINS.map((s) => s.id) });
  meta.unlock(SKINS[0]!.id);
  return meta;
}

/** The return loop shows only once the player has cleared a level: a new save goes straight to flying. */
export function isReturning(p: Progress): boolean {
  return Object.keys(p.clearedOnAttempt).length > 0;
}

/**
 * Today's level: a date-seeded pick from the levels this player has reached, so a daily is never out of reach.
 * Players at the same point see the same level; a player further on sees a wider pool.
 */
export function dailyLevelIndex(meta: Meta, unlocked: number, levelCount: number): number {
  const reach = Math.max(0, Math.min(Math.floor(unlocked), levelCount - 1)) + 1;
  return meta.daily().seed % reach;
}

/** 5 for a first-flight clear, one fewer for each extra flight, never below 1. */
export function stars(attempts: number): number {
  return Math.max(1, 6 - Math.max(1, Math.floor(attempts)));
}

export interface ClearSummary {
  /** First time this level was ever cleared. */
  firstClear: boolean;
  /** Flights this visit to the level took, including the clearing one. */
  attempts: number;
  /** Levels cleared at least once, after this clear. */
  clearedCount: number;
  /** True when the level was today's daily flight. */
  daily: boolean;
}

/** Record a level clear. Returns the lines for the clear screen (daily result, achievements, kites) and the new kite ids. */
export function recordClear(meta: Meta, run: ClearSummary): { lines: string[]; newSkins: string[] } {
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  const score = stars(run.attempts);
  if (run.daily) {
    const r = meta.submitDaily(score);
    if (r.first) won.push(...meta.bump(STAT.dailies));
    lines.push(`Daily flight: ${score} of 5`);
  } else {
    meta.recordResult(score);
  }
  won.push(...meta.setMax(STAT.cleared, run.clearedCount));
  if (run.firstClear && run.attempts === 1) won.push(...meta.bump(STAT.firstTry));
  const newSkins: string[] = [];
  for (const a of won) {
    lines.push(`Achievement: ${a.title}`);
    const skin = SKINS.find((s) => s.from === a.id);
    if (skin && meta.unlock(skin.id)) {
      newSkins.push(skin.id);
      lines.push(`New kite: ${skin.name}`);
    }
  }
  return { lines, newSkins };
}

/** The streak line for the ready screen. Empty before the first day is played. */
export function streakLine(meta: Meta): string {
  const { count, status } = meta.streak();
  if (count === 0) return "";
  const text = `Streak: ${count} ${count === 1 ? "day" : "days"}`;
  return status === "at-risk" || status === "protected" ? `${text}. Fly today to keep it` : text;
}

/** Unlocked kites, in catalogue order. */
export function unlockedSkins(meta: Meta): Skin[] {
  return SKINS.filter((s) => meta.has(s.id));
}

/** The saved kite if it is still valid and unlocked, else the starting kite. */
export function savedSkin(meta: Meta, storage: SafeStorage): string {
  const id = storage.get<string>(SKIN_KEY, SKINS[0]!.id);
  return typeof id === "string" && meta.has(id) && SKINS.some((s) => s.id === id) ? id : SKINS[0]!.id;
}

export function saveSkin(storage: SafeStorage, id: string): void {
  storage.set(SKIN_KEY, id);
}

/** The unlocked kite after `current`, wrapping round. */
export function nextSkin(meta: Meta, current: string): Skin {
  const list = unlockedSkins(meta);
  const at = list.findIndex((s) => s.id === current);
  return list[(at + 1) % list.length] ?? SKINS[0]!;
}

export function skinName(id: string): string {
  return SKINS.find((s) => s.id === id)?.name ?? SKINS[0]!.name;
}
