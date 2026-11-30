import { Rng } from "@bg/core";

/**
 * Moonlit Fang simulation: pure, deterministic, no PixiJS.
 *
 * You run along three rooftop lanes (0 = top, 2 = bottom). The world is a
 * sequence of columns. Each column has roofs in some lanes, bats in some
 * lanes, and maybe a moon. A tap hops you one lane up. A hold drops you one
 * lane down. If your lane has no roof, you fall to the next roof below. If
 * there's no roof below, you fall into the night and the run ends. A bat in
 * your lane ends the run. Survive until dawn and the run ends as a success
 * with a bonus.
 *
 * Every column has a "path" lane that always has a roof and never a bat, and
 * consecutive path lanes differ by at most one. So a run can always go on.
 */
export const TUNING = {
  lanes: 3,
  /** Columns per second at the start and the most it can reach. */
  speedStart: 2.5,
  speedMax: 6.5,
  /** Extra columns per second per second survived. */
  speedRamp: 0.015,
  /** Chance per column that the path changes lane. */
  pathChangeStart: 0.25,
  pathChangeMax: 0.35,
  /** Chance per non-path lane of a bat, at the start and at full difficulty. */
  batStart: 0.04,
  batMax: 0.12,
  /** Chance a non-path lane has a roof. */
  extraRoof: 0.7,
  /** Chance a column has a moon on its path lane. */
  moonChance: 0.15,
  /** Columns at the start with no bats, so the first seconds are a fair warm-up. */
  safeColumns: 8,
  /** A press shorter than this is a hop up; longer is a drop down. */
  holdToDrop: 0.25,
  /** Seconds of running until dawn ends the run as a success. */
  dawnSeconds: 60,
  /** Bonus score when dawn arrives. */
  dawnBonus: 100,
  /** Columns over which the world's difficulty ramps from 0 to 1 (by column index, not time). */
  rampColumns: 290,
  /** Points per column survived and per moon collected. */
  pointsPerColumn: 1,
  pointsPerMoon: 5,
} as const;

export type Cause = "bat" | "void";
/** "dawn" is the success ending: you outran the night. */
export type Status = "playing" | "over" | "dawn";

export interface Column {
  /** The lane you can always stand on here. */
  path: number;
  roof: boolean[];
  bat: boolean[];
  /** Lane of a moon in this column, or -1. */
  moon: number;
}

export interface RunState {
  seed: number;
  rng: () => number;
  status: Status;
  cause: Cause | null;
  /** Distance travelled, in columns (fractional). */
  x: number;
  /** Your lane. */
  lane: number;
  time: number;
  columns: Column[];
  moons: number;
  /** Column of the last moon taken, so each moon counts once. */
  lastMoon: number;
  /** Set when a moon is picked up this frame, for sound. */
  pickedMoon: boolean;
  /** Set when your lane changes this frame, for sound. */
  hopped: boolean;
  /** Set when you fall to a lower roof this frame, for sound. */
  fell: boolean;
  score: number;
}

/** Deterministic PRNG (the shared mulberry32 `Rng`) so a seed always replays the same run. */
export function makeRng(seed: number): () => number {
  const rng = new Rng(seed || 1);
  return () => rng.next();
}

export function initialRun(seed: number): RunState {
  const s: RunState = {
    seed,
    rng: makeRng(seed),
    status: "playing",
    cause: null,
    x: 0,
    lane: 1,
    time: 0,
    columns: [],
    moons: 0,
    lastMoon: -1,
    pickedMoon: false,
    hopped: false,
    fell: false,
    score: 0,
  };
  ensureColumns(s, 12);
  // Start on the path lane of column 0.
  s.lane = s.columns[0]!.path;
  return s;
}

/** Difficulty 0..1 for a column, from its index so generation never depends on when it is asked for. */
export function difficulty(index: number): number {
  return Math.min(1, index / TUNING.rampColumns);
}

