import type { Group, MapDef } from "./sim/battle";

const g = (kind: Group["kind"], count: number, lane: number, at: number, gap: number): Group => ({
  kind,
  count,
  lane,
  at,
  gap,
});

/**
 * The prototype's one map. Lanes in degrees, 0 = right, 90 = down. Waves add
 * a direction or an enemy type at a time so the screen stays readable.
 */
export const MAP: MapDef = {
  id: "crossroads",
  name: "Crossroads",
  lanes: [0, 180, 270, 60, 130, 225],
  waves: [
    // 1: one lane, straight at the starting cannon.
    [g("grunt", 4, 0, 0.5, 2.2)],
    // 2: a second side: the player has to spin.
    [g("grunt", 5, 0, 0.5, 1.8), g("grunt", 4, 1, 6, 1.8)],
    // 3: runners arrive.
    [g("grunt", 6, 2, 0.5, 1.5), g("runner", 6, 0, 5, 0.8)],
    // 4: first brute.
    [g("brute", 2, 1, 0.5, 5), g("grunt", 8, 3, 3, 1.2)],
    // 5: three sides at once.
    [g("runner", 8, 2, 0.5, 0.7), g("grunt", 8, 4, 2, 1.1), g("grunt", 6, 0, 8, 1)],
    // 6: brutes behind a grunt screen.
    [g("grunt", 10, 5, 0.5, 0.9), g("brute", 3, 5, 6, 3), g("runner", 8, 3, 9, 0.6)],
    // 7: pincer.
    [g("runner", 10, 0, 0.5, 0.5), g("runner", 10, 1, 0.5, 0.5), g("brute", 3, 2, 8, 3)],
    // 8: everything, four lanes.
    [g("grunt", 12, 3, 0.5, 0.8), g("brute", 4, 4, 3, 2.5), g("runner", 12, 5, 7, 0.45), g("grunt", 8, 1, 12, 0.8)],
    // 9: brute march.
    [g("brute", 6, 0, 0.5, 2), g("brute", 4, 2, 6, 2.5), g("runner", 14, 1, 10, 0.4)],
    // 10: the siege.
    [
      g("grunt", 14, 2, 0.5, 0.6),
      g("runner", 14, 4, 4, 0.4),
      g("brute", 5, 0, 6, 2),
      g("brute", 4, 3, 12, 2.2),
      g("grunt", 12, 5, 16, 0.6),
    ],
  ],
};

/** Waves in the quick run: the first five, up to the "three sides at once" wave. */
export const QUICK_WAVES = 5;

/**
 * The shorter first run: the same map and seeds, only the first QUICK_WAVES
 * waves, so a win takes about a third of the time. Same `id`, so waves replay
 * exactly as in the full run.
 */
export const MAP_QUICK: MapDef = { ...MAP, name: "Crossroads (quick)", waves: MAP.waves.slice(0, QUICK_WAVES) };

export const mapFor = (quick: boolean): MapDef => (quick ? MAP_QUICK : MAP);
