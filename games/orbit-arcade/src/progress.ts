import type { SafeStorage } from "@bg/core";

/** One finished run, kept on the device to tune the difficulty curve. */
export interface RunLog {
  /** Seconds survived (1 decimal). */
  time: number;
  score: number;
  cause: "debris" | "comet" | "quit";
  /** Ring index at death, 0 = inner. */
  ring: number;
}

export interface Progress {
  best: number;
  runs: number;
  /** Lifetime stardust; the future shop's currency. */
  stardust: number;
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
