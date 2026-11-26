import { goalFraction, type EndGoal } from "@bg/core";
import type { Progress } from "./progress";
import { nextGate, totalStars } from "./stars";
import type { Level } from "./sim/types";

/** The result-screen progress bar: stars towards the next world's gate. Null when every world is open. */
export function endGoal(p: Progress, levels: readonly Level[]): EndGoal | null {
  const gate = nextGate(p, levels);
  if (!gate) return null;
  const have = totalStars(p, levels);
  return { label: `World ${gate.world} opens at ${gate.stars} stars   ★ ${Math.min(have, gate.stars)} / ${gate.stars}`, fraction: goalFraction(have, gate.stars) };
}
