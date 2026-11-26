import { goalFraction, type EndGoal } from "@bg/core";
import type { Progress } from "./progress";
import { UPGRADES, balance, nextCost } from "./upgrades";

/**
 * The day-end progress bar: coins towards the cheapest dock upgrade that is not maxed. When the player can
 * already afford it, the bar is full and says so. Null when every upgrade is maxed.
 */
export function endGoal(p: Progress): EndGoal | null {
  let best: { name: string; cost: number } | null = null;
  for (const u of UPGRADES) {
    const cost = nextCost(p, u.id);
    if (cost !== null && (!best || cost < best.cost)) best = { name: u.name, cost };
  }
  if (!best) return null;
  const have = balance(p);
  const label = have >= best.cost ? `Ready to buy: ${best.name}` : `Next upgrade: ${best.name}   ${have} / ${best.cost} coins`;
  return { label, fraction: goalFraction(have, best.cost) };
}
