/**
 * Level terrain and star rules. Pure data and maths, no rendering or physics,
 * so the bot test and the game share one definition.
 */

export interface Level {
  id: string;
  name: string;
  /** Distance to the finish line, metres. */
  length: number;
  /** Finish time (seconds) that earns the time star. */
  par: number;
  /** Full flips in the run that earn the stunt star. */
  flipTarget: number;
  /** Terrain control points [x, y] in metres, joined with smooth curves. */
  points: [number, number][];
}

export const LEVELS: Level[] = [
  {
    id: "warm-up",
    name: "Warm-up Hills",
    length: 160,
    par: 30,
    flipTarget: 1,
    points: [
      [0, 0],
      [20, 0],
      [35, 2.5],
      [50, 0.5],
      [70, 0],
      [85, 3],
      [100, 0.5],
      [120, 0],
      [140, 1.5],
      [160, 0],
    ],
  },
  {
    id: "ramp-run",
    name: "Ramp Run",
    length: 200,
    par: 36,
    flipTarget: 1,
    points: [
      [0, 0],
      [25, 0],
      [45, 4],
      [55, 0],
      [80, 0],
      [100, 4.5],
      [110, 0],
      [135, 0],
      [150, 3],
      [165, 0],
      [200, 0],
    ],
  },
  {
    id: "big-air",
    name: "Big Air",
    length: 240,
    par: 44,
    flipTarget: 2,
    points: [
      [0, 0],
      [30, 0],
      [55, 4.5],
      [70, 0],
      [95, 0],
      [120, 4],
      [130, 0],
      [160, 0],
      [185, 5.5],
      [200, 0],
      [240, 0],
    ],
  },
];

/** The level at index i. Throws if it does not exist, so callers get a typed Level. */
export function levelAt(i: number): Level {
  const lv = LEVELS[i];
  if (!lv) throw new Error(`no level ${i}`);
  return lv;
}

/** Height of the terrain at x, smoothly interpolated between control points. */
export function heightAt(level: Level, x: number): number {
  const pts = level.points;
  const first = pts[0];
  if (!first || x <= first[0]) return first?.[1] ?? 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) break;
    const [x0, y0] = a;
    const [x1, y1] = b;
    if (x <= x1) {
      const t = (x - x0) / (x1 - x0);
      const s = (1 - Math.cos(Math.PI * t)) / 2; // cosine ease keeps slopes smooth
      return y0 + (y1 - y0) * s;
    }
  }
  return pts[pts.length - 1]?.[1] ?? 0;
}

export interface RunResult {
  stars: 0 | 1 | 2 | 3;
  timeStar: boolean;
  stuntStar: boolean;
}

/**
 * Stars for a finished run: 1 for finishing, +1 for beating par,
 * +1 for reaching the flip target. A run that did not finish earns nothing.
 */
export function rateRun(level: Level, finished: boolean, time: number, flips: number): RunResult {
  if (!finished) return { stars: 0, timeStar: false, stuntStar: false };
  const timeStar = time <= level.par;
  const stuntStar = flips >= level.flipTarget;
  const stars = (1 + (timeStar ? 1 : 0) + (stuntStar ? 1 : 0)) as 1 | 2 | 3;
  return { stars, timeStar, stuntStar };
}
