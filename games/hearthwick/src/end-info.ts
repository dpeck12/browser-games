import { KIND_NAMES } from "./levels";
import { overallProgress, type State } from "./sim/board";

/**
 * What the end panel says about a lost level: how close it was, in the words of the goal, and about how many more moves it
 * needed (design doc 1.6). Pure, so it is unit tested.
 */
export interface MissInfo {
  /** "So close: 4 Loaf short". */
  line: string;
  /** "About 2 more moves would do it", or "" when it was not close. */
  movesLine: string;
  /** Goal bar label ("88% of the goal") and its fill, 0 to 1. */
  bar: { label: string; fraction: number };
  /** Whole moves the closest estimate says were missing (0 if the goal was met). */
  movesShort: number;
}

/** A miss within this many moves is called close. */
export const CLOSE_MOVES = 5;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function missInfo(s: State): MissInfo {
  const parts: string[] = [];
  let movesShort = 0;
  s.level.goals.forEach((g, i) => {
    const done = s.progress[i] ?? 0;
    const left = Math.max(0, g.n - done);
    if (left === 0) return;
    if (g.type === "collect") parts.push(`${left} ${KIND_NAMES[g.kind]} short`);
    else if (g.type === "thaw") parts.push(`${left} frost to go`);
    else parts.push(`${plural(left, "lantern", "lanterns")} still up`);
    // Progress per move so far on this goal; a goal with none yet is called far.
    const rate = s.stats.moves > 0 ? done / s.stats.moves : 0;
    movesShort = Math.max(movesShort, rate > 0 ? Math.ceil(left / rate) : 99);
  });
  const fraction = overallProgress(s);
  const pct = Math.floor(fraction * 100);
  const close = movesShort > 0 && movesShort <= CLOSE_MOVES;
  return {
    line: parts.length > 0 ? `${close ? "So close" : "Not quite"}: ${parts.join(" and ")}` : "Out of moves",
    movesLine: close ? `About ${plural(movesShort, "more move", "more moves")} would do it` : "",
    bar: { label: `${pct}% of the goal`, fraction },
    movesShort,
  };
}

