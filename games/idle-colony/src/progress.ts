import type { SafeStorage } from "@bg/core";
import { ACHIEVEMENTS } from "./achievements";
import { BUILDINGS, DOCTRINES, UPGRADES, newColony, trimCrew, type ColonyState } from "./sim/economy";

/**
 * Saves. One key, one JSON object with a version number. Every older version
 * must keep loading (progress.test.ts holds a sample of each).
 *
 *   v1  milestone 1: { v: 1, ore, counts: { [id]: n }, lastSeen }
 *   v2  adds the rock (mined), launches and lifetime stats
 *   v3  adds metal, upgrades, veins tapped and achievements
 *   v4  adds the doctrine chosen in each tier for the current rock
 *   v5  adds the crew assigned to each machine line (keyed by building id)
 *
 * Building counts are keyed by id, so reordering or adding buildings never
 * shifts a saved count onto the wrong building.
 */
export const SAVE_KEY = "colony";
export const SAVE_VERSION = 5;

export interface SaveV5 {
  v: 5;
  ore: number;
  mined: number;
  counts: Record<string, number>;
  launches: number;
  totalMined: number;
  taps: number;
  /** Wall clock (ms) when the game last ran, for offline earnings. */
  lastSeen: number;
  metal: number;
  metalTotal: number;
  /** Bought upgrades by id (1 = bought). Keyed by id so adding or reordering upgrades is safe. */
  upgrades: Record<string, number>;
  veins: number;
  /** Ids of earned achievements. */
  achievements: string[];
  /** Option chosen in each doctrine tier for the current rock, or -1. */
  doctrine: number[];
  /** Crew assigned per machine line, by building id. Keyed by id so adding or reordering lines is safe. */
  crew: Record<string, number>;
}

export interface Loaded {
  state: ColonyState;
  /** Wall clock (ms) of the last save, or null for a new game. */
  lastSeen: number | null;
}

export function toSave(s: ColonyState, nowMs: number): SaveV5 {
  const counts: Record<string, number> = {};
  BUILDINGS.forEach((b, i) => (counts[b.id] = s.counts[i] ?? 0));
  return {
    v: SAVE_VERSION,
    ore: s.ore,
    mined: s.mined,
    counts,
    launches: s.launches,
    totalMined: s.totalMined,
    taps: s.taps,
    lastSeen: nowMs,
    metal: s.metal,
    metalTotal: s.metalTotal,
    upgrades: Object.fromEntries(UPGRADES.map((u, i) => [u.id, s.upgrades[i] ?? 0])),
    veins: s.veins,
    achievements: [...s.achievements],
    doctrine: [...s.doctrine],
    crew: Object.fromEntries(BUILDINGS.map((b, i) => [b.id, s.crew[i] ?? 0])),
  };
}

/** Reads any known save version (or garbage) into a valid state. */
export function fromSave(raw: unknown): Loaded {
  if (!raw || typeof raw !== "object") return { state: newColony(), lastSeen: null };
  const r = raw as Record<string, unknown>;
  const state = newColony();
  const counts = (r.counts && typeof r.counts === "object" ? r.counts : {}) as Record<string, unknown>;
  state.counts = BUILDINGS.map((b) => Math.floor(num(counts[b.id])));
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
  state.veins = Math.floor(num(r.veins));
  const known = new Set(ACHIEVEMENTS.map((a) => a.id));
  state.achievements = Array.isArray(r.achievements) ? [...new Set(r.achievements.filter((id): id is string => typeof id === "string" && known.has(id)))] : [];
  // v4: the doctrine for this rock. Older saves had none; an out-of-range choice is dropped.
  const d = Array.isArray(r.doctrine) ? r.doctrine : [];
  state.doctrine = DOCTRINES.map((tier, t) => (Number.isInteger(d[t]) && (d[t] as number) >= 0 && (d[t] as number) < tier.options.length ? (d[t] as number) : -1));
  // v5: crew per line. Older saves had none (all unassigned). Loaded crew is working at once, and never exceeds the pool.
  const crew = (r.crew && typeof r.crew === "object" ? r.crew : {}) as Record<string, unknown>;
  state.crew = BUILDINGS.map((b) => Math.floor(num(crew[b.id])));
  trimCrew(state);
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
