import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";
import { dailyNumber } from "./sim/daily";
import { CATEGORIES, CATEGORY_IDS, categoryTitle, type CategoryId } from "./sim/questions";
import type { Answered, Round } from "./sim/rounds";
import { rankFor } from "./sim/scoring";

/** Counters the game bumps. Achievements watch these. */
export const STAT = {
  correct: "correct",
  bestStreak: "bestStreak",
  wildWins: "wildWins",
  perfectQuick: "perfectQuick",
  marathon: "marathon",
  dailies: "dailies",
  points: "points",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "correct-100", title: "100 correct answers", stat: STAT.correct, target: 100 },
  { id: "correct-500", title: "500 correct answers", stat: STAT.correct, target: 500 },
  { id: "correct-2000", title: "2,000 correct answers", stat: STAT.correct, target: 2000 },
  { id: "streak-10", title: "10 right in a row", stat: STAT.bestStreak, target: 10 },
  { id: "streak-25", title: "25 right in a row", stat: STAT.bestStreak, target: 25 },
  { id: "wild-10", title: "10 Wild answers right", stat: STAT.wildWins, target: 10 },
  { id: "perfect-quick", title: "A perfect Quick 10", stat: STAT.perfectQuick, target: 1 },
  { id: "marathon-20", title: "20 questions live", stat: STAT.marathon, target: 20 },
  { id: "marathon-40", title: "40 questions live", stat: STAT.marathon, target: 40 },
  { id: "dailies-7", title: "Seven Daily Broadcasts", stat: STAT.dailies, target: 7 },
];

/** Right answers for one mastery pip, and the pips that fill a station. */
export const CORRECT_PER_PIP = 3;
export const MAX_PIPS = 10;
/** Pips in a category before a Specialist round opens for it. */
export const SPECIALIST_PIPS = 5;

export function createMeta(storage: SafeStorage): Meta {
  return new Meta({ gameId: "dead-air", storage, achievements: ACHIEVEMENTS, collection: CATEGORY_IDS });
}

const masteryStat = (cat: CategoryId): string => `m-${cat}`;

/** Mastery pips in a category: one per 3 right answers in it, up to 10. */
export function pips(meta: Meta, cat: CategoryId): number {
  return Math.min(MAX_PIPS, Math.floor(meta.stat(masteryStat(cat)) / CORRECT_PER_PIP));
}

export const specialistOpen = (meta: Meta, cat: CategoryId): boolean => pips(meta, cat) >= SPECIALIST_PIPS;

export const lifetimePoints = (meta: Meta): number => meta.stat(STAT.points);

export const rank = (meta: Meta): string => rankFor(lifetimePoints(meta)).name;

/**
 * Record one answered question. Mastery pips are saved after every answer, so leaving a round keeps them (design doc 6.2).
 * `practice` is a replayed daily: it counts nothing.
 */
export function recordAnswer(meta: Meta, a: Answered, practice = false): { pip: boolean; station: boolean; won: AchievementDef[] } {
  const won: AchievementDef[] = [];
  let pip = false;
  let station = false;
  if (practice) return { pip, station, won };
  if (a.correct) {
    const cat = a.question.cat;
    const before = pips(meta, cat);
    meta.bump(masteryStat(cat));
    pip = pips(meta, cat) > before;
    if (pips(meta, cat) >= MAX_PIPS) station = meta.unlock(cat);
    won.push(...meta.bump(STAT.correct));
    if (a.stake === "wild") won.push(...meta.bump(STAT.wildWins));
  }
  won.push(...meta.setMax(STAT.bestStreak, a.streakAfter));
  return { pip, station, won };
}

export interface RoundSummary {
  lines: string[];
  /** The daily result was the first of the day (so it counted). */
  firstDaily: boolean;
  /** A replayed daily: nothing was banked. */
  practice: boolean;
  rank: string;
  rankedUp: boolean;
  share: string;
}

/** Stake letters for the share text: S, B and W. */
const STAKE_LETTER = { safe: "S", bold: "B", wild: "W" } as const;

/**
 * Bank a finished round: lifetime points, the streak, the daily, the marathon best and the perfect Quick 10.
 * Returns the lines the result screen shows and the share text. `banked` is the score of this same Go live run that an earlier
 * call already banked (before a Second chance), so only the points since then are added.
 */