export function speed(s: RunState): number {
  return Math.min(TUNING.speedMax, TUNING.speedStart + TUNING.speedRamp * s.time);
}

/** Generate columns up to index `upTo`. Each column depends only on the one before it. */
export function ensureColumns(s: RunState, upTo: number): void {
  while (s.columns.length <= upTo) {
    const index = s.columns.length;
    const prev = index === 0 ? 1 : s.columns[index - 1]!.path;
    const k = difficulty(index);
    const changeChance = TUNING.pathChangeStart + (TUNING.pathChangeMax - TUNING.pathChangeStart) * k;
    let path = prev;
    if (index > 0 && s.rng() < changeChance) {
      const step = s.rng() < 0.5 ? -1 : 1;
      path = Math.min(TUNING.lanes - 1, Math.max(0, prev + step));
    }
    const batChance = TUNING.batStart + (TUNING.batMax - TUNING.batStart) * k;
    const roof: boolean[] = [];
    const bat: boolean[] = [];
    for (let lane = 0; lane < TUNING.lanes; lane++) {
      const isPath = lane === path;
      roof.push(isPath || s.rng() < TUNING.extraRoof);
      bat.push(!isPath && index >= TUNING.safeColumns && roof[lane]! && s.rng() < batChance);
    }
    const moon = s.rng() < TUNING.moonChance ? path : -1;
    s.columns.push({ path, roof, bat, moon });
  }
}

export function columnAt(s: RunState, c: number): Column {
  ensureColumns(s, c + 12);
  return s.columns[c]!;
}

/** Lowest roof at or below `lane` (higher index = lower). -1 if none. */
function roofBelow(col: Column, lane: number): number {
  for (let l = lane; l < TUNING.lanes; l++) if (col.roof[l]) return l;
  return -1;
}

/** Settle on a roof in the current column, falling if needed. */
function settle(s: RunState): void {
  const col = columnAt(s, Math.floor(s.x));
  if (col.roof[s.lane]) return;
  const landing = roofBelow(col, s.lane);
  if (landing < 0) {
    s.status = "over";
    s.cause = "void";
    return;
  }
  s.lane = landing;
  s.fell = true;
}

/**
 * Hop up to the next roof above (-1), or drop to the next roof below (+1).
 * A hop goes straight to the nearest roof in that direction, so a gap in
 * between doesn't drop you back. If there's no roof in that direction, nothing happens.
 */
export function command(s: RunState, dir: -1 | 0 | 1): void {
  if (s.status !== "playing" || dir === 0) return;
  const col = columnAt(s, Math.floor(s.x));
  let target = -1;
  if (dir < 0) {
    for (let l = s.lane - 1; l >= 0; l--) {
      if (col.roof[l]) {
        target = l;
        break;
      }
    }
  } else {
    target = roofBelow(col, s.lane + 1);
  }
  if (target >= 0 && target !== s.lane) {
    s.lane = target;
    s.hopped = true;
  }
}

export function step(s: RunState, dt: number): void {
  if (s.status !== "playing") return;
  s.hopped = false;
  s.fell = false;
  s.pickedMoon = false;
  s.time += dt;
  if (s.time >= TUNING.dawnSeconds) {
    s.status = "dawn";
    s.score += TUNING.dawnBonus;
    return;
  }
  const before = Math.floor(s.x);
  s.x += speed(s) * dt;
  const c = Math.floor(s.x);
  settle(s);
  if (s.status !== "playing") return;

  // Each column you enter is worth points, and a bat in your lane ends the run.
  if (c > before) s.score += TUNING.pointsPerColumn * (c - before);
  const col = columnAt(s, c);
  if (col.bat[s.lane]) {
    s.status = "over";
    s.cause = "bat";
    return;
  }
  if (col.moon === s.lane) {
    // A moon is taken once, the first frame you are in its column.
    if (c !== s.lastMoon) {
      s.lastMoon = c;
      s.moons++;
      s.score += TUNING.pointsPerMoon;
      s.pickedMoon = true;
    }
  }
}
