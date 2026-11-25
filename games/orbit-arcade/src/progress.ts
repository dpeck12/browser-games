import type { SafeStorage } from "@bg/core";

/** One finished run, kept on the device to tune the difficulty curve. */
export interface RunLog {
  /** Seconds survived (1 decimal). */
  time: number;
  score: number;
  cause: "debris" | "comet" | "satellite" | "gate" | "hole" | "quit";
  /** Ring index at death, 0 = inner. */
  ring: number;
}

export interface Progress {
  best: number;
  runs: number;
  /** Lifetime stardust collected. The shop spends from it: balance = stardust - spent. */
  stardust: number;
  /** Lifetime stardust spent in the shop. */
  spent: number;
  /** Ids of bought shop items (free defaults are not listed). */
  owned: string[];
  /** Equipped ship and trail ids. */
  ship: string;
  trail: string;
  /** Chosen background world id (must be open by best score). */
  world: string;
  /** Most recent runs, newest last. */
  recent: RunLog[];
  /** The player has hopped and dropped at least once, so the control tips can stay hidden. */
  tipsDone: boolean;
}

const KEY = "progress-v1";
const MAX_RECENT = 100;

export function loadProgress(storage: SafeStorage): Progress {
  const p = storage.get<Partial<Progress>>(KEY, {});
  return {
    best: typeof p.best === "number" ? p.best : 0,
    runs: typeof p.runs === "number" ? p.runs : 0,
    stardust: typeof p.stardust === "number" ? p.stardust : 0,
    // Added with the shop: older saves have none of these.
    spent: typeof p.spent === "number" ? p.spent : 0,
    owned: Array.isArray(p.owned) ? p.owned.filter((id) => typeof id === "string") : [],
    ship: typeof p.ship === "string" ? p.ship : "classic",
    trail: typeof p.trail === "string" ? p.trail : "spark",
    world: typeof p.world === "string" ? p.world : "home",
    recent: Array.isArray(p.recent) ? p.recent : [],
    tipsDone: p.tipsDone === true,
  };
}

export function saveProgress(storage: SafeStorage, p: Progress): void {
  storage.set(KEY, p);
}

/** Records a finished run. Returns true if it set a new best score. */
export function recordRun(p: Progress, run: RunLog, dust: number): boolean {
  p.runs++;
  p.stardust += dust;
  p.recent.push({ ...run, time: Math.round(run.time * 10) / 10 });
  if (p.recent.length > MAX_RECENT) p.recent.splice(0, p.recent.length - MAX_RECENT);
  if (run.score > p.best) {
    p.best = run.score;
    return true;
  }
  return false;
}
