/**
 * Bot and simulation harness (#210). One way for every game to run seeded bot sessions, so balance, soak and
 * refresh-rate tests look the same everywhere. Pixi-free (pure logic), so it runs in Vitest and in node scripts.
 *
 * A game describes itself with a `SimAdapter`: how to start a run from a seed, how to advance it by one fixed step
 * (including the bot's decision for that step), whether it is over, and a `summary` of the numbers worth comparing.
 *
 *   const adapter: SimAdapter<State> = {
 *     init: (seed) => newRun(seed),
 *     tick: (s) => { bot(s); step(s, STEP); },
 *     over: (s) => s.over,
 *     summary: (s) => ({ score: s.score, won: s.won }),
 *     progress: (s) => s.score, // optional: soft-lock detection watches this number
 *   };
 *   const report = simulate(adapter, seeds, { maxSteps: 60 * 600 });
 *   expect(report.softLocks).toEqual([]);
 *
 * Builds on `rampReport` in ramp.ts for difficulty curves: feed it `report.runs.map(r => r.steps)` or a score series.
 */
import { median } from "./ramp";

export type Summary = Record<string, number | boolean | string>;

export interface SimAdapter<S> {
  /** A fresh run for this seed. */
  init(seed: number): S;
  /**
   * One step of the game, including the bot's input for it. `dt` is the fixed step in seconds when the game runs on a fixed
   * step (the usual case), or the real frame time when it runs in `variable` mode (a game that feeds frame time straight in).
   */
  tick(state: S, dt: number): void;
  /** True when the run is finished (won or lost). */
  over(state: S): boolean;
  /** Numbers and flags to compare between runs. Keep them deterministic. */
  summary(state: S): Summary;
  /** A number that rises when the player makes progress (score, distance, kills). Used to spot soft-locks. Optional. */
  progress?(state: S): number;
}

export interface SimOptions {
  /** The game's fixed step in seconds. Default 1/60. */
  step?: number;
  /** Hard cap on fixed steps per run. A run that is not over by then counts as a soft-lock. Default 60 * 600 (ten minutes at 60 Hz). */
  maxSteps?: number;
  /** A run whose `progress` does not change for this many steps while not over counts as stalled. Default 60 * 120. 0 turns it off. */
  stallSteps?: number;
}

export interface RunResult {
  seed: number;
  steps: number;
  over: boolean;
  /** Not over at the step cap. */
  capped: boolean;
  /** `progress` did not change for `stallSteps` steps. */
  stalled: boolean;
  summary: Summary;
}

export interface SimReport {
  runs: RunResult[];
  /** Seeds that ended capped or stalled, with the reason. Should be empty. */
  softLocks: { seed: number; reason: "capped" | "stalled"; steps: number }[];
  /** Median steps of the runs that ended. */
  medianSteps: number;
}

/** Runs one seed at the game's own fixed step until it ends, caps out, or stalls. */
export function simulateOne<S>(game: SimAdapter<S>, seed: number, o: SimOptions = {}): RunResult {
  const maxSteps = o.maxSteps ?? 60 * 600;
  const stallSteps = o.stallSteps ?? 60 * 120;
  const s = game.init(seed);
  let steps = 0;
  let last = game.progress ? game.progress(s) : 0;
  let since = 0;
  let stalled = false;
  while (!game.over(s) && steps < maxSteps) {
    game.tick(s, o.step ?? 1 / 60);
    steps++;
    if (game.progress && stallSteps > 0) {
      const p = game.progress(s);
      if (p !== last) {
        last = p;
        since = 0;
      } else if (++since >= stallSteps && !game.over(s)) {
        stalled = true;
        break;
      }
    }
  }
  const over = game.over(s);
  return { seed, steps, over, capped: !over && !stalled, stalled, summary: game.summary(s) };
}

/** Runs every seed and reports soft-locks. */
export function simulate<S>(game: SimAdapter<S>, seeds: readonly number[], o: SimOptions = {}): SimReport {
  const runs = seeds.map((seed) => simulateOne(game, seed, o));
  const softLocks = runs
    .filter((r) => r.capped || r.stalled)
    .map((r) => ({ seed: r.seed, reason: (r.stalled ? "stalled" : "capped") as "capped" | "stalled", steps: r.steps }));
  const ended = runs.filter((r) => r.over).map((r) => r.steps);
  return { runs, softLocks, medianSteps: ended.length ? median(ended) : 0 };
}

