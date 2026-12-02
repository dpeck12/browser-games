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

/** Machines on the board right now (resets on launch). */
export function totalBuildings(s: ColonyState): number {
  return s.counts.reduce((a, b) => a + b, 0);
}

/** A burst of celebration every this many purchases. */
export const MILESTONE_EVERY = 5;

export function isPurchaseMilestone(total: number): boolean {
  return total > 0 && total % MILESTONE_EVERY === 0;
}

const first = (index: number, label: string): Goal => ({
  label,
  done: (s) => (s.built[index] ?? 0) > 0,
  // Before the first one is bought, progress is how much of the price is saved up.
  progress: (s) => ((s.built[index] ?? 0) > 0 ? 1 : Math.min(1, s.ore / costOf(s, index))),
});

const buildings = (n: number): Goal => ({
  label: `${n} built`,
  done: (s) => totalBuildings(s) >= n,
  progress: (s) => Math.min(1, totalBuildings(s) / n),
});

const mined = (fraction: number, label: string): Goal => ({
  label,
  done: (s) => s.mined >= rockCapacity(s) * fraction,
  progress: (s) => Math.min(1, s.mined / (rockCapacity(s) * fraction)),
});

/** A Mark goal: the best Mark of any kind reaches `level` (Mk1 is level 0). */
const mark = (level: number, label: string): Goal => ({
  label,
  done: (s) => Math.max(0, ...s.mk) >= level,
  progress: (s) => Math.min(1, Math.max(0, ...s.mk) / level),
});

const DRONE = BUILDINGS.findIndex((b) => b.id === "drone");
const SMELTER = BUILDINGS.findIndex((b) => b.id === "smelter");
const HABITAT = BUILDINGS.findIndex((b) => b.id === "habitat");
const DRILL = BUILDINGS.findIndex((b) => b.id === "drill");

export const GOALS: readonly Goal[] = [
  first(DRONE, "Buy Drone"),
  buildings(3),
  first(SMELTER, "Buy Smelter"),
  buildings(6),
  first(HABITAT, "Buy Habitat"),
  buildings(10),
  first(DRILL, "Buy Drill"),
  buildings(15),
  mark(1, "First Mark"),
  buildings(20),
  mark(4, "Mark Mk5"),
  mined(0.0001, "0.01% mined"),
  mark(7, "Mark Mk8"),
  mined(0.0003, "0.03% mined"),
  mark(10, "Mark Mk11"),
  mined(0.001, "0.1% mined"),
  mined(0.003, "0.3% mined"),
  mined(0.01, "1% mined"),
  mined(0.02, "2% mined"),
  mined(0.04, "4% mined"),
  mined(0.08, "8% mined"),
  mined(0.15, "15% mined"),
  mined(0.25, "25% mined"),
  mined(0.4, "40% mined"),
  mined(0.6, "60% mined"),
  mined(0.8, "80% mined"),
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
