import { drawVignette, mix } from "@bg/core";
import type { Graphics } from "pixi.js";
import { theme } from "./theme";

/**
 * The second layer behind the board (critique 29 Nov, fix 1): a soft radial glow in the theme's own colours, the
 * mood's vignette from the shared depth helpers, drifting light motes, and a shadow plus under-glow for the board
 * plate. All plain shapes with alpha, no filters. Kept out of render.ts so the board drawing stays untouched.
 */
const { colors } = theme;

/** Fixed, seeded motes: x and y as fractions of the view, a drift speed (fraction of the height per second) and a size. */
const MOTES = Array.from({ length: 18 }, (_, i) => {
  const r = (n: number) => {
    const s = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  return { x: r(1), y: r(2), speed: 0.012 + r(3) * 0.02, size: 2 + r(4) * 3.5, phase: r(5) * Math.PI * 2, warm: r(6) > 0.6 };
});

/** Page fill, a radial glow centred at (cx, cy) and the vignette. Static: redraw only on resize or when the centre moves. */
export function drawBackdrop(g: Graphics, w: number, h: number, cx: number, cy: number): void {
  g.clear().rect(0, 0, w, h).fill(colors.bg);
  const reach = Math.max(w, h) * 0.62;
  const steps = 28;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    g.circle(cx, cy, reach * (1 - t * 0.9)).fill({ color: mix(colors.secondary, colors.primary, 0.2 + t * 0.3), alpha: 0.026 });
  }
  drawVignette(g, theme, w, h);
}

/** Drifting motes over the backdrop. With `calm` (reduced motion) they sit still. */
export function drawMotes(g: Graphics, w: number, h: number, time: number, calm: boolean): void {
  g.clear();
  for (const m of MOTES) {
    const t = calm ? 0 : time;
    const y = (((m.y - t * m.speed) % 1) + 1) % 1;
    const x = m.x * w + (calm ? 0 : Math.sin(t * 0.4 + m.phase) * 18);
    const tw = calm ? 0.8 : 0.55 + 0.45 * Math.sin(t * 1.3 + m.phase);
    const col = m.warm ? colors.accent : colors.primary;
    g.circle(x, y * h, m.size * 2.4).fill({ color: col, alpha: 0.05 * tw });
    g.circle(x, y * h, m.size).fill({ color: col, alpha: 0.22 * tw });
  }
}

/** Shadow under the board plate plus a faint coloured under-glow. `x, y, w, h` is the plate (the board and its margin). */
export function drawBoardShadow(g: Graphics, x: number, y: number, w: number, h: number): void {
  g.clear();
  const layers = 7;
  for (let i = layers; i >= 1; i--) {
    const grow = i * 9;
    g.roundRect(x - grow / 2, y + 14 - grow / 3, w + grow, h + grow, 24 + grow / 2).fill({ color: colors.overlay, alpha: 0.11 });
  }
  g.roundRect(x - 14, y - 14, w + 28, h + 28, 36).fill({ color: colors.primary, alpha: 0.05 });
  g.roundRect(x - 6, y - 6, w + 12, h + 12, 30).fill({ color: colors.primary, alpha: 0.06 });
}
