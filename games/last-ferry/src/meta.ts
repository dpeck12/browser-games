/**
 * The Last Ferry's use of the shared meta system (`@bg/core/meta`, #249): the collection (8 endings and 20 notes),
 * ten achievements, the streak and the daily crossing. Reference integration: `games/perfect-drop/src/meta.ts`.
 *
 * `Meta` has no spend method, so lamp oil from the daily reward is kept in `progress.ts` (`oilBanked`) and the oil
 * burned is the stat `oilSpent` (the gap the design doc, 2.4, names).
 */
import { Meta, type AchievementDef } from "@bg/core/meta";
import type { SafeStorage } from "@bg/core/storage";
import type { Story } from "./data/types";
import { END_SCENE, dailyScore, notesOf, passengersAshore, type CrossingState } from "./sim/story";
import { TRUST_MAX } from "./data/types";

export const STAT = {
  endings: "endings",
  notes: "notes",
  dailies: "dailies",
  crossings: "crossings",
  oilSpent: "oilSpent",
  trustMax: "trustMax",
  rushChoices: "rushChoices",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "endings-1", title: "First landing", stat: STAT.endings, target: 1 },
  { id: "endings-4", title: "Four endings seen", stat: STAT.endings, target: 4 },
  { id: "endings-8", title: "Every ending seen", stat: STAT.endings, target: 8 },
  { id: "notes-10", title: "Ten notes found", stat: STAT.notes, target: 10 },
  { id: "notes-20", title: "All twenty notes found", stat: STAT.notes, target: 20 },
  { id: "dailies-7", title: "Seven daily crossings", stat: STAT.dailies, target: 7 },
  { id: "crossings-10", title: "Ten crossings", stat: STAT.crossings, target: 10 },
  { id: "oil-30", title: "Thirty measures of oil burned", stat: STAT.oilSpent, target: 30 },
  { id: "trust-max", title: "Someone trusts you completely", stat: STAT.trustMax, target: TRUST_MAX },
  { id: "rush-20", title: "Twenty quick choices", stat: STAT.rushChoices, target: 20 },
];

export const endingId = (id: string): string => `end-${id}`;

/** The ids a player can collect: every ending (`end-...`) and every note (`note-..`). */
export function collectionIds(story: Story): string[] {
  return [...Object.keys(story.endings).map(endingId), ...Object.keys(story.notes)];
}

export function createMeta(storage: SafeStorage, story: Story, now?: () => Date): Meta {
  return new Meta({ gameId: "last-ferry", storage, collection: collectionIds(story), achievements: ACHIEVEMENTS, now });
}

/** A note was found. Returns the achievements it unlocked, and whether the note is new to the Journal. */
export function collectNote(meta: Meta, id: string): { isNew: boolean; won: AchievementDef[] } {
  const isNew = meta.unlock(id);
  return { isNew, won: isNew ? meta.bump(STAT.notes) : [] };
}

export interface CrossingResult {
  score: number;
  endingTitle: string;
  /** Ending numbers found so far, including this one. */
  endingsFound: number;
  newEnding: boolean;
  ashore: number;
  notesThisCrossing: number;
  /** Lines for the end screen: achievements won and the daily result. */
  lines: string[];
  dailyBest?: number;
  firstDaily?: boolean;
}

/** Record a finished crossing: collection, counters, streak and daily. Call once, when the ending is reached. */
export function recordCrossing(meta: Meta, story: Story, s: CrossingState): CrossingResult {
  if (s.scene !== END_SCENE || !s.ending) throw new Error("recordCrossing needs a finished crossing");
  const ending = story.endings[s.ending];
  if (!ending) throw new Error(`unknown ending ${s.ending}`);
  const score = dailyScore(story, s);
  const lines: string[] = [];
  const won: AchievementDef[] = [];

  const newEnding = meta.unlock(endingId(s.ending));
  if (newEnding) won.push(...meta.bump(STAT.endings));

  let dailyBest: number | undefined;
  let firstDaily: boolean | undefined;
  if (s.daily) {
    const r = meta.submitDaily(score);
    dailyBest = r.best;
    firstDaily = r.first;
    if (r.first) won.push(...meta.bump(STAT.dailies));
    lines.push(r.first ? `Daily crossing: ${score}` : r.newBest ? `New daily best: ${r.best}` : `Daily best: ${r.best}`);
  } else {
    meta.recordResult(score);
  }
  won.push(...meta.bump(STAT.crossings), ...meta.bump(STAT.oilSpent, s.oilSpent), ...meta.bump(STAT.rushChoices, s.rushChoices));
  const maxTrust = Math.max(...s.aboard.map((p) => s.trust[p]));
  won.push(...meta.setMax(STAT.trustMax, maxTrust));
  for (const a of won) lines.push(`Achievement: ${a.title}`);

  return {
    score,
    endingTitle: ending.title,
    endingsFound: Object.keys(story.endings).filter((id) => meta.has(endingId(id))).length,
    newEnding,
    ashore: passengersAshore(s),
    notesThisCrossing: notesOf(s).length,
    lines,
    dailyBest,
    firstDaily,
  };
}

/** The plain-text result for the share button: the ending number only, never which ending (no spoiler). */
export function shareText(meta: Meta, result: CrossingResult, total: number): string {
  return meta.share({ title: "The Last Ferry", score: result.score, extra: [`Ending ${result.endingsFound} of ${total}`, `Notes ${result.notesThisCrossing}`] });
}
