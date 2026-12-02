import type { SafeStorage } from "@bg/core";
import { ACHIEVEMENTS } from "./achievements";
import { BUILDINGS, DOCTRINES, UPGRADES, doctrineEffects, gridDims, markMax, newColony, refreshLayout, rockCapacity, veinTiles, type ColonyState } from "./sim/economy";

/**
 * Saves. One key, one JSON object with a version number. Every older version
 * must keep loading (progress.test.ts holds a sample of each).
 *
 *   v1  milestone 1: { v: 1, ore, counts: { [id]: n }, lastSeen }
 *   v2  adds the rock (mined), launches and lifetime stats
 *   v3  adds metal, upgrades, veins tapped (now glints) and achievements
 *   v4  adds the doctrine chosen in each tier for the current rock
 *   v5  adds the crew assigned to each machine line (keyed by building id)
 *   v6  the factory grid (#305): the machine on each tile, by building id, replaces the counts; crew is gone
 *
 * Machine kinds are keyed by id, so reordering or adding kinds never shifts a saved machine onto the wrong kind.
 * Saves before v6 came from an economy with about ten times as many machines: `migrateCounts` converts them.
 */
export const SAVE_KEY = "colony";
export const SAVE_VERSION = 6;

export interface SaveV6 {
  v: 6;
  ore: number;
  mined: number;
  launches: number;
  totalMined: number;
  taps: number;
  /** Wall clock (ms) when the game last ran, for offline earnings. */
  lastSeen: number;
  metal: number;
  metalTotal: number;
  /** Bought upgrades by id (1 = bought). Keyed by id so adding or reordering upgrades is safe. */
  upgrades: Record<string, number>;
  /** Glints tapped (the key keeps its old name, `veins`). */
  veins: number;
  /** Ids of earned achievements. */
  achievements: string[];
  /** Option chosen in each doctrine tier for the current rock, or -1. */
  doctrine: number[];
  /** The machine on each tile of the board, by building id ("" = empty). */
  grid: string[];
  /** Ids of the machine kinds that have stood on the board on this rock (goals). */
  built: string[];
  /** Mark of each machine kind, by building id (0 = Mk1). */
  mk: Record<string, number>;
}

export interface Loaded {
  state: ColonyState;
  /** Wall clock (ms) of the last save, or null for a new game. */
  lastSeen: number | null;
}

export function toSave(s: ColonyState, nowMs: number): SaveV6 {
  return {
    v: SAVE_VERSION,
    ore: s.ore,
    mined: s.mined,
    launches: s.launches,
    totalMined: s.totalMined,
    taps: s.taps,
    lastSeen: nowMs,
    metal: s.metal,
    metalTotal: s.metalTotal,
    upgrades: Object.fromEntries(UPGRADES.map((u, i) => [u.id, s.upgrades[i] ?? 0])),
    veins: s.glints,
    achievements: [...s.achievements],
    doctrine: [...s.doctrine],
    grid: s.grid.map((k) => BUILDINGS[k]?.id ?? ""),
    built: BUILDINGS.filter((_, i) => (s.built[i] ?? 0) > 0).map((b) => b.id),
    mk: Object.fromEntries(BUILDINGS.map((b, i) => [b.id, s.mk[i] ?? 0])),
  };
}

/** Machines per kind in an old save become about a tenth as many (each one now makes about ten times as much). */
const OLD_PER_NEW = 10;
/** Ore in the first rock before the factory grid; older saves counted ore on that scale. */
const OLD_ROCK_SIZE = 460_000_000;
const OLD_ROCK_GROWTH = 6;

/**
 * Lays old per-kind counts on the new board: a tenth as many (rounded up), dearest kind first, on vein tiles first and then in reading
 * order. What does not fit is dropped (the cheapest kinds go first). The player rearranges from there.
 */
export function migrateCounts(counts: readonly number[], launches: number): number[] {
  const { cols, rows } = gridDims(launches);
  const grid = Array.from({ length: cols * rows }, () => -1);
  const veins = veinTiles(launches);
  const order = [...veins, ...grid.map((_, i) => i).filter((i) => !veins.includes(i))];
  let at = 0;
  for (let k = BUILDINGS.length - 1; k >= 0; k--) {
    const n = Math.ceil((counts[k] ?? 0) / OLD_PER_NEW);
    for (let i = 0; i < n && at < order.length; i++) grid[order[at++]!] = k;
  }
  return grid;
}

