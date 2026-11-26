/**
 * Perfect Drop simulation: pure, deterministic, no PixiJS.
 *
 * A block sweeps left and right above the tower. A tap drops it. The part
 * that overlaps the block below stays and the rest is cut off. A drop within
 * PERFECT_TOL of the block below is "perfect": nothing is cut and the streak
 * grows. A drop with no overlap ends the run.
 */
export const TUNING = {
  /** Playfield in design pixels. */
  fieldLeft: 120,
  fieldRight: 1160,
  /** Width of the first block. */
  baseWidth: 400,
  /** Sweep speed (px/s) at the start and the most it can reach. */
  sweepStart: 260,
  sweepMax: 720,
  /** Extra sweep speed per block placed. */
  sweepPerBlock: 9,
  /** A drop within this many px of the block below is perfect. */
  perfectTol: 6,
  /**
   * Every placed block loses this many px of width, perfect or not, so the
   * tower always runs out eventually. Without it a perfect player never misses.
   */
  taper: 3,
  /** Points for placing a block, and the extra for a perfect one. */
  pointsPerBlock: 1,
  pointsPerPerfect: 1,
  /** Seconds after a miss before the run is shown as over (lets the fall play). */
  missPause: 0.6,
  /** Seconds a new run's block sweeps before a tap can drop it, so the tap that started the run is never a drop. */
  startGrace: 0.15,
} as const;

export interface Block {
  left: number;
  right: number;
}

export type Status = "playing" | "over";
export type DropResult = "perfect" | "cut" | "miss";

export interface StackState {
  seed: number;
  status: Status;
  /** Placed blocks, bottom first. */
  blocks: Block[];
  /** Centre of the block currently sweeping. */
  x: number;
  /** Sweep direction, +1 right, -1 left. */
  dir: 1 | -1;
  /** Seconds since the run started. */
  time: number;
  perfects: number;
  streak: number;
  /** Result of the most recent drop, for effects. */
  last: DropResult | null;
  /** The part of the last block that was cut off (the whole block on a miss); null after a perfect drop. */
  cut: Block | null;
  /** Points, computed from placed blocks and perfects. */
  score: number;
}

export function initialStack(seed: number): StackState {
  const base = { left: 640 - TUNING.baseWidth / 2, right: 640 + TUNING.baseWidth / 2 };
  const span = TUNING.fieldRight - TUNING.fieldLeft;
  const start = TUNING.fieldLeft + ((Math.abs(Math.trunc(seed)) % 1000) / 1000) * span;
  return {
    seed,
    status: "playing",
    blocks: [base],
    x: start,
    dir: (seed & 1) === 0 ? 1 : -1,
    time: 0,
    perfects: 0,
    streak: 0,
    last: null,
    cut: null,
    score: 0,
  };
}

/** Blocks placed on top of the base block. */
export function height(s: StackState): number {
  return s.blocks.length - 1;
}

/** Width of the block currently sweeping (the same as the top block). */
export function movingWidth(s: StackState): number {
  const top = s.blocks[s.blocks.length - 1]!;
  return top.right - top.left;
}

export function sweepSpeed(s: StackState): number {
  return Math.min(TUNING.sweepMax, TUNING.sweepStart + TUNING.sweepPerBlock * height(s));
}

/** Move the sweeping block. It bounces between the field edges. */
export function step(s: StackState, dt: number): void {
  if (s.status !== "playing") return;
  s.time += dt;
  const half = movingWidth(s) / 2;
  const min = TUNING.fieldLeft + half;
  const max = TUNING.fieldRight - half;
  s.x += s.dir * sweepSpeed(s) * dt;
  if (s.x >= max) {
    s.x = max;
    s.dir = -1;
  } else if (s.x <= min) {
    s.x = min;
    s.dir = 1;
  }
}

/** True once a new run's block has swept for `startGrace` seconds, so a drop is accepted. */
export function canDrop(s: StackState): boolean {
  return s.status === "playing" && s.time >= TUNING.startGrace;
}

/** Drop the sweeping block onto the tower. */
export function drop(s: StackState): DropResult | null {
  if (s.status !== "playing") return null;
  const top = s.blocks[s.blocks.length - 1]!;
  const half = movingWidth(s) / 2;
  const left = s.x - half;
  const right = s.x + half;
  const lo = Math.max(left, top.left);
  const hi = Math.min(right, top.right);

  // An overlap no wider than the taper would leave a block of zero or negative width: count it as a miss.
  const keptWidth = (Math.abs(s.x - (top.left + top.right) / 2) <= TUNING.perfectTol ? top.right - top.left : hi - lo) - TUNING.taper;
  if (hi - lo <= 0 || keptWidth <= 0) {
    s.status = "over";
    s.last = "miss";
    s.cut = { left, right };
    return "miss";
  }

  const offset = s.x - (top.left + top.right) / 2;
  let result: DropResult;
  const inset = TUNING.taper / 2;
  if (Math.abs(offset) <= TUNING.perfectTol) {
    // Keep the block below; nothing is cut except the taper.
    s.blocks.push({ left: top.left + inset, right: top.right - inset });
    s.perfects++;
    s.streak++;
    s.cut = null;
    result = "perfect";
    s.score += TUNING.pointsPerBlock + TUNING.pointsPerPerfect;
  } else {
    s.blocks.push({ left: lo + inset, right: hi - inset });
    s.streak = 0;
    s.cut = left < lo ? { left, right: lo } : { left: hi, right };
    result = "cut";
    s.score += TUNING.pointsPerBlock;
  }
  s.last = result;
  respawn(s);
  return result;
}

/** The next block enters from the edge it was heading away from, so it can't drop straight onto the one below. */
function respawn(s: StackState): void {
  const half = movingWidth(s) / 2;
  s.x = s.dir === 1 ? TUNING.fieldLeft + half : TUNING.fieldRight - half;
}
