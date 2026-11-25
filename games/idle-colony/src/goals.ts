import { BUILDINGS, costOf, rockCapacity, type ColonyState } from "./sim/economy";

/**
 * First-session goals. The HUD shows the first goal that is not done plus the
 * next two, so the player always sees where they are heading. Pure functions of
 * the colony state, so they are tested without a browser. Goals never block
 * anything: they only describe what the player is already doing.
 */

export interface Goal {
  /** Short label for the HUD chip (about 15 characters at most). */
  label: string;
  done(s: ColonyState): boolean;
  /** 0 to 1 progress toward this goal. */
  progress(s: ColonyState): number;
}

/** Buildings owned right now (resets on launch). */
export function totalBuildings(s: ColonyState): number {
  return s.counts.reduce((a, b) => a + b, 0);
}

/** A burst of celebration every this many purchases. */
export const MILESTONE_EVERY = 10;

export function isPurchaseMilestone(total: number): boolean {
  return total > 0 && total % MILESTONE_EVERY === 0;
}

const first = (index: number, label: string): Goal => ({
  label,
  done: (s) => (s.counts[index] ?? 0) >= 1,
  // Before the first one is bought, progress is how much of the price is saved up.
  progress: (s) => ((s.counts[index] ?? 0) >= 1 ? 1 : Math.min(1, s.ore / costOf(s, index))),
});

const buildings = (n: number): Goal => ({
  label: `${n} buildings`,
  done: (s) => totalBuildings(s) >= n,
  progress: (s) => Math.min(1, totalBuildings(s) / n),
});

const mined = (fraction: number, label: string): Goal => ({
  label,
  done: (s) => s.mined >= rockCapacity(s) * fraction,
  progress: (s) => Math.min(1, s.mined / (rockCapacity(s) * fraction)),
});

const DRONE = BUILDINGS.findIndex((b) => b.id === "drone");
const SMELTER = BUILDINGS.findIndex((b) => b.id === "smelter");
const HABITAT = BUILDINGS.findIndex((b) => b.id === "habitat");
const DRILL = BUILDINGS.findIndex((b) => b.id === "drill");

export const GOALS: readonly Goal[] = [
  first(DRONE, "Buy a Drone"),
  buildings(5),
  first(SMELTER, "Buy a Smelter"),
  buildings(15),
  first(HABITAT, "Buy a Habitat"),
  buildings(30),
  first(DRILL, "Buy Deep Drill"),
  buildings(60),
  mined(0.01, "1% mined"),
  buildings(100),
  mined(0.05, "5% mined"),
  mined(0.1, "10% mined"),
  mined(0.15, "15% mined"),
  mined(0.2, "20% mined"),
  mined(0.3, "30% mined"),
  mined(0.4, "40% mined"),
  mined(0.5, "50% mined"),
  mined(0.6, "60% mined"),
  mined(0.7, "70% mined"),
  mined(0.8, "80% mined"),
  mined(0.9, "90% mined"),
  mined(0.95, "95% mined"),
  mined(1, "Launch!"),
];

/** Index of the first goal that is not done, or GOALS.length when all are. */
export function currentGoal(s: ColonyState): number {
  const i = GOALS.findIndex((g) => !g.done(s));
  return i < 0 ? GOALS.length : i;
}

/** The current goal and the next two (fewer at the end of the list). */
export function visibleGoals(s: ColonyState): { goal: Goal; progress: number }[] {
  const i = currentGoal(s);
  return GOALS.slice(i, i + 3).map((goal, k) => ({ goal, progress: k === 0 ? goal.progress(s) : 0 }));
}

/** "0.4%" under 10 percent, "37%" above: the first rock is huge, so early progress is tiny. */
export function formatPercent(fraction: number): string {
  const p = Math.max(0, Math.min(1, fraction)) * 100;
  if (p >= 99.95) return "100%";
  return p < 10 ? `${(Math.floor(p * 10) / 10).toFixed(1)}%` : `${Math.floor(p)}%`;
}
