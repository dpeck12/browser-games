import type { SafeStorage } from "@bg/core";
import { TOWER_KINDS, TUNING, initialState, type BattleState, type TowerKind } from "./sim/battle";

/** A run in progress, saved at the start of each build phase. */
export interface SavedRun {
  wave: number;
  gold: number;
  keep: number;
  ring: number;
  towers: (TowerKind | null)[];
  /** Optional for saves made before upgrades existed; missing means all level 1. */
  levels?: number[];
  goldSpent: number;
  rewardUsed: boolean;
  /** The 5-wave quick run. Missing means the full run (older saves). */
  quick?: boolean;
  /** Which map. Missing means Crossroads (older saves). */
  mapId?: string;
  /** The run's map variant (see variantOf in map.ts). Missing or 0 means the authored map. */
  seed?: number;
}

export interface RunLog {
  wavesCleared: number;
  goldSpent: number;
  won: boolean;
}

export interface Progress {
  wins: number;
  losses: number;
  /** Most waves cleared in one run. */
  bestWave: number;
  /** Wins by map key ("crossroads", "crossroads-quick", "switchback"). Endless is never won. */
  winsByMap: Record<string, number>;
  /** Most waves cleared by map key; "endless" holds the endless best wave. */
  bestByMap: Record<string, number>;
  /** The map chosen on the title screen ("crossroads", "switchback" or "endless"). */
  mapChoice: string;
  /** Run to continue from, or null. */
  run: SavedRun | null;
  /** Recent finished runs, kept on the device for smoothing difficulty spikes. */
  log: RunLog[];
  /** True once the player has built their first tower; the build hint then stops. */
  taught: boolean;
}

const KEY = "progress-v1";
const MAX_LOG = 100;

export function loadProgress(storage: SafeStorage): Progress {
  const p = storage.get<Partial<Progress>>(KEY, {});
  return {
    wins: typeof p.wins === "number" ? p.wins : 0,
    losses: typeof p.losses === "number" ? p.losses : 0,
    bestWave: typeof p.bestWave === "number" ? p.bestWave : 0,
    // Added with the second map and endless mode: older saves have none. Their Crossroads
    // results (wins, bestWave) carry over so nothing the player already earned is lost.
    winsByMap: p.winsByMap ?? {},
    bestByMap: p.bestByMap ?? {},
    mapChoice: typeof p.mapChoice === "string" ? p.mapChoice : "crossroads",
    run: validRun(p.run) ? p.run : null,
    log: Array.isArray(p.log) ? p.log : [],
    taught: p.taught === true,
  };
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(KEY, p);
}

export function snapshotRun(s: BattleState, quick = false, mapId = "crossroads", seed = 0): SavedRun {
  return {
    quick,
    mapId,
    seed,
    wave: s.wave,
    gold: s.gold,
    keep: s.keep,
    ring: s.ring,
    towers: [...s.towers],
    levels: [...s.levels],
    goldSpent: s.goldSpent,
    rewardUsed: s.rewardUsed,
  };
}

/** A fresh build-phase state from a saved run. */
export function restoreRun(run: SavedRun): BattleState {
  const s = initialState();
  s.wave = run.wave;
  s.gold = run.gold;
  s.keep = run.keep;
  s.ring = run.ring;
  s.towers = [...run.towers];
  if (run.levels) s.levels = [...run.levels];
  s.goldSpent = run.goldSpent;
  s.rewardUsed = run.rewardUsed;
  return s;
}

/** Records a finished run and clears the saved one. */
export function recordEnd(p: Progress, s: BattleState, key = "crossroads"): void {
  const won = s.phase === "won";
  if (won) {
    p.wins++;
    p.winsByMap[key] = (p.winsByMap[key] ?? 0) + 1;
  } else p.losses++;
  p.bestWave = Math.max(p.bestWave, s.wave);
  p.bestByMap[key] = Math.max(p.bestByMap[key] ?? 0, s.wave);
  p.run = null;
  p.log.push({ wavesCleared: s.wave, goldSpent: s.goldSpent, won });
  if (p.log.length > MAX_LOG) p.log.splice(0, p.log.length - MAX_LOG);
}

function validRun(r: unknown): r is SavedRun {
  if (!r || typeof r !== "object") return false;
  const run = r as SavedRun;
  return (
    typeof run.wave === "number" &&
    typeof run.gold === "number" &&
    typeof run.keep === "number" &&
    run.keep > 0 &&
    typeof run.ring === "number" &&
    Array.isArray(run.towers) &&
    run.towers.length === TUNING.slots &&
    run.towers.every((t) => t === null || TOWER_KINDS.includes(t)) &&
    (run.levels === undefined ||
      (Array.isArray(run.levels) &&
        run.levels.length === TUNING.slots &&
        run.levels.every((l) => Number.isInteger(l) && l >= 1 && l <= TUNING.upgrade.maxLevel)))
  );
}
