/** Scoring for Dead Air. Pure numbers, no Pixi. Starting values from docs/design-docs/dead-air.md section 1.3. */

export type Stake = "safe" | "bold" | "wild";
export const STAKE_ORDER: readonly Stake[] = ["safe", "bold", "wild"];

export const STAKES: Readonly<Record<Stake, { name: string; mult: number; miss: number }>> = {
  safe: { name: "Safe", mult: 1, miss: 0 },
  bold: { name: "Bold", mult: 2, miss: 100 },
  wild: { name: "Wild", mult: 3, miss: 300 },
};

export const TIMING = {
  /** Seconds on the clock for a question (Relaxed is longer). */
  question: 12,
  relaxed: 18,
  /** Seconds to pick a stake before Safe is chosen for you. */
  stake: 4,
  /** Category card, in seconds. */
  card: 1.2,
  /** Reveal, in seconds. */
  revealHit: 1.6,
  revealMiss: 1.8,
} as const;

export const BASE_POINTS = 100;
export const SPEED_POINTS = 50;
export const STREAK_STEP = 0.1;
export const STREAK_CAP = 0.5;

export const questionSeconds = (relaxed: boolean): number => (relaxed ? TIMING.relaxed : TIMING.question);

/** Up to 50 points for answering fast: 50 x seconds left / seconds allowed. */
export function speedBonus(secondsLeft: number, allowed: number = TIMING.question): number {
  const left = Math.min(allowed, Math.max(0, secondsLeft));
  return Math.round((SPEED_POINTS * left) / allowed);
}

/** Extra share of points for the answers in a row so far: 10% each, up to 50%. */
export function streakBonus(streakBefore: number): number {
  return Math.min(STREAK_CAP, STREAK_STEP * Math.max(0, streakBefore));
}

/** Points for a correct answer: (base + speed) x stake x (1 + streak bonus), rounded. */
export function correctPoints(stake: Stake, secondsLeft: number, streakBefore: number, allowed: number = TIMING.question): number {
  const raw = (BASE_POINTS + speedBonus(secondsLeft, allowed)) * STAKES[stake].mult * (1 + streakBonus(streakBefore));
  return Math.round(raw);
}

export const missCost = (stake: Stake): number => STAKES[stake].miss;

/** The score after a miss: it never drops below 0. */
export function scoreAfterMiss(score: number, stake: Stake): number {
  return Math.max(0, score - missCost(stake));
}

/**
 * Break-even chance of being right. Taking the higher stake beats the lower one when p exceeds this. With an average
 * correct answer worth `s` points at Safe, Bold beats Safe above 100 / (s + 100) and Wild beats Bold above 200 / (s + 200).
 */
export function breakEven(avgPoints: number): { boldOverSafe: number; wildOverBold: number } {
  return { boldOverSafe: 100 / (avgPoints + 100), wildOverBold: 200 / (avgPoints + 200) };
}

/** The stake a player who trusts their chance `p` of being right should take. */
export function calibratedStake(p: number, avgPoints = 125): Stake {
  const t = breakEven(avgPoints);
  if (p > t.wildOverBold) return "wild";
  if (p > t.boldOverSafe) return "bold";
  return "safe";
}

/** The lifetime-points ranks (design doc 2.1). */
export const RANKS = [
  { name: "Intern", points: 0 },
  { name: "Caller", points: 2000 },
  { name: "Producer", points: 10000 },
  { name: "Host", points: 30000 },
  { name: "Station Manager", points: 80000 },
] as const;

export function rankFor(lifetimePoints: number): { name: string; next: { name: string; points: number } | null } {
  let idx = 0;
  RANKS.forEach((r, i) => {
    if (lifetimePoints >= r.points) idx = i;
  });
  const next = RANKS[idx + 1];
  return { name: RANKS[idx]!.name, next: next ? { name: next.name, points: next.points } : null };
}
