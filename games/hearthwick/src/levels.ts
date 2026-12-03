import { Rng, hashSeed } from "@bg/core";
import { COLS, idx, type Goal, type LevelDef, type Plant } from "./sim/board";

/**
 * The 36 levels of the first region, as data (design doc 1.5). Each row is what the level asks for; positions of frost, drift
 * and lanterns come from the level's own seed, so a level looks the same every time. A level is accepted only when the greedy
 * bot clears it between 55% and 95% of seeds (levels.test.ts).
 *
 * Goal letters: cN collects N tiles of the level's kind, t thaws every frost tile, l brings every lantern down.
 */
export const LEVEL_COUNT = 36;
export const LEVELS_PER_BUILDING = 4;

export const BUILDINGS = ["Bakery", "Well", "Inn", "Chapel", "Smithy", "Mill", "Library", "Market", "Clock Tower"] as const;

export interface Spec {
  kinds: number;
  moves: number;
  goals: string;
  frost?: number;
  drift?: number;
  lanterns?: number;
  /** Rows lanterns start in. Default 3 to 4; lower rows (4 to 5) where another goal shares the moves. */
  lanternRows?: [number, number];
  plant?: Plant;
}

export const LEVEL_SPECS: readonly Spec[] = [
  // Bakery: four kinds, one goal, no obstacles. Level 3 teaches the Rope.
  { kinds: 4, moves: 24, goals: "c36" },
  { kinds: 4, moves: 22, goals: "c34" },
  { kinds: 4, moves: 22, goals: "c32", plant: "rope" },
  { kinds: 4, moves: 22, goals: "c43" },
  // Well: the Bell (level 5), then frost (level 7).
  { kinds: 4, moves: 22, goals: "c45", plant: "bell" },
  { kinds: 4, moves: 22, goals: "c45" },
  { kinds: 4, moves: 16, goals: "t", frost: 12 },
  { kinds: 4, moves: 24, goals: "c48", frost: 4 },
  // Inn: the fifth kind (level 9), the Hearth (level 11), two special tiles swapped together (level 12).
  { kinds: 5, moves: 24, goals: "c28" },
  { kinds: 5, moves: 20, goals: "t", frost: 13 },
  { kinds: 5, moves: 24, goals: "c29", plant: "hearth" },
  { kinds: 5, moves: 24, goals: "c37", frost: 4, plant: "combo" },
  // Chapel: drift (level 13).
  { kinds: 5, moves: 24, goals: "c27", drift: 3 },
  { kinds: 5, moves: 20, goals: "t", frost: 13, drift: 2 },
  { kinds: 5, moves: 24, goals: "c28", drift: 4 },
  { kinds: 5, moves: 22, goals: "c25", frost: 6 },
  // Smithy: lanterns (level 17).
  { kinds: 5, moves: 31, goals: "l", lanterns: 3 },
  { kinds: 5, moves: 32, goals: "l", lanterns: 3, drift: 1 },
  { kinds: 5, moves: 32, goals: "l", lanterns: 3, drift: 2 },
  { kinds: 5, moves: 24, goals: "c27", frost: 6, drift: 3 },
  // Mill.
  { kinds: 5, moves: 26, goals: "l", lanterns: 3 },
  { kinds: 5, moves: 20, goals: "t", frost: 11, drift: 3 },
  { kinds: 5, moves: 24, goals: "c26", frost: 6, drift: 3 },
  { kinds: 5, moves: 32, goals: "l", lanterns: 3, frost: 2 },
  // Library: the sixth kind and two goals at once (level 25).
  { kinds: 6, moves: 21, goals: "c12+t", frost: 5 },
  { kinds: 6, moves: 28, goals: "c12+l", lanterns: 2, lanternRows: [4, 5] },
  { kinds: 6, moves: 34, goals: "t+l", frost: 2, lanterns: 2, lanternRows: [4, 5] },
  { kinds: 6, moves: 20, goals: "c14+t", frost: 8, drift: 2 },
  // Market.
  { kinds: 6, moves: 30, goals: "c12+l", lanterns: 2, drift: 1, lanternRows: [4, 5] },
  { kinds: 6, moves: 34, goals: "t+l", frost: 3, lanterns: 2, lanternRows: [4, 5] },
  { kinds: 6, moves: 30, goals: "c14+t", frost: 8, drift: 3 },
  { kinds: 6, moves: 32, goals: "c10+l", lanterns: 2, drift: 2, lanternRows: [4, 5] },
  // Clock Tower: every obstacle, two goals.
  { kinds: 6, moves: 27, goals: "c14+t", frost: 8, drift: 3 },
  { kinds: 6, moves: 32, goals: "t+l", frost: 2, lanterns: 2, drift: 1, lanternRows: [4, 5] },
  { kinds: 6, moves: 28, goals: "c14+l", lanterns: 2, drift: 2, lanternRows: [4, 5] },
  { kinds: 6, moves: 32, goals: "c8+t+l", frost: 2, lanterns: 2, lanternRows: [4, 5] },
];

