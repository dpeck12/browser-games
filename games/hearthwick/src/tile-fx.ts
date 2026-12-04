import type { Graphics } from "pixi.js";

/** Small drawing helpers shared by the tiles and the effects: soft glows from stacked discs, sparkles, a specular dot. */

/** A soft round glow: `layers` discs from `r` down to a quarter of it, each faint, so the sum fades to the edge. Cheap (a few circles), no blur. */
export function glow(g: Graphics, x: number, y: number, r: number, color: string | number, alpha: number, layers = 4): void {
  for (let i = 0; i < layers; i++) {
    const k = 1 - i / layers;
    g.circle(x, y, r * (0.25 + 0.75 * k)).fill({ color, alpha: alpha / layers + (alpha * 0.25 * (1 - k)) / layers });
  }
}

/** A four-point star (a sparkle) of outer radius `r`. */
export function sparkle(g: Graphics, x: number, y: number, r: number, color: string | number, alpha: number): void {
  const n = r * 0.22;
  g.poly([x, y - r, x + n, y - n, x + r, y, x + n, y + n, x, y + r, x - n, y + n, x - r, y, x - n, y - n]).fill({ color, alpha });
}

/** The small bright reflection that makes a shape look glossy: a white blob and a smaller, brighter one inside it. */
export function specular(g: Graphics, x: number, y: number, r: number, alpha: number): void {
  g.ellipse(x, y, r, r * 0.62).fill({ color: 0xffffff, alpha: alpha * 0.55 });
  g.ellipse(x - r * 0.12, y - r * 0.1, r * 0.55, r * 0.34).fill({ color: 0xffffff, alpha });
}