// --- refresh-rate replay ------------------------------------------------------------------------------------------

export interface RateOptions {
  /** The game's fixed step in seconds. Default 1/60. */
  step?: number;
  /** Steps allowed per frame before the backlog is dropped (FixedStep's maxSteps). Default 5. */
  maxCatchUp?: number;
  /**
   * "fixed" (default) runs one `tick(state, step)` per fixed step from an accumulator, like `FixedStep`. "variable" runs one
   * `tick(state, frameDt)` per frame, which is how a game that does not use a fixed step behaves; such a game usually fails the audit.
   */
  loop?: "fixed" | "variable";
  /** Frames to run before giving up. Default: enough for 600 s at the given rate. */
  maxFrames?: number;
}

/** Deterministic noise in [-1, 1) from a counter (so jitter is the same on every machine). */
function noise(k: number): number {
  let x = (k * 1103515245 + 12345) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  x = Math.imul(x, 2246822519) >>> 0;
  return ((x >>> 8) / 8388608) * 2 - 1;
}

/**
 * Plays one seed the way a scene does: frames of `1/hz` seconds (each scaled by up to +/- `jitter`) feed an accumulator that
 * runs one `tick` per fixed step. Returns the final state's summary. A game that is correct at any refresh rate gives the same
 * summary at 60, 144 and 240 Hz, with or without jitter.
 */
export function runAtRate<S>(game: SimAdapter<S>, seed: number, hz: number, jitter = 0, o: RateOptions = {}): { summary: Summary; steps: number; frames: number } {
  const dt = o.step ?? 1 / 60;
  const maxCatch = o.maxCatchUp ?? 5;
  const maxFrames = o.maxFrames ?? Math.ceil(hz * 600);
  const s = game.init(seed);
  let acc = 0;
  let steps = 0;
  let frames = 0;
  while (!game.over(s) && frames < maxFrames) {
    const frame = Math.max(0, (1 / hz) * (1 + jitter * noise(frames)));
    if (o.loop === "variable") {
      game.tick(s, frame);
      steps++;
      frames++;
      continue;
    }
    acc += frame;
    let n = 0;
    while (acc >= dt - 1e-12 && n < maxCatch && !game.over(s)) {
      game.tick(s, dt);
      acc -= dt;
      n++;
      steps++;
    }
    if (n === maxCatch && acc >= dt) acc = 0;
    frames++;
  }
  return { summary: game.summary(s), steps, frames };
}

export const STANDARD_RATES: readonly (readonly [number, number])[] = [
  [60, 0],
  [144, 0],
  [240, 0],
  [60, 0.4],
  [144, 0.4],
  [240, 0.4],
];

export interface RateAuditOptions extends RateOptions {
  /** Rates to compare against the 60 Hz exact baseline, as [hz, jitter]. Default: 60, 144, 240 exact and jittered 40%. */
  rates?: readonly (readonly [number, number])[];
  /** Allowed relative difference per numeric summary key (0 = exact). Default 0. */
  tolerance?: number;
}

/**
 * Compares a game at several refresh rates with the 60 Hz exact baseline for each seed. Returns one message per mismatch
 * (empty means the game plays the same at every rate).
 */
export function rateAudit<S>(game: SimAdapter<S>, seeds: readonly number[], o: RateAuditOptions = {}): string[] {
  const problems: string[] = [];
  const tol = o.tolerance ?? 0;
  for (const seed of seeds) {
    const base = runAtRate(game, seed, 60, 0, o).summary;
    for (const [hz, jitter] of o.rates ?? STANDARD_RATES) {
      const got = runAtRate(game, seed, hz, jitter, o).summary;
      const label = `seed ${seed} at ${hz} Hz${jitter ? ` +/-${Math.round(jitter * 100)}%` : ""}`;
      for (const key of Object.keys(base)) {
        const a = base[key]!;
        const b = got[key];
        if (typeof a === "number" && typeof b === "number") {
          if (Math.abs(a - b) > Math.abs(a) * tol + 1e-9) problems.push(`${label}: ${key} ${b} vs ${a} at 60 Hz`);
        } else if (a !== b) {
          problems.push(`${label}: ${key} ${String(b)} vs ${String(a)} at 60 Hz`);
        }
      }
    }
  }
  return problems;
}
