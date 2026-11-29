import { Rng } from "@bg/core";
import { CATEGORY_IDS, type CategoryId, type Tier } from "./questions";
import type { Round } from "./rounds";
import { calibratedStake, type Stake } from "./scoring";

/** The writer's guess of how many adults answer each tier right. Not measured (design doc 1.5). */
export const TIER_ACCURACY: Readonly<Record<Tier, number>> = { 1: 0.8, 2: 0.55, 3: 0.3 };
export const GUESS = 0.25;
/** How far a contestant is stronger or weaker than the tier accuracy in one category. */
export const BIAS = 0.25;
/** The average points of a correct answer at Safe once speed and streak bonuses are counted, measured with the bots. */
export const AVG_CORRECT_POINTS = 150;

export type StakePolicy = Stake | "calibrated";

export interface Contestant {
  /** Share of the way from a blind guess (0) to the tier accuracy (1). The bands in the design doc are 0.5, 0.7 and 0.9. */
  skill: number;
  stake: StakePolicy;
  /** Seed for this contestant's strong and weak categories. */
  seed: number;
}

/** How strong a contestant is in each category: a seeded bump of up to 0.25 either way on top of the tier accuracy. */
export function categoryBias(seed: number): Record<CategoryId, number> {
  const rng = new Rng(seed);
  const out = {} as Record<CategoryId, number>;
  for (const c of CATEGORY_IDS) out[c] = rng.range(-BIAS, BIAS);
  return out;
}

/** Chance this contestant answers a question of this category and tier right. Never below a blind guess. */
export function chanceRight(c: Contestant, bias: Record<CategoryId, number>, cat: CategoryId, tier: Tier): number {
  const p = GUESS + (TIER_ACCURACY[tier] - GUESS) * c.skill + bias[cat];
  return Math.min(0.97, Math.max(GUESS, p));
}

/** What the contestant believes about a category before seeing the question: its mean over the three tiers. */
export function believedChance(c: Contestant, bias: Record<CategoryId, number>, cat: CategoryId): number {
  return ([1, 2, 3] as const).reduce((s, t) => s + chanceRight(c, bias, cat, t), 0) / 3;
}

export interface BotResult {
  score: number;
  correct: number;
  answered: number;
  bestStreak: number;
}

/** Play a whole round with a contestant. Answers take between 2 and 9 seconds; the stake follows the policy. */
export function playRound(round: Round, c: Contestant, rng: Rng): BotResult {
  const bias = categoryBias(c.seed);
  while (!round.over) {
    const p = round.begin();
    if (!p) break;
    const cat = p.question.cat;
    const stake = c.stake === "calibrated" ? calibratedStake(believedChance(c, bias, cat), AVG_CORRECT_POINTS) : c.stake;
    round.setStake(stake);
    const right = rng.chance(chanceRight(c, bias, cat, p.question.tier));
    const used = rng.range(2, 9);
    const wrong = [0, 1, 2, 3].filter((i) => i !== p.correct);
    const choice = right ? p.correct : rng.pick(wrong);
    round.answer(choice, round.allowed - used);
  }
  return { score: round.score, correct: round.correctCount, answered: round.count, bestStreak: round.bestStreak };
}
