import { Rng } from "@bg/core";
import { CATEGORY_IDS, present, shuffled, type Bank, type CategoryId, type Presented, type Question, type Tier } from "./questions";
import { correctPoints, questionSeconds, scoreAfterMiss, type Stake } from "./scoring";

export type RoundMode = "quick" | "live" | "daily" | "specialist";

export const QUICK_TIERS: readonly Tier[] = [1, 1, 1, 2, 2, 2, 2, 3, 3, 3];
export const SPECIALIST_TIERS: readonly Tier[] = [2, 2, 2, 2, 2, 3, 3, 3, 3, 3];
export const ROUND_LENGTH = 10;
export const LIVE = { lives: 3, maxLives: 5, streakForLife: 5, easyOnly: 3 } as const;

export interface RoundOptions {
  mode: RoundMode;
  bank: Bank;
  seed: number;
  relaxed?: boolean;
  /** Specialist rounds only. */
  category?: CategoryId;
  /** Question ids to avoid until the pool is used up. */
  seen?: ReadonlySet<string>;
  /** Daily only: the day's 10 questions, in order, and the key that fixes their answer order. */
  daily?: { questions: readonly Question[]; key: string };
}

export interface Answered {
  question: Question;
  stake: Stake;
  /** Index of the pad chosen, or null for dead air. */
  choice: number | null;
  correct: boolean;
  deadAir: boolean;
  /** Points won (0 on a miss) and points lost (0 on a hit). */
  won: number;
  lost: number;
  secondsLeft: number;
  streakAfter: number;
  lifeLost: boolean;
  lifeGained: boolean;
}

/** Tier odds in Go live for the kth question (1-based): easy first, then harder. */
export function liveTierOdds(k: number): { t1: number; t2: number; t3: number } {
  if (k <= LIVE.easyOnly) return { t1: 1, t2: 0, t3: 0 };
  const t3 = Math.min(0.5, 0.05 * (k - LIVE.easyOnly));
  const t1 = Math.max(0.1, 0.8 - 0.1 * (k - LIVE.easyOnly));
  return { t1, t2: Math.max(0, 1 - t1 - t3), t3 };
}

/** One round of Dead Air, from the first card to the result. Pure: the scene feeds it answers and time left. */
export class Round {
  readonly mode: RoundMode;
  readonly relaxed: boolean;
  readonly category: CategoryId | undefined;
  score = 0;
  streak = 0;
  bestStreak = 0;
  lives: number;
  /** Questions answered so far. */
  count = 0;
  readonly history: Answered[] = [];
  /** Ids of every question shown this round. */
  readonly used = new Set<string>();
  private readonly rng: Rng;
  private readonly bank: Bank;
  private readonly seen: ReadonlySet<string>;
  private readonly plan: Question[] = [];
  private readonly key: string;
  private lastCat: CategoryId | null = null;
  private current: Presented | null = null;
  private stakeChosen: Stake = "safe";
  private finished = false;

  constructor(o: RoundOptions) {
    this.mode = o.mode;
    this.relaxed = o.relaxed ?? false;
    this.category = o.category;
    this.bank = o.bank;
    this.seen = o.seen ?? new Set();
    this.rng = new Rng(o.seed);
    this.lives = o.mode === "live" ? LIVE.lives : 0;
    this.key = o.daily?.key ?? `round:${o.seed}`;
    if (o.mode === "daily") {
      if (!o.daily || o.daily.questions.length !== ROUND_LENGTH) throw new Error("daily round needs 10 questions");
      this.plan.push(...o.daily.questions);
    } else if (o.mode === "quick") {
      this.plan.push(...this.planQuick());
    } else if (o.mode === "specialist") {
      if (!o.category) throw new Error("specialist round needs a category");
      this.plan.push(...this.planSpecialist(o.category));
    }
  }

  /** Seconds on the clock for each question. */
  get allowed(): number {
    return questionSeconds(this.relaxed);
  }

  get over(): boolean {
    return this.finished;
  }

  /** Total questions in the round, or null for the endless Go live. */
  get length(): number | null {
    return this.mode === "live" ? null : ROUND_LENGTH;
  }

  get currentQuestion(): Presented | null {
    return this.current;
  }

