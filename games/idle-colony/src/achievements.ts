import { totalBuildings } from "./goals";
import { BUILDINGS, UPGRADES, rockCapacity, type ColonyState } from "./sim/economy";

/**
 * Achievements: small, permanent marks for things the player has done. Pure predicates over the colony
 * state, so they are tested without a browser. They never block anything and never need an ad.
 */
export interface Achievement {
  id: string;
  name: string;
  /** One line saying how to earn it. */
  desc: string;
  earned(s: ColonyState): boolean;
}

const owns = (id: string) => (s: ColonyState) => (s.counts[BUILDINGS.findIndex((b) => b.id === id)] ?? 0) >= 1;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: "first-drone", name: "First drone", desc: "Buy a Drone", earned: owns("drone") },
  { id: "tapper", name: "Tapper", desc: "Tap the rock 100 times", earned: (s) => s.taps >= 100 },
  { id: "smelting", name: "Smelting", desc: "Buy a Smelter and start making metal", earned: owns("smelter") },
  { id: "metalworker", name: "Metalworker", desc: "Make 50 metal in total", earned: (s) => s.metalTotal >= 50 },
  { id: "upgraded", name: "Upgraded", desc: "Buy an upgrade with metal", earned: (s) => s.upgrades.some((u) => u > 0) },
  { id: "vein", name: "Struck a glint", desc: "Tap an ore glint before it fades", earned: (s) => s.glints >= 1 },
  { id: "prospector", name: "Prospector", desc: "Tap 10 ore glints", earned: (s) => s.glints >= 10 },
  { id: "halfway", name: "Halfway there", desc: "Mine half of a rock", earned: (s) => s.mined >= rockCapacity(s) / 2 },
  { id: "big-colony", name: "Full board", desc: "Fill every tile with a machine", earned: (s) => s.grid.length > 0 && totalBuildings(s) >= s.grid.length },
  { id: "fully-tuned", name: "Fully tuned", desc: "Buy every upgrade", earned: (s) => s.upgrades.length >= UPGRADES.length && s.upgrades.every((u) => u > 0) },
  { id: "thousand", name: "Thousand taps", desc: "Tap the rock 1,000 times", earned: (s) => s.taps >= 1000 },
  { id: "liftoff", name: "Liftoff", desc: "Launch the colony to a bigger rock", earned: (s) => s.launches >= 1 },
];

export function achievementById(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/** Awards every achievement whose condition now holds and is not yet earned. Returns the new ones, in list order. */
export function awardNew(s: ColonyState): Achievement[] {
  const fresh = ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.earned(s));
  for (const a of fresh) s.achievements.push(a.id);
  return fresh;
}
