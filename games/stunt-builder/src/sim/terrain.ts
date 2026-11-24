import { Rng } from "@bg/core";

/**
 * Procedural hill courses. Units are metres, y-down (smaller y = higher).
 * The same seed always gives the same course, so courses can be tested,
 * shared and replayed.
 */
export interface Course {
  id: string;
  name: string;
  seed: number;
  /** Distance to the finish flag (m). */
  length: number;
  /** Hill height at the start and at the finish (m); difficulty ramps between them. */
  amplitude: [number, number];
  /** Steepest slope allowed between two metres (rise/run). */
  maxSlope: number;
  /** Small sharp bumps on top of the hills (m). */
  bumps: number;
  /** Overall climb per metre (positive = uphill). */
  climb: number;
}

export const BASE_Y = 10;
export const START_FLAT = 18;
export const FINISH_FLAT = 25;
/** Spacing of terrain samples (m). */
export const STEP = 1;

export const COURSES: Course[] = [
  { id: "c1", name: "Rusty Meadow", seed: 11, length: 220, amplitude: [0.8, 2.4], maxSlope: 0.45, bumps: 0, climb: 0.02 },
  { id: "c2", name: "Junk Valley", seed: 23, length: 320, amplitude: [1.5, 4.5], maxSlope: 0.62, bumps: 0.1, climb: 0.04 },
  { id: "c3", name: "Crash Canyon", seed: 37, length: 420, amplitude: [2.5, 6.5], maxSlope: 0.85, bumps: 0.22, climb: 0.06 },
];

/** Terrain heights, one per STEP metres from x = -10 to the end of the finish flat. */
export function terrainPoints(course: Course): Array<{ x: number; y: number }> {
  const rng = new Rng(course.seed);
  const end = course.length + FINISH_FLAT;
  // Random control heights every 7–13 m, smoothed with cosine interpolation.
  const controls: Array<{ x: number; h: number }> = [{ x: START_FLAT, h: 0 }];
  for (let x = START_FLAT; x < course.length; ) {
    x += rng.range(7, 13);
    const t = Math.min(1, x / course.length);
    const amp = course.amplitude[0] + (course.amplitude[1] - course.amplitude[0]) * t;
    controls.push({ x: Math.min(x, course.length), h: rng.range(-amp, amp) });
  }
  controls.push({ x: course.length, h: 0 }, { x: end + 20, h: 0 });

  const pts: Array<{ x: number; y: number }> = [];
  let prevY = BASE_Y;
  let c = 0;
  for (let x = -10; x <= end; x += STEP) {
    let y: number;
    if (x <= START_FLAT) {
      y = BASE_Y;
    } else {
      while (c < controls.length - 2 && controls[c + 1]!.x < x) c++;
      const a = controls[c]!;
      const b = controls[c + 1]!;
      const t = (x - a.x) / Math.max(1e-6, b.x - a.x);
      const s = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;
      const hills = a.h + (b.h - a.h) * s;
      const climb = Math.min(x, course.length) - START_FLAT;
      const bump = x < course.length ? Math.sin(x * 2.1) * course.bumps * rng.range(0.5, 1) : 0;
      y = BASE_Y - hills - climb * course.climb + bump;
      // Never steeper than the course allows.
      y = Math.max(prevY - course.maxSlope * STEP, Math.min(prevY + course.maxSlope * STEP, y));
    }
    // Finish area is flat at whatever height the course ended.
    if (x > course.length) y = prevY;
    pts.push({ x, y });
    prevY = y;
  }
  return pts;
}

/** Ground height at x by linear interpolation (for rendering and checks). */
export function heightAt(points: Array<{ x: number; y: number }>, x: number): number {
  const first = points[0]!;
  const i = Math.max(0, Math.min(points.length - 2, Math.floor((x - first.x) / STEP)));
  const a = points[i]!;
  const b = points[i + 1]!;
  const t = (x - a.x) / (b.x - a.x);
  return a.y + (b.y - a.y) * Math.max(0, Math.min(1, t));
}
