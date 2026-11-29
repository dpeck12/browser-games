import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";

/** Counters the game bumps. Achievements and skins watch these. */
export const STAT = {
  words: "words",
  rounds: "rounds",
  longest: "longest",
  bestRound: "bestRound",
  dailies: "dailies",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "words-100", title: "100 words found", stat: STAT.words, target: 100 },
  { id: "words-1000", title: "1,000 words found", stat: STAT.words, target: 1000 },
  { id: "words-5000", title: "5,000 words found", stat: STAT.words, target: 5000 },
  { id: "rounds-25", title: "25 rounds played", stat: STAT.rounds, target: 25 },
  { id: "longest-7", title: "A 7-letter word", stat: STAT.longest, target: 7 },
  { id: "longest-8", title: "An 8-letter word", stat: STAT.longest, target: 8 },
  { id: "round-400", title: "A 400-point round", stat: STAT.bestRound, target: 400 },
  { id: "round-700", title: "A 700-point round", stat: STAT.bestRound, target: 700 },
  { id: "dailies-7", title: "Seven daily boards", stat: STAT.dailies, target: 7 },
  { id: "dailies-14", title: "Fourteen daily boards", stat: STAT.dailies, target: 14 },
];

/** Tile skins (design doc 2.4): cosmetic only. `skin-paper` is the start skin. */
export const SKINS: readonly { id: string; name: string; stat: string; target: number }[] = [
  { id: "skin-paper", name: "Paper", stat: STAT.words, target: 0 },
  { id: "skin-wood", name: "Wood", stat: STAT.words, target: 100 },
  { id: "skin-slate", name: "Slate", stat: STAT.rounds, target: 25 },
  { id: "skin-gold", name: "Gold", stat: STAT.longest, target: 7 },
  { id: "skin-ink", name: "Ink", stat: STAT.bestRound, target: 400 },
  { id: "skin-neon", name: "Neon", stat: STAT.dailies, target: 7 },
  { id: "skin-moon", name: "Moon", stat: STAT.dailies, target: 14 },
  { id: "skin-stamp", name: "Stamp", stat: STAT.words, target: 1000 },
];

export function createMeta(storage: SafeStorage): Meta {
  const meta = new Meta({ gameId: "letterfall", storage, achievements: ACHIEVEMENTS, collection: SKINS.map((s) => s.id) });
  meta.unlock("skin-paper");
  return meta;
}

/** The seed for a round: the date seed for the daily board, a random one otherwise. */
export function seedFor(meta: Meta, daily: boolean, random: () => number = Math.random): number {
  return daily ? meta.daily().seed : Math.floor(random() * 0xffffffff) >>> 0;
}

// --- Wordbook: every distinct word the player has found --------------------------------------------------------------

const WORDBOOK_KEY = "wordbook";
export const WORDBOOK_MAX = 3000;

export class Wordbook {
  private words: string[];

  constructor(private readonly storage: SafeStorage) {
    const raw = storage.get<unknown>(WORDBOOK_KEY, null);
    const list = raw && typeof raw === "object" && (raw as { v?: unknown }).v === 1 ? (raw as { words?: unknown }).words : null;
    this.words = Array.isArray(list) && list.every((w) => typeof w === "string" && /^[a-z]{3,10}$/.test(w)) ? (list as string[]).slice(0, WORDBOOK_MAX) : [];
  }

  get size(): number {
    return this.words.length;
  }

  has(word: string): boolean {
    return this.words.includes(word);
  }

  /** The `n` longest words, longest first. */
  longest(n: number): string[] {
    return [...this.words].sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, n);
  }

  /** Add words; returns how many were new. The book keeps at most 3,000 words. */
  add(words: readonly string[]): number {
    let added = 0;
    for (const w of words) {
      if (this.words.length >= WORDBOOK_MAX || this.words.includes(w)) continue;
      this.words.push(w);
      added++;
    }
    if (added > 0) this.storage.set(WORDBOOK_KEY, { v: 1, words: this.words });
    return added;
  }
}

// --- Round results ---------------------------------------------------------------------------------------------------

export interface RoundSummary {
  score: number;
  words: readonly string[];
  longest: number;
}

export interface RoundRecord {
  lines: string[];
  newWords: number;
  dailyBest?: number;
  firstDaily?: boolean;
  skins: string[];
}

/** Record a finished round. Returns the lines to show on the result screen. */
export function recordRound(meta: Meta, book: Wordbook, round: RoundSummary, daily: boolean): RoundRecord {
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  let dailyBest: number | undefined;
  let firstDaily: boolean | undefined;
  if (daily) {
    const r = meta.submitDaily(round.score);
    dailyBest = r.best;
    firstDaily = r.first;
    if (r.first) won.push(...meta.bump(STAT.dailies));
    lines.push(r.newBest && !r.first ? `New daily best: ${r.best}` : `Daily best: ${r.best}`);
  } else {
    meta.recordResult(round.score);
  }
  const newWords = book.add(round.words);
  won.push(...meta.bump(STAT.rounds), ...meta.bump(STAT.words, round.words.length), ...meta.setMax(STAT.longest, round.longest), ...meta.setMax(STAT.bestRound, round.score));
  const skins: string[] = [];
  for (const s of SKINS) if (meta.stat(s.stat) >= s.target && meta.unlock(s.id)) skins.push(s.name);
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  for (const s of skins) lines.push(`New tile skin: ${s}`);
  return { lines, newWords, dailyBest, firstDaily, skins };
}

/** One line for the title screen: streak and today's daily. */
export function titleLine(meta: Meta): string {
  const { count, status } = meta.streak();
  const d = meta.daily();
  const streak =
    count === 0 ? "No streak yet: play today to start one" : status === "at-risk" || status === "protected" ? `Streak: ${days(count)}. Play today to keep it` : `Streak: ${days(count)}`;
  return `${streak}\n${d.done ? `Today's board done. Best ${d.best}` : "Today's board is open"}`;
}

const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;