/** Reads any known save version (or garbage) into a valid state. */
export function fromSave(raw: unknown): Loaded {
  if (!raw || typeof raw !== "object") return { state: newColony(), lastSeen: null };
  const r = raw as Record<string, unknown>;
  const state = newColony();
  state.ore = num(r.ore);
  state.launches = Math.floor(num(r.launches));
  state.taps = Math.floor(num(r.taps));
  // v1 had no rock: count what it held as mined from the first rock.
  state.mined = r.v === 1 ? state.ore : num(r.mined);
  state.totalMined = Math.max(num(r.totalMined), state.mined);
  // v3 fields: older saves have none, so they start with no metal, upgrades or achievements.
  state.metal = num(r.metal);
  state.metalTotal = Math.max(num(r.metalTotal), state.metal);
  const ups = (r.upgrades && typeof r.upgrades === "object" ? r.upgrades : {}) as Record<string, unknown>;
  state.upgrades = UPGRADES.map((u) => (num(ups[u.id]) > 0 ? 1 : 0));
  state.glints = Math.floor(num(r.veins));
  const known = new Set(ACHIEVEMENTS.map((a) => a.id));
  state.achievements = Array.isArray(r.achievements) ? [...new Set(r.achievements.filter((id): id is string => typeof id === "string" && known.has(id)))] : [];
  // v4: the doctrine for this rock. Older saves had none; an out-of-range choice is dropped.
  const d = Array.isArray(r.doctrine) ? r.doctrine : [];
  state.doctrine = DOCTRINES.map((tier, t) => (Number.isInteger(d[t]) && (d[t] as number) >= 0 && (d[t] as number) < tier.options.length ? (d[t] as number) : -1));
  const oldFormat = typeof r.v === "number" && r.v >= 1 && r.v <= 5;
  if (oldFormat) {
    // Before v6: machine counts on the old scale. Convert them, and put ore and rock progress on the new rock's scale (same share mined).
    const counts = (r.counts && typeof r.counts === "object" ? r.counts : {}) as Record<string, unknown>;
    state.grid = migrateCounts(BUILDINGS.map((b) => Math.floor(num(counts[b.id]))), state.launches);
    const oldCap = OLD_ROCK_SIZE * OLD_ROCK_GROWTH ** state.launches * doctrineEffects(state).rockMult;
    refreshLayout(state);
    const scale = rockCapacity(state) / oldCap;
    state.ore *= scale;
    state.mined = Math.min(state.mined * scale, rockCapacity(state));
    state.totalMined = Math.max(state.totalMined, state.mined);
  } else {
    // v6: the board, by building id. A short or junk grid is read as far as it goes; unknown ids are empty tiles.
    const g = Array.isArray(r.grid) ? r.grid : [];
    state.grid = Array.from({ length: gridDims(state.launches).cols * gridDims(state.launches).rows }, (_, i) => BUILDINGS.findIndex((b) => b.id === g[i]));
  }
  const mk = (r.mk && typeof r.mk === "object" ? r.mk : {}) as Record<string, unknown>;
  state.mk = BUILDINGS.map((b) => Math.min(markMax(state.launches), Math.floor(num(mk[b.id]))));
  if (Array.isArray(r.built)) state.built = BUILDINGS.map((b) => (r.built as unknown[]).includes(b.id) ? 1 : 0);
  refreshLayout(state);
  const lastSeen = typeof r.lastSeen === "number" && Number.isFinite(r.lastSeen) ? r.lastSeen : null;
  return { state, lastSeen };
}

export function loadColony(storage: SafeStorage): Loaded {
  return fromSave(storage.get<unknown>(SAVE_KEY, null));
}

export function saveColony(storage: SafeStorage, s: ColonyState, nowMs: number): void {
  storage.set(SAVE_KEY, toSave(s, nowMs));
}

function num(x: unknown): number {
  return typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0;
}
