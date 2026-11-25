import type { Progress } from "./progress";
import type { WorldRules } from "./sim/orbit";

/**
 * Background worlds. Each has its own palette and its own hazard schedule:
 * harder worlds bring satellites, laser gates and black holes in at lower run
 * scores. Worlds unlock by best score, so there is always a next place to reach.
 */
export interface WorldDef {
  id: string;
  name: string;
  /** Best score needed to open it. */
  unlockBest: number;
  bg: string;
  planet: string;
  glow: string;
  ring: string;
  ringActive: string;
  rules: WorldRules;
}

export const DEFAULT_WORLD = "home";

export const WORLDS: readonly WorldDef[] = [
  { id: "home", name: "Home Orbit", unlockBest: 0, bg: "#0b0f24", planet: "#5b6cff", glow: "#8f9bff", ring: "#2c3a7a", ringActive: "#4ad0ff", rules: { satelliteAt: 400, gateAt: 700, holeAt: 1000 } },
  { id: "ember", name: "Ember Belt", unlockBest: 600, bg: "#1f0f0c", planet: "#d1572e", glow: "#ff9a6b", ring: "#6b3320", ringActive: "#ffb347", rules: { satelliteAt: 250, gateAt: 450, holeAt: 800 } },
  { id: "void", name: "Void Rim", unlockBest: 1200, bg: "#140b24", planet: "#7a3fd1", glow: "#b98bff", ring: "#3f2a7a", ringActive: "#e08bff", rules: { satelliteAt: 150, gateAt: 300, holeAt: 500 } },
];

export function worldById(id: string): WorldDef {
  return WORLDS.find((w) => w.id === id) ?? WORLDS[0]!;
}

export function isWorldOpen(p: Progress, id: string): boolean {
  const w = WORLDS.find((x) => x.id === id);
  return !!w && p.best >= w.unlockBest;
}

/** Selects a world if it is open. Returns true if the choice changed. */
export function selectWorld(p: Progress, id: string): boolean {
  if (!isWorldOpen(p, id) || p.world === id) return false;
  p.world = id;
  return true;
}

/** The world to start a run in: the chosen one, or home if the save names one that is not open. */
export function activeWorld(p: Progress): WorldDef {
  return isWorldOpen(p, p.world) ? worldById(p.world) : worldById(DEFAULT_WORLD);
}

/** The next closed world, or undefined when all are open. */
export function nextWorld(p: Progress): WorldDef | undefined {
  return WORLDS.find((w) => p.best < w.unlockBest);
}
