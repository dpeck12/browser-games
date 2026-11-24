import type { SafeStorage } from "@bg/core";
import { BUILDINGS, newColony, type ColonyState } from "./sim/economy";

/**
 * Saves. One key, one JSON object with a version number. Every older version
 * must keep loading (progress.test.ts holds a sample of each).
 *
 *   v1  milestone 1: { v: 1, ore, counts: { [id]: n }, lastSeen }
 *   v2  adds the rock (mined), launches and lifetime stats
 *
 * Building counts are keyed by id, so reordering or adding buildings never
 * shifts a saved count onto the wrong building.
 */
export const SAVE_KEY = "colony";
export const SAVE_VERSION = 2;

export interface SaveV2 {
  v: 2;
  ore: number;
  mined: number;
  counts: Record<string, number>;
  launches: number;
  totalMined: number;
  taps: number;
  /** Wall clock (ms) when the game last ran, for offline earnings. */
  lastSeen: number;
}

export interface Loaded {
  state: ColonyState;
  /** Wall clock (ms) of the last save, or null for a new game. */
  lastSeen: number | null;
}

export function toSave(s: ColonyState, nowMs: number): SaveV2 {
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
