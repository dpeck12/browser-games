/**
 * Meta layer: the pieces that give a player a reason to come back.
 *
 * Daily challenge with a date seed, a streak with a grace rule, a daily
 * reward, a collection (unlock catalogue), achievements driven by counters,
 * a short result history and a share-result string.
 *
 * Design rules (ticket #249):
 * - Pure logic, no Pixi, no DOM. The clock is injected so tests can move days.
 * - Everything is saved through `SafeStorage`, in one versioned record. A
 *   missing, blocked or garbage save falls back to a fresh state; it never
 *   throws and never reaches the game as the wrong shape.
 * - No dark patterns: no fake timers, no expiry on things already earned, no
 *   penalty beyond the streak itself resetting, and the streak can be
 *   protected by grace days that are earned by playing.
 * - Days are the player's local calendar days, as `YYYY-MM-DD`. A clock moved
 *   backwards never changes the streak or hands out a second reward.
 *
 * Games opt in per feature: build a `Meta` with the catalogue and achievement
 * lists they use and call only the methods they need.
 */
import { hashSeed } from "./rng";
import type { SafeStorage } from "./storage";

/** A local calendar day as `YYYY-MM-DD`. */
export type DayKey = string;

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The local calendar day of `date` (default: now). */
export function dayKey(date: Date = new Date()): DayKey {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** True for a well-formed day key that is a real calendar date. */
export function isDayKey(value: unknown): value is DayKey {
  if (typeof value !== "string" || !DAY_KEY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Whole days from `a` to `b` (positive when `b` is later). Both must be valid day keys. */
export function daysBetween(a: DayKey, b: DayKey): number {
  const toUtc = (k: DayKey): number => {
    const [y, m, d] = k.split("-").map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Same seed for everyone on the same day for the same game, different between games and days. */
export function dailySeed(gameId: string, day: DayKey): number {
  return hashSeed(`${gameId}:${day}`);
}

export interface AchievementDef {
  id: string;
  title: string;
  /** Name of the counter this achievement watches. */
  stat: string;
  /** Unlocked when the counter reaches this value. */
  target: number;
}

export interface MetaOptions {
  /** Short stable id, also used in the daily seed and the share text. */
  gameId: string;
  storage: SafeStorage;
  /** Clock, injectable for tests. */
  now?: () => Date;
  /** Ids a player can collect. Without a list, any id can be unlocked. */
  collection?: readonly string[];
  achievements?: readonly AchievementDef[];
  /** A grace day is earned every this many streak days. Default 7. */
  graceEvery?: number;
  /** Grace days that can be held at once. Default 2. */
  maxGrace?: number;
  /** Daily reward: base amount, extra per streak day, and the cap. Defaults 10, 2, 50. */
  reward?: { base: number; perStreakDay: number; cap: number };
  /** Results kept in the history. Default 30. */
  historyLength?: number;
}

export type StreakChange =
  | { kind: "same-day"; count: number }
  | { kind: "started"; count: number }
  | { kind: "extended"; count: number }
  /** A gap was covered by grace days, so the streak carried on. */
  | { kind: "saved"; count: number; graceUsed: number }
  | { kind: "reset"; count: number; previous: number }
  /** The clock is earlier than the last played day. Nothing changed. */
  | { kind: "clock-back"; count: number };

/** What would happen if the player played now. */
export type StreakStatus = "none" | "played-today" | "at-risk" | "protected" | "broken";

export interface DailyState {
  day: DayKey;
  seed: number;
  done: boolean;
  best: number;
}

export interface HistoryEntry {
  day: DayKey;
  score: number;
}

export interface Saved {
  v: 1;
  streak: { count: number; best: number; last: DayKey | ""; grace: number };
  daily: { day: DayKey | ""; done: boolean; best: number };
  reward: { last: DayKey | ""; total: number };
  collected: string[];
  stats: Record<string, number>;
  unlocked: string[];
  history: HistoryEntry[];
}

const SAVE_KEY = "meta";

function fresh(): Saved {
  return {
    v: 1,
    streak: { count: 0, best: 0, last: "", grace: 0 },
    daily: { day: "", done: false, best: 0 },
    reward: { last: "", total: 0 },
    collected: [],
    stats: {},
    unlocked: [],
    history: [],
  };
}

const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const nonNeg = (v: unknown): number => Math.max(0, Math.floor(num(v)));
const day = (v: unknown): DayKey | "" => (isDayKey(v) ? v : "");
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Turn whatever was in storage into a valid record. Exported for tests. */
export function sanitise(raw: unknown, historyLength = 30): Saved {
  const out = fresh();
  if (!isRecord(raw)) return out;
  if (isRecord(raw.streak)) {
    out.streak.count = nonNeg(raw.streak.count);
    out.streak.best = Math.max(out.streak.count, nonNeg(raw.streak.best));
    out.streak.last = day(raw.streak.last);
    out.streak.grace = nonNeg(raw.streak.grace);
    // A streak with no valid last day cannot be continued.
    if (out.streak.last === "") out.streak.count = 0;
  }
  if (isRecord(raw.daily)) {
    out.daily.day = day(raw.daily.day);
    out.daily.done = raw.daily.done === true && out.daily.day !== "";
    out.daily.best = num(raw.daily.best);
  }
  if (isRecord(raw.reward)) {
    out.reward.last = day(raw.reward.last);
    out.reward.total = nonNeg(raw.reward.total);
  }
  const strings = (v: unknown): string[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : [];
  out.collected = strings(raw.collected);
  out.unlocked = strings(raw.unlocked);
  if (isRecord(raw.stats)) {
    for (const [k, v] of Object.entries(raw.stats)) {
      if (typeof v === "number" && Number.isFinite(v)) out.stats[k] = v;
    }
  }
  if (Array.isArray(raw.history)) {
    for (const h of raw.history) {
      if (isRecord(h) && isDayKey(h.day) && typeof h.score === "number" && Number.isFinite(h.score)) {
        out.history.push({ day: h.day, score: h.score });
      }
    }
    out.history = out.history.slice(-historyLength);
  }
  return out;
}

export class Meta {
  private state: Saved;
  private readonly now: () => Date;
  private readonly graceEvery: number;
  private readonly maxGrace: number;
  private readonly reward: { base: number; perStreakDay: number; cap: number };
  private readonly historyLength: number;
  private readonly catalogue: ReadonlySet<string> | null;
  private readonly achievementDefs: readonly AchievementDef[];

  constructor(private readonly opts: MetaOptions) {
    this.now = opts.now ?? (() => new Date());
    this.graceEvery = Math.max(1, opts.graceEvery ?? 7);
    this.maxGrace = Math.max(0, opts.maxGrace ?? 2);
    this.reward = opts.reward ?? { base: 10, perStreakDay: 2, cap: 50 };
    this.historyLength = Math.max(1, opts.historyLength ?? 30);
    this.catalogue = opts.collection ? new Set(opts.collection) : null;
    this.achievementDefs = opts.achievements ?? [];
    this.state = sanitise(opts.storage.get<unknown>(SAVE_KEY, null), this.historyLength);
    // Ids saved for items that no longer exist in the catalogue are dropped.
    if (this.catalogue) this.state.collected = this.state.collected.filter((id) => this.catalogue!.has(id));
    const known = new Set(this.achievementDefs.map((a) => a.id));
    this.state.unlocked = this.state.unlocked.filter((id) => known.has(id));
  }

  /** Today as a day key, from the injected clock. */
  today(): DayKey {
    return dayKey(this.now());
  }

  // ---- Streak ---------------------------------------------------------

  /**
   * Call when the player plays (finishes a run, or completes the daily). Safe
   * to call many times a day: only the first call of a day changes the streak.
   */
  recordPlay(): StreakChange {
    const s = this.state.streak;
    const today = this.today();
    if (s.last === "") {
      s.count = 1;
      s.best = Math.max(s.best, 1);
      s.last = today;
      this.save();
      return { kind: "started", count: 1 };
    }
    const gap = daysBetween(s.last, today);
    if (gap < 0) return { kind: "clock-back", count: s.count };
    if (gap === 0) return { kind: "same-day", count: s.count };

    let change: StreakChange;
    if (gap === 1) {
      s.count += 1;
      change = { kind: "extended", count: s.count };
    } else {
      const missed = gap - 1;
      if (s.grace >= missed) {
        s.grace -= missed;
        s.count += 1;
        change = { kind: "saved", count: s.count, graceUsed: missed };
      } else {
        const previous = s.count;
        s.count = 1;
        change = { kind: "reset", count: 1, previous };
      }
    }
    s.last = today;
    s.best = Math.max(s.best, s.count);
    if (change.kind !== "reset" && s.count % this.graceEvery === 0) s.grace = Math.min(this.maxGrace, s.grace + 1);
    this.save();
    return change;
  }

  /** Honest streak state for the UI, without changing anything. */
  streakStatus(): StreakStatus {
    const s = this.state.streak;
    if (s.last === "" || s.count === 0) return "none";
    const gap = daysBetween(s.last, this.today());
    if (gap <= 0) return "played-today";
    if (gap === 1) return "at-risk";
    return s.grace >= gap - 1 ? "protected" : "broken";
  }

  /** Streak length to show: 0 once it is broken, otherwise the count that stands. */
  streak(): { count: number; best: number; grace: number; status: StreakStatus } {
    const status = this.streakStatus();
    const s = this.state.streak;
    return { count: status === "broken" ? 0 : s.count, best: s.best, grace: s.grace, status };
  }

  // ---- Daily challenge -------------------------------------------------

  /** Today's challenge: the seed, whether it is done and the best score so far. */
  daily(): DailyState {
    const today = this.today();
    const d = this.state.daily;
    const sameDay = d.day === today;
    return { day: today, seed: dailySeed(this.opts.gameId, today), done: sameDay && d.done, best: sameDay ? d.best : 0 };
  }

  /**
   * Record a finished daily attempt. Counts as playing today (streak) and goes
   * into the history. `first` is true for the first completion of the day.
   */
  submitDaily(score: number, higherIsBetter = true): { first: boolean; newBest: boolean; best: number; streak: StreakChange } {
    const today = this.today();
    const d = this.state.daily;
    if (d.day !== today) {
      d.day = today;
      d.done = false;
      d.best = 0;
    }
    const first = !d.done;
    const newBest = first || (higherIsBetter ? score > d.best : score < d.best);
    if (newBest) d.best = score;
    d.done = true;
    const streak = this.recordPlay();
    this.pushHistory(today, score);
    this.save();
    return { first, newBest, best: d.best, streak };
  }

  // ---- Daily reward ----------------------------------------------------

  /** Amount today's reward would be worth, and whether it can still be claimed. */
  rewardToday(): { available: boolean; amount: number } {
    const today = this.today();
    const last = this.state.reward.last;
    const available = last === "" || daysBetween(last, today) > 0;
    const live = this.streak().count;
    const amount = Math.min(this.reward.cap, this.reward.base + this.reward.perStreakDay * live);
    return { available, amount };
  }

  /** Claim once per day. Returns the amount, or null if already claimed today (or the clock went back). */
  claimReward(): number | null {
    const r = this.rewardToday();
    if (!r.available) return null;
    this.state.reward.last = this.today();
    this.state.reward.total += r.amount;
    this.save();
    return r.amount;
  }

  /** Everything ever claimed, for the game to spend however it likes. */
  rewardTotal(): number {
    return this.state.reward.total;
  }

  // ---- Collection ------------------------------------------------------

  /** Unlock an item. Returns true only when it is new (and known, if a catalogue was given). */
  unlock(id: string): boolean {
    if (this.catalogue && !this.catalogue.has(id)) return false;
    if (this.state.collected.includes(id)) return false;
    this.state.collected.push(id);
    this.save();
    return true;
  }

  has(id: string): boolean {
    return this.state.collected.includes(id);
  }

  collected(): readonly string[] {
    return this.state.collected;
  }

  collectionProgress(): { have: number; total: number } {
    return { have: this.state.collected.length, total: this.catalogue ? this.catalogue.size : this.state.collected.length };
  }

  // ---- Achievements ----------------------------------------------------

  /** Add to a counter. Returns the achievements this unlocked. */
  bump(stat: string, by = 1): AchievementDef[] {
    if (!Number.isFinite(by)) return [];
    this.state.stats[stat] = num(this.state.stats[stat]) + by;
    return this.checkAchievements(stat);
  }

  /** Raise a counter to `value` if that is higher (for bests, such as a longest chain). */
  setMax(stat: string, value: number): AchievementDef[] {
    if (!Number.isFinite(value)) return [];
    if (value > num(this.state.stats[stat], -Infinity)) this.state.stats[stat] = value;
    return this.checkAchievements(stat);
  }

  stat(stat: string): number {
    return num(this.state.stats[stat]);
  }

  hasAchievement(id: string): boolean {
    return this.state.unlocked.includes(id);
  }

  achievements(): { def: AchievementDef; unlocked: boolean; progress: number }[] {
    return this.achievementDefs.map((def) => ({
      def,
      unlocked: this.state.unlocked.includes(def.id),
      progress: Math.min(1, Math.max(0, this.stat(def.stat) / def.target)),
    }));
  }

  private checkAchievements(stat: string): AchievementDef[] {
    const won: AchievementDef[] = [];
    for (const def of this.achievementDefs) {
      if (def.stat !== stat || this.state.unlocked.includes(def.id)) continue;
      if (this.stat(stat) >= def.target) {
        this.state.unlocked.push(def.id);
        won.push(def);
      }
    }
    this.save();
    return won;
  }

  // ---- History and share ----------------------------------------------

  /** Record a finished (non-daily) result and count it as playing today. */
  recordResult(score: number): StreakChange {
    this.pushHistory(this.today(), score);
    return this.recordPlay();
  }

  history(): readonly HistoryEntry[] {
    return this.state.history;
  }

  /** Highest score in the history, or 0 when it is empty. */
  best(): number {
    return this.state.history.reduce((m, h) => Math.max(m, h.score), 0);
  }

  /** Text for the player to paste somewhere: no tracking links, no emoji needed. */
  share(args: { title: string; score: number | string; extra?: string[] }): string {
    const { count } = this.streak();
    const lines = [`${args.title} ${this.today()}`, `Score: ${args.score}`];
    if (count > 1) lines.push(`Streak: ${count} days`);
    if (args.extra) lines.push(...args.extra);
    return lines.join("\n");
  }

  private pushHistory(d: DayKey, score: number): void {
    if (!Number.isFinite(score)) return;
    this.state.history.push({ day: d, score });
    if (this.state.history.length > this.historyLength) {
      this.state.history = this.state.history.slice(-this.historyLength);
    }
    this.save();
  }

  private save(): void {
    this.opts.storage.set(SAVE_KEY, this.state);
  }
}