  get stake(): Stake {
    return this.stakeChosen;
  }

  /** Draw the next question. Returns null when the round is over. */
  begin(): Presented | null {
    if (this.finished) return null;
    const q = this.mode === "live" ? this.drawLive(this.count + 1) : this.plan[this.count]!;
    this.used.add(q.id);
    this.lastCat = q.cat;
    this.stakeChosen = "safe";
    this.current = present(q, this.key);
    return this.current;
  }

  /** Lock the stake for the current question. */
  setStake(stake: Stake): void {
    this.stakeChosen = stake;
  }

  /**
   * Resolve the current question. `choice` is the pad index (0 to 3), or null when the clock ran out ("dead air").
   * `secondsLeft` is what remained of the clock.
   */
  answer(choice: number | null, secondsLeft: number): Answered {
    const cur = this.current;
    if (!cur || this.finished) throw new Error("no question to answer");
    const stake = this.stakeChosen;
    const correct = choice !== null && choice === cur.correct;
    const deadAir = choice === null;
    let won = 0;
    let lost = 0;
    let lifeLost = false;
    let lifeGained = false;
    if (correct) {
      won = correctPoints(stake, secondsLeft, this.streak, this.allowed);
      this.score += won;
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      if (this.mode === "live" && this.streak % LIVE.streakForLife === 0 && this.lives < LIVE.maxLives) {
        this.lives += 1;
        lifeGained = true;
      }
    } else {
      const after = scoreAfterMiss(this.score, stake);
      lost = this.score - after;
      this.score = after;
      this.streak = 0;
      if (this.mode === "live" && !(deadAir && this.relaxed)) {
        this.lives -= 1;
        lifeLost = true;
      }
    }
    this.count += 1;
    const rec: Answered = { question: cur.question, stake, choice, correct, deadAir, won, lost, secondsLeft, streakAfter: this.streak, lifeLost, lifeGained };
    this.history.push(rec);
    this.current = null;
    if (this.mode === "live" ? this.lives <= 0 : this.count >= ROUND_LENGTH) this.finished = true;
    return rec;
  }

  /** Right answers so far. */
  get correctCount(): number {
    return this.history.filter((h) => h.correct).length;
  }

  /** Give a finished Go live run one more life (the optional Second chance). Returns false if it cannot. */
  grantSecondChance(): boolean {
    if (this.mode !== "live" || !this.finished) return false;
    this.lives = 1;
    this.finished = false;
    return true;
  }

  // ---- Planning ----------------------------------------------------------

  private pick(pool: readonly Question[], taken: ReadonlySet<string>): Question {
    const free = pool.filter((q) => !taken.has(q.id));
    const fresh = free.filter((q) => !this.seen.has(q.id));
    const from = fresh.length > 0 ? fresh : free.length > 0 ? free : pool;
    return this.rng.pick(from);
  }

  private planQuick(): Question[] {
    const cats = shuffled(CATEGORY_IDS, this.rng).slice(0, ROUND_LENGTH);
    const taken = new Set<string>();
    return QUICK_TIERS.map((tier, i) => {
      const pool = (this.bank.byCat.get(cats[i]!) ?? []).filter((q) => q.tier === tier);
      const q = this.pick(pool, taken);
      taken.add(q.id);
      return q;
    });
  }

  private planSpecialist(cat: CategoryId): Question[] {
    const taken = new Set<string>();
    return SPECIALIST_TIERS.map((tier) => {
      const pool = (this.bank.byCat.get(cat) ?? []).filter((q) => q.tier === tier);
      const q = this.pick(pool, taken);
      taken.add(q.id);
      return q;
    });
  }

  private drawLive(k: number): Question {
    const odds = liveTierOdds(k);
    const r = this.rng.next();
    const tier: Tier = r < odds.t1 ? 1 : r < odds.t1 + odds.t2 ? 2 : 3;
    const cats = CATEGORY_IDS.filter((c) => c !== this.lastCat);
    const cat = this.rng.pick(cats);
    const all = this.bank.byCat.get(cat) ?? [];
    const pool = all.filter((q) => q.tier === tier);
    return this.pick(pool.length > 0 ? pool : all, this.used);
  }
}
