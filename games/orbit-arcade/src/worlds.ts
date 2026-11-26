import { darken } from "@bg/core";
import type { Progress } from "./progress";
import { theme } from "./theme";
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

const { colors, materials } = theme;

/** Mixes two #rrggbb colours: t = 0 gives a, t = 1 gives b. */
function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const c = (shift: number) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t);
  return "#" + [16, 8, 0].map((s) => c(s).toString(16).padStart(2, "0")).join("");
}

// Each world's palette is the theme's own colours, pulled toward one material:
// home is the plain theme (water planet), ember leans to fire and gold, void to crystal and brick.
export const WORLDS: readonly WorldDef[] = [
  { id: "home", name: "Home Orbit", unlockBest: 0, bg: colors.bg, planet: materials.water!, glow: colors.accent, ring: colors.secondary, ringActive: colors.accent, rules: { satelliteAt: 400, gateAt: 700, holeAt: 1000 } },
  { id: "ember", name: "Ember Belt", unlockBest: 600, bg: darken(mix(colors.bg, materials.fire!, 0.22), 0.45), planet: darken(materials.fire!, 0.25), glow: colors.primary, ring: mix(colors.secondary, materials.fire!, 0.45), ringActive: colors.primary, rules: { satelliteAt: 250, gateAt: 450, holeAt: 800 } },
  { id: "void", name: "Void Rim", unlockBest: 1200, bg: darken(mix(colors.bg, materials.crystal!, 0.25), 0.4), planet: materials.crystal!, glow: mix(materials.crystal!, colors.text, 0.35), ring: mix(colors.secondary, materials.crystal!, 0.5), ringActive: materials.brick!, rules: { satelliteAt: 150, gateAt: 300, holeAt: 500 } },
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

/** Best score at which the new-save easing has fully worn off (this is where Ember Belt opens). */
export const EASE_UNTIL_BEST = 600;
/** How much later the score-gated hazards arrive for a brand-new save (1.6 = 60% later). */
export const NEW_SAVE_STRETCH = 1.6;

/**
 * The hazard schedule for the next run. A brand-new save gets the world's thresholds stretched by
 * NEW_SAVE_STRETCH, and the stretch fades out smoothly as the best score rises to EASE_UNTIL_BEST, so
 * the first run is gentle and there is no step in difficulty when the player improves (#148).
 */
export function rulesFor(p: Progress): WorldRules {
  const base = activeWorld(p).rules;
  const k = 1 + (NEW_SAVE_STRETCH - 1) * Math.max(0, 1 - p.best / EASE_UNTIL_BEST);
  return { satelliteAt: Math.round(base.satelliteAt * k), gateAt: Math.round(base.gateAt * k), holeAt: Math.round(base.holeAt * k) };
}