function pickCells(rng: Rng, n: number, rows: [number, number], taken: Set<number>, apart: boolean): number[] {
  const out: number[] = [];
  for (let guard = 0; out.length < n && guard < 500; guard++) {
    const x = rng.int(0, COLS - 1);
    const y = rng.int(rows[0], rows[1]);
    const i = idx(x, y);
    if (taken.has(i)) continue;
    if (apart && [...out, ...taken].some((o) => Math.abs((o % COLS) - x) + Math.abs(Math.floor(o / COLS) - y) < 2)) continue;
    out.push(i);
    taken.add(i);
  }
  return out;
}

export function buildLevel(id: number, spec: Spec): LevelDef {
  const seed = hashSeed(`hearthwick:level:${id}`);
  const rng = new Rng(seed);
  const taken = new Set<number>();
  // A taught board keeps its bottom rows free for the planted swap.
  const low = spec.plant ? 3 : 5;
  const drift = pickCells(rng, spec.drift ?? 0, [1, low], taken, true);
  const lanterns = pickCells(rng, spec.lanterns ?? 0, spec.plant ? [1, 2] : (spec.lanternRows ?? [3, 4]), taken, false);
  const frost = pickCells(rng, spec.frost ?? 0, [0, 6], new Set(taken), false);
  const kind = id % spec.kinds;
  const goals: Goal[] = spec.goals.split("+").map((g) => {
    if (g === "t") return { type: "thaw", n: frost.length };
    if (g === "l") return { type: "lantern", n: lanterns.length };
    return { type: "collect", kind, n: Number(g.slice(1)) };
  });
  return { id, kinds: spec.kinds, moves: spec.moves, goals, frost, drift, lanterns, seed, plant: spec.plant };
}

export const LEVELS: readonly LevelDef[] = LEVEL_SPECS.map((spec, i) => buildLevel(i + 1, spec));

/** The daily board: a seeded board, 25 moves, no goal. The run is a score race against yourself. */
export function dailyLevel(seed: number): LevelDef {
  return { id: 0, kinds: 5, moves: 25, goals: [], frost: [], drift: [], lanterns: [], seed };
}

export const levelOf = (n: number): LevelDef => LEVELS[Math.min(LEVEL_COUNT, Math.max(1, n)) - 1]!;

/** Which building a level belongs to (0 to 8), and its place in the building (0 to 3). */
export const buildingOf = (n: number): number => Math.floor((n - 1) / LEVELS_PER_BUILDING);
export const stageOf = (n: number): number => (n - 1) % LEVELS_PER_BUILDING;

/** A short line for the HUD: "Collect 14 Loaf", "Thaw 9 frost", "Bring 3 lanterns down". */
export const KIND_NAMES = ["Log", "Wool", "Loaf", "Slate", "Pine", "Berry"] as const;

export function goalText(g: Goal): string {
  if (g.type === "collect") return `Collect ${g.n} ${KIND_NAMES[g.kind]}`;
  if (g.type === "thaw") return `Thaw ${g.n} frost`;
  return `Bring ${g.n} ${g.n === 1 ? "lantern" : "lanterns"} down`;
}
