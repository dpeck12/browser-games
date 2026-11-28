import type { Progress } from "./progress";
import type { Upgrades } from "./sim/types";

/**
 * The dock upgrades, bought with coins. Each has levels priced on a curve; the
 * base dock (all zero) is what every day is tuned for, so upgrades only ever
 * make a day easier and never feel required. Prices are checked against the
 * coins the bots earn in upgrades.test.ts.
 */
export type UpgradeId = keyof Upgrades;

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** What the next level does, per level number (1-based) as a short line. */
  levels: Array<{ cost: number; text: string }>;
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: "slots",
    name: "Bigger dock",
    levels: [
      { cost: 120, text: "Open a blocked corner slot" },
      { cost: 640, text: "Open the last blocked slot" },
    ],
  },
  {
    id: "tide",
    name: "Slower tide",
    levels: [
      { cost: 80, text: "Ships wait 10% longer" },
      { cost: 400, text: "Ships wait 20% longer" },
      { cost: 880, text: "Ships wait 30% longer" },
    ],
  },
  {
    id: "lucky",
    name: "Lucky crates",
    levels: [
      { cost: 100, text: "5% more crates arrive a tier up" },
      { cost: 480, text: "10% more crates arrive a tier up" },
      { cost: 1040, text: "15% more crates arrive a tier up" },
    ],
  },
  {
    id: "crane",
    name: "Dock crane",
    levels: [
      { cost: 240, text: "Merges a spare pair every 16 s" },
      { cost: 1040, text: "Merges a spare pair every 11 s" },
      { cost: 1920, text: "Merges a spare pair every 7 s" },
    ],
  },
];

export function defOf(id: UpgradeId): UpgradeDef {
  return UPGRADES.find((u) => u.id === id)!;
}

export const MAX_LEVELS = UPGRADES.reduce((n, u) => n + u.levels.length, 0);

/** Coins left to spend: everything earned minus everything spent. */
export function balance(p: Progress): number {
  return p.coins - p.spent;
}

export function levelOf(p: Progress, id: UpgradeId): number {
  return p.upgrades[id];
}

export function isMaxed(p: Progress, id: UpgradeId): boolean {
  return p.upgrades[id] >= defOf(id).levels.length;
}

/** Cost of the next level, or null when maxed. */
export function nextCost(p: Progress, id: UpgradeId): number | null {
  return isMaxed(p, id) ? null : defOf(id).levels[p.upgrades[id]]!.cost;
}

export function canAfford(p: Progress, id: UpgradeId): boolean {
  const c = nextCost(p, id);
  return c !== null && balance(p) >= c;
}

/** Buys the next level if there is one and the coins cover it. Returns true if bought. */
export function buyUpgrade(p: Progress, id: UpgradeId): boolean {
  const c = nextCost(p, id);
  if (c === null || balance(p) < c) return false;
  p.spent += c;
  p.upgrades[id]++;
  return true;
}

/** True if any upgrade can be bought right now (drives the "Upgrades" badge). */
export function anyAffordable(p: Progress): boolean {
  return UPGRADES.some((u) => canAfford(p, u.id));
}

/**
 * The one-tap offer on a won day's end screen (#259): while the player owns no upgrade at all and can afford the
 * cheapest first level, that upgrade (Slower tide, 80 coins). Once anything is bought it goes quiet.
 */
export function firstBuyOffer(p: Progress): UpgradeId | null {
  if (UPGRADES.some((u) => levelOf(p, u.id) > 0)) return null;
  const cheapest = UPGRADES.reduce((a, b) => (b.levels[0]!.cost < a.levels[0]!.cost ? b : a));
  return canAfford(p, cheapest.id) ? cheapest.id : null;
}

/** Total coins for every level of every upgrade. */
export function totalCost(): number {
  return UPGRADES.reduce((sum, u) => sum + u.levels.reduce((a, l) => a + l.cost, 0), 0);
}
