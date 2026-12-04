import type { Graphics } from "pixi.js";
import { PALETTE } from "./palette-theme";
import { glow } from "./tile-fx";

/**
 * Drifting snow and rising embers behind the board (ticket #315). A fixed number of points, each placed by a pure function of
 * time, so there is no per-point state, no allocation and a hard cap on the cost: SNOW + EMBERS circles per frame. With
 * reduced motion nothing moves (time is 0) and the embers are left out.
 */
export const SNOW = 34;
export const EMBERS = 12;
/** Stage height the points are spread over: 720 in landscape, the portrait stage is taller (`h` below). */
const H = 720;

export interface Mote {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

const hash = (i: number, k: number): number => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;

/** Snow flake `i` at time `t` over a view `vw` wide: falls and sways, wraps from the bottom to the top. */
export function snowAt(i: number, t: number, vw: number, h = H): Mote {
  const speed = 18 + hash(i, 1) * 26;
  const y = (hash(i, 2) * h + t * speed) % h;
  const x = hash(i, 3) * (vw + 200) - 100 + Math.sin(t * (0.4 + hash(i, 4) * 0.5) + i) * 18;
  return { x, y, r: 1.4 + hash(i, 5) * 2.4, alpha: 0.35 + hash(i, 6) * 0.5 };
}

/** Ember `i` at time `t`: rises from the bottom and cools (fades, shrinks) on the way up. */
export function emberAt(i: number, t: number, vw: number, h = H): Mote {
  const speed = 22 + hash(i, 11) * 30;
  const rise = ((hash(i, 12) * 420 + t * speed) % 420) / 420;
  const x = hash(i, 13) * (vw + 100) - 50 + Math.sin(t * 1.3 + i * 2) * 14;
  return { x, y: h - 20 - rise * 420, r: 1.2 + hash(i, 14) * 2.2 * (1 - rise * 0.5), alpha: (1 - rise) * (0.5 + hash(i, 15) * 0.5) };
}

/** Draw the moving layer. `t` is seconds (0 holds it still), `still` leaves the embers out. */
export function drawAmbient(g: Graphics, t: number, vw: number, still: boolean, h = H): void {
  g.clear();
  for (let i = 0; i < SNOW; i++) {
    const m = snowAt(i, t, vw, h);
    g.circle(m.x, m.y, m.r).fill({ color: PALETTE.snow, alpha: m.alpha });
  }
  if (still) return;
  for (let i = 0; i < EMBERS; i++) {
    const m = emberAt(i, t, vw, h);
    glow(g, m.x, m.y, m.r * 3.2, PALETTE.ember, m.alpha * 0.6, 2);
    g.circle(m.x, m.y, m.r).fill({ color: PALETTE.glow, alpha: m.alpha });
  }
}