export function recordRoundEnd(meta: Meta, round: Round, today: string = meta.today(), banked = 0): RoundSummary {
  const lines: string[] = [];
  const before = rank(meta);
  let practice = false;
  let firstDaily = false;
  const won: AchievementDef[] = [];

  if (round.mode === "daily") {
    practice = meta.daily().done;
    if (practice) {
      lines.push("Practice round: the first attempt of the day is the one that counts");
    } else {
      const r = meta.submitDaily(round.score);
      firstDaily = r.first;
      won.push(...meta.bump(STAT.dailies));
      lines.push(`Daily streak: ${meta.streak().count} ${meta.streak().count === 1 ? "day" : "days"}`);
    }
  } else if (banked === 0) {
    meta.recordResult(round.score);
  }
  if (!practice) {
    won.push(...meta.bump(STAT.points, Math.max(0, round.score - banked)));
    if (round.mode === "live") won.push(...meta.setMax(STAT.marathon, round.count));
    if (round.mode === "quick" && round.correctCount === 10) won.push(...meta.bump(STAT.perfectQuick));
  }
  for (const a of won) lines.push(`Achievement: ${a.title}`);

  const now = rankFor(lifetimePoints(meta));
  const rankedUp = !practice && now.name !== before;
  if (rankedUp) lines.push(`New rank: ${now.name}`);

  const marks = round.history.map((h) => (h.correct ? "✓" : "✗")).join("");
  const stakes = round.history.map((h) => STAKE_LETTER[h.stake]).join(" ");
  const share =
    round.mode === "daily"
      ? meta.share({ title: `Dead Air #${dailyNumber(today)}`, score: round.score, extra: [`Rank ${now.name}${round.relaxed ? " (relaxed)" : ""}`, marks, stakes] })
      : round.mode === "live"
        ? `Went ${round.count} questions live on Dead Air\nBest streak ${round.bestStreak}${round.relaxed ? " (relaxed)" : ""}`
        : "";
  return { lines, firstDaily, practice, rank: now.name, rankedUp, share };
}

/** Station wall rows: each category with its pips and whether the station is unlocked. */
export function stationRows(meta: Meta): { id: CategoryId; title: string; pips: number; collected: boolean; specialist: boolean }[] {
  return CATEGORIES.map((c) => ({ id: c.id, title: categoryTitle(c.id), pips: pips(meta, c.id), collected: meta.has(c.id), specialist: specialistOpen(meta, c.id) }));
}

/** One line for the title: daily streak and today's daily. */
export function titleLine(meta: Meta): string {
  const { count, status } = meta.streak();
  const d = meta.daily();
  const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;
  const streak = count === 0 ? "Play today to start a streak" : status === "at-risk" || status === "protected" ? `Streak ${days(count)}. Play today to keep it` : `Streak ${days(count)}`;
  return `${streak}  ·  ${d.done ? `Daily done: ${d.best}` : "Daily Broadcast is open"}`;
}

// ---- Settings and the seen list ---------------------------------------------

export interface Progress {
  v: 1;
  /** Question ids shown in Quick 10, Go live and Specialist rounds (at most 360). */
  seen: string[];
  relaxed: boolean;
  /** Reduced motion; null means follow the system setting. */
  reducedMotion: boolean | null;
  bestQuick: number;
  bestLive: number;
}

const PROGRESS_KEY = "progress";
const MAX_SEEN = 360;

export function freshProgress(): Progress {
  return { v: 1, seen: [], relaxed: false, reducedMotion: null, bestQuick: 0, bestLive: 0 };
}

/** Read the saved progress. Anything of the wrong shape gives a fresh save; a bad seen list is dropped on its own. */
export function sanitiseProgress(raw: unknown): Progress {
  const out = freshProgress();
  if (typeof raw !== "object" || raw === null) return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.seen)) out.seen = r.seen.filter((x): x is string => typeof x === "string").slice(-MAX_SEEN);
  if (typeof r.relaxed === "boolean") out.relaxed = r.relaxed;
  if (typeof r.reducedMotion === "boolean") out.reducedMotion = r.reducedMotion;
  if (typeof r.bestQuick === "number" && Number.isFinite(r.bestQuick) && r.bestQuick > 0) out.bestQuick = Math.floor(r.bestQuick);
  if (typeof r.bestLive === "number" && Number.isFinite(r.bestLive) && r.bestLive > 0) out.bestLive = Math.floor(r.bestLive);
  return out;
}

export function loadProgress(storage: SafeStorage): Progress {
  return sanitiseProgress(storage.get<unknown>(PROGRESS_KEY, null));
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(PROGRESS_KEY, p);
}

/**
 * Remember the questions of a round. When every question has been seen the list restarts, so the pool never runs dry.
 */
export function markSeen(p: Progress, ids: Iterable<string>, poolSize: number): void {
  const set = new Set(p.seen);
  for (const id of ids) set.add(id);
  p.seen = set.size >= poolSize ? [] : [...set].slice(-MAX_SEEN);
}
