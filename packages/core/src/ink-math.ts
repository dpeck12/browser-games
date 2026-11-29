/**
 * Pixi-free maths for hand-drawn shapes (Ink sketch direction, #268): seeded jitter and the points of a wobbling
 * rounded rectangle or circle. Used by the Pixi helpers in `art-ink-neon.ts` and by DOM and canvas games through
 * `@bg/core/ink-math`.
 */

// ---- Seeded jitter ------------------------------------------------------------------------------------------------

/** A stable pseudo-random number in -1..1 from a seed and an index (no state, so frames cannot drift). */
export function jitter(seed: number, i: number): number {
  let h = (Math.imul(seed | 0, 374761393) + Math.imul(i | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

/** Hashes a string to a seed, so a shape can keep its wobble by name. */
export function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h | 0;
}

export type Pt = { x: number; y: number };

/** Points around a rounded rectangle, about `step` units apart, clockwise from the top left. */
export function roundRectPoints(x: number, y: number, w: number, h: number, r: number, step = 30): Pt[] {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const pts: Pt[] = [];
  const edge = (x1: number, y1: number, x2: number, y2: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let i = 0; i < n; i++) pts.push({ x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n });
  };
  const corner = (cx: number, cy: number, a0: number): void => {
    if (rr <= 0) {
      pts.push({ x: cx, y: cy });
      return;
    }
    const n = Math.max(2, Math.round((rr * 1.57) / step) + 1);
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.PI / 2) * (i / n);
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
    }
  };
  corner(x + rr, y + rr, Math.PI);
  edge(x + rr, y, x + w - rr, y);
  corner(x + w - rr, y + rr, Math.PI * 1.5);
  edge(x + w, y + rr, x + w, y + h - rr);
  corner(x + w - rr, y + h - rr, 0);
  edge(x + w - rr, y + h, x + rr, y + h);
  corner(x + rr, y + h - rr, Math.PI / 2);
  edge(x, y + h - rr, x, y + rr);
  return pts;
}

/** Points around a circle (an ellipse when rx and ry differ). */
export function circlePoints(cx: number, cy: number, rx: number, ry: number = rx, step = 26): Pt[] {
  const n = Math.max(8, Math.round((Math.PI * (rx + ry)) / step));
  return Array.from({ length: n }, (_, i) => ({ x: cx + Math.cos((i / n) * Math.PI * 2) * rx, y: cy + Math.sin((i / n) * Math.PI * 2) * ry }));
}

/** Moves each point by up to `amount` units in each axis, from the seed. */
export function wobblePoints(pts: readonly Pt[], amount: number, seed: number): Pt[] {
  if (amount <= 0) return pts.slice();
  return pts.map((p, i) => ({ x: p.x + jitter(seed, i * 2) * amount, y: p.y + jitter(seed, i * 2 + 1) * amount }));
}

