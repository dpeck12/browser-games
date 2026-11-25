import type { MetaBonus } from "./sim/arena";

/** Permanent upgrades bought with coins between runs. Each has 5 levels; the price rises with each. */
export type MetaId = keyof MetaBonus;

export interface MetaItem {
  id: MetaId;
  name: string;
  text: string;
  max: number;
  /** Price of level 1; level n costs base * n * (n + 1) / 2. */
  base: number;
}

export const META: readonly MetaItem[] = [
  { id: "hp", name: "Thick skin", text: "+1 starting health", max: 5, base: 8 },
  { id: "damage", name: "Sharp start", text: "+10% damage", max: 5, base: 8 },
  { id: "speed", name: "Quick start", text: "+4% move speed", max: 5, base: 6 },
  { id: "magnet", name: "Wide pull", text: "Gems come from further", max: 5, base: 5 },
];

export interface Progress {
  coins: number;
  levels: MetaBonus;
  bestTime: number;
  bestKills: number;
  runs: number;
  wins: number;
}

export const emptyProgress = (): Progress => ({ coins: 0, levels: { hp: 0, damage: 0, speed: 0, magnet: 0 }, bestTime: 0, bestKills: 0, runs: 0, wins: 0 });

/** Tolerates a missing or older save. */
export function normalise(raw: Partial<Progress> | null | undefined): Progress {
  const e = emptyProgress();
  if (!raw) return e;
  return {
    coins: Math.max(0, raw.coins ?? 0),
    levels: { ...e.levels, ...(raw.levels ?? {}) },
    bestTime: raw.bestTime ?? 0,
    bestKills: raw.bestKills ?? 0,
    runs: raw.runs ?? 0,
    wins: raw.wins ?? 0,
  };
}

export function price(item: MetaItem, currentLevel: number): number {
  const n = currentLevel + 1;
  return (item.base * n * (n + 1)) / 2;
}

export function nextPrice(p: Progress, id: MetaId): number | null {
  const item = META.find((m) => m.id === id)!;
  return p.levels[id] >= item.max ? null : price(item, p.levels[id]);
}

export function buy(p: Progress, id: MetaId): boolean {
  const cost = nextPrice(p, id);
  if (cost === null || p.coins < cost) return false;
  p.coins -= cost;
  p.levels[id]++;
  return true;
}

export function recordRun(p: Progress, time: number, kills: number, won: boolean, coins: number): void {
  p.runs++;
  if (won) p.wins++;
  p.coins += coins;
  p.bestTime = Math.max(p.bestTime, time);
  p.bestKills = Math.max(p.bestKills, kills);
}
