import { goalFraction, type EndGoal } from "@bg/core";
import type { Progress } from "./progress";
import { balance, nextUnlock } from "./shop";

/** The end-of-run progress bar: stardust towards the cheapest hangar item not yet owned. Null when everything is owned. */
export function endGoal(p: Progress): EndGoal | null {
  const next = nextUnlock(p);
  if (!next) return null;
  const have = balance(p);
  return { label: `Next: ${next.name}   ◆ ${Math.min(have, next.price)} / ${next.price}`, fraction: goalFraction(have, next.price) };
}
