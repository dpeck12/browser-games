import { BUILDINGS, LEVELS_PER_BUILDING, LEVEL_COUNT, buildingOf, stageOf } from "./levels";
import { buildingStage, clearedCount, nextLevel, type Progress } from "./progress";

/**
 * Words and numbers for the village panel (design doc 4.1): which building a level mends, how far along it is, and the
 * lines the player reads. Pure: no drawing, so it is unit tested.
 */

/** The one-line rule, shown on the title and on the first levels. */
export const MEND_HINT = "Clear levels to mend the village";
/** What the three HUD stars are. */
export const STARS_LABEL = "Stars if won";
/** How the stars are earned, shown on the first levels. */
export const STARS_HINT = "More moves left, more stars";
/** Levels that still show the two hint lines. */
export const HINT_LEVELS = 2;

export type PipState = "done" | "now" | "todo";

/** "Bakery: level 2 of 4" for level `n` (1 to 36). */
export function levelLine(n: number): string {
  return `${BUILDINGS[buildingOf(n)] ?? ""}: level ${stageOf(n) + 1} of ${LEVELS_PER_BUILDING}`;
}

/** "Bakery: 3 of 4 mended", or "Bakery: mended and lit" when all four levels are cleared. */
export function mendedLine(b: number, stage: number): string {
  const name = BUILDINGS[b] ?? "";
  return stage >= LEVELS_PER_BUILDING ? `${name}: mended and lit` : `${name}: ${stage} of ${LEVELS_PER_BUILDING} mended`;
}

/** The four pips of building `b`: cleared levels are done, level `current` (1 to 36, 0 for none) is "now", the rest todo. */
export function pips(p: Progress, b: number, current: number): PipState[] {
  const out: PipState[] = [];
  for (let k = 0; k < LEVELS_PER_BUILDING; k++) {
    const n = b * LEVELS_PER_BUILDING + k + 1;
    out.push((p.stars[n - 1] ?? 0) > 0 ? "done" : n === current ? "now" : "todo");
  }
  return out;
}

/** "Next: Bakery, level 2 of 4": the line for level `n`, as what comes next. */
export const upNextLine = (n: number): string => `Next: ${levelLine(n).replace(": ", ", ")}`;

/** Title line: what Play will mend next, or the finished village. */
export function nextLine(p: Progress): string {
  return clearedCount(p) >= LEVEL_COUNT ? "The whole village is mended" : upNextLine(nextLevel(p));
}

/** Fraction of a building mended, 0 to 1. */
export const mendedFraction = (p: Progress, b: number): number => buildingStage(p, b) / LEVELS_PER_BUILDING;

/** Layers built while the repair animation runs: `before` at t = 0 up to `after` at t = 1 (ease out), or `after` at once when motion is reduced. */
export function repairStage(before: number, after: number, t: number, reducedMotion: boolean): number {
  if (reducedMotion) return after;
  const k = Math.min(1, Math.max(0, t));
  return before + (after - before) * (1 - (1 - k) ** 3);
}

/** True while the first-levels hints should show. */
export const showHints = (levelNo: number): boolean => levelNo >= 1 && levelNo <= HINT_LEVELS;
