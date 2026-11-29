import { LEVELS_PER_BUILDING, LEVEL_COUNT } from "./levels";

/** The `progress` save (design doc 5.4): stars and best score per level, and the settings. Versioned; a bad save gives a fresh one. */
export interface Progress {
  v: 1;
  /** Index 0 is level 1. 0 means not cleared. */
  stars: number[];
  best: number[];
  reducedMotion: boolean;
}

export const emptyProgress = (): Progress => ({ v: 1, stars: new Array<number>(LEVEL_COUNT).fill(0), best: new Array<number>(LEVEL_COUNT).fill(0), reducedMotion: false });

const clampInt = (n: unknown, lo: number, hi: number): number => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.floor(n))) : lo);

/** Tolerates a missing, damaged or newer save. Never throws. */
export function normalise(raw: unknown): Progress {
  const out = emptyProgress();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<Progress>;
  if (r.v !== 1) return out;
  for (let i = 0; i < LEVEL_COUNT; i++) {
    out.stars[i] = clampInt(Array.isArray(r.stars) ? r.stars[i] : 0, 0, 3);
    out.best[i] = clampInt(Array.isArray(r.best) ? r.best[i] : 0, 0, 10_000_000);
  }
  out.reducedMotion = r.reducedMotion === true;
  return out;
}

/** Levels cleared at least once. */
export const clearedCount = (p: Progress): number => p.stars.filter((s) => s > 0).length;

/** The level "Continue" opens: the first one not cleared, or the last when the village is done. */
export function nextLevel(p: Progress): number {
  const i = p.stars.findIndex((s) => s === 0);
  return i === -1 ? LEVEL_COUNT : i + 1;
}

/** A level can be played when every level before it is cleared. */
export const unlocked = (p: Progress, n: number): boolean => n >= 1 && n <= LEVEL_COUNT && p.stars.slice(0, n - 1).every((s) => s > 0);

/** Record a win. Returns true if it raised the stars or the best score. Stars and best only ever go up. */
export function recordWin(p: Progress, n: number, stars: number, score: number): boolean {
  const i = n - 1;
  if (i < 0 || i >= LEVEL_COUNT) return false;
  const improved = stars > p.stars[i]! || score > p.best[i]!;
  p.stars[i] = Math.max(p.stars[i]!, stars);
  p.best[i] = Math.max(p.best[i]!, score);
  return improved;
}

/** Levels cleared inside building `b` (0 to 4). */
export function buildingStage(p: Progress, b: number): number {
  let n = 0;
  for (let k = 0; k < LEVELS_PER_BUILDING; k++) if (p.stars[b * LEVELS_PER_BUILDING + k]! > 0) n++;
  return n;
}

/** True when every level of building `b` has three stars (unlocks its furnishing). */
export const buildingPerfect = (p: Progress, b: number): boolean => {
  for (let k = 0; k < LEVELS_PER_BUILDING; k++) if (p.stars[b * LEVELS_PER_BUILDING + k] !== 3) return false;
  return true;
};

/** Colour saturation of the whole village: levels cleared over 36 (design doc 4.1). */
export const villageColour = (p: Progress): number => clearedCount(p) / LEVEL_COUNT;

export const totalStars = (p: Progress): number => p.stars.reduce((a, b) => a + b, 0);
