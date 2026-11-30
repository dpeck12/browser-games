import type { Hazard, OrbitState } from "./sim/orbit";

const TAU = Math.PI * 2;

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Interpolate between two angles along the short way round (handles the 2π wrap). */
export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

/**
 * Remembers the simulation pose from just before the latest fixed step, so the
 * renderer can draw between the previous and current step using FixedStep's alpha.
 * Call `capture` before every step; `reset` when the state is replaced.
 */
export class Interpolator {
  private has = false;
  private angle = 0;
  private radius = 0;
  private readonly hazards = new Map<Hazard, number>();

  capture(s: OrbitState): void {
    this.has = true;
    this.angle = s.angle;
    this.radius = s.radius;
    this.hazards.clear();
    for (const h of s.hazards) this.hazards.set(h, h.angle);
  }

  reset(): void {
    this.has = false;
    this.hazards.clear();
  }

  shipAngle(s: OrbitState, alpha: number): number {
    return this.has ? lerpAngle(this.angle, s.angle, alpha) : s.angle;
  }

  shipRadius(s: OrbitState, alpha: number): number {
    return this.has ? lerp(this.radius, s.radius, alpha) : s.radius;
  }

  /** New hazards (not in the previous snapshot) are drawn where they are. */
  hazardAngle(h: Hazard, alpha: number): number {
    const prev = this.hazards.get(h);
    return prev === undefined ? h.angle : lerpAngle(prev, h.angle, alpha);
  }
}
