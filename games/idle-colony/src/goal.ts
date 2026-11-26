import { goalFraction, type EndGoal } from "@bg/core";
import { UPGRADES, type ColonyState } from "./sim/economy";

/**
 * The launch-screen progress bar: metal towards the cheapest upgrade not yet bought. Full and "Ready" when the
 * player can already afford it. Null when every upgrade is bought.
 */
export function endGoal(s: Pick<ColonyState, "metal" | "upgrades">): EndGoal | null {
  let best: { name: string; cost: number } | null = null;
  UPGRADES.forEach((u, i) => {
    if ((s.upgrades[i] ?? 0) > 0) return;
    if (!best || u.cost < best.cost) best = { name: u.name, cost: u.cost };
  });
  if (!best) return null;
  const { name, cost } = best as { name: string; cost: number };
  const have = Math.floor(s.metal);
  return { label: have >= cost ? `Ready to buy: ${name}` : `Next upgrade: ${name}   ${have} / ${cost} metal`, fraction: goalFraction(have, cost) };
}
