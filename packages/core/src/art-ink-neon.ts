import type { Graphics } from "pixi.js";
import { circlePoints, jitter, roundRectPoints, seedOf, wobblePoints, type Pt } from "./ink-math";
import { darken, mix, withAlpha, type GameTheme } from "./theme-helpers";

export { circlePoints, jitter, roundRectPoints, seedOf, wobblePoints };


/**
 * Drawing helpers for the Dark neon and Ink sketch art directions (#267, #268, docs/art-directions.md). Plain Graphics
 * shapes only: no filters, no blur. A glow is a wider, fainter copy of the line; ink wobble is a seeded jitter, so a
 * shape keeps the same hand-drawn outline from frame to frame unless the caller changes the seed.
 *
 * `artRect`, `artCircle`, `artPoly` and `artLine` pick the direction from `theme.art` and fall back to a plain fill
 * and the theme outline for any other direction, so a game can call them without checking.
 */

/** A smooth closed (or open) path through the points: quadratic curves between midpoints. */
function smoothPath(g: Graphics, pts: readonly Pt[], closed: boolean): void {
  const n = pts.length;
  if (n < 2) return;
  if (!closed || n < 3) {
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < n - 1; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      g.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    g.lineTo(pts[n - 1]!.x, pts[n - 1]!.y);
    return;
  }
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(pts[n - 1]!, pts[0]!);
  g.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % n]!);
    g.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  g.closePath();
}

// ---- Colours ------------------------------------------------------------------------------------------------------

/** The art direction id of a theme, or "classic" when it has none. */
export function artId(theme: GameTheme): string {
  return theme.art?.id ?? "classic";
}

/** Ink (outline) colour for a shape filled with `fill` in the sketch direction: dark ink on paper, chalk on slate. */
export function inkColour(theme: GameTheme, fill: string): string {
  return theme.mode === "dark" ? mix(fill, theme.colors.text, 0.7) : darken(fill, 0.62);
}

/** The wash inside a sketch outline: the fill pulled toward the page colour (pale paper wash, or a slightly softened chalk colour on slate). */
export function washColour(theme: GameTheme, fill: string): string {
  return mix(fill, theme.colors.bg, theme.mode === "dark" ? 0.18 : 0.42);
}

/** The hot core of a neon line: the colour pulled toward white so it reads as light, not paint. */
export function neonCore(theme: GameTheme, colour: string): string {
  return mix(colour, theme.colors.text, 0.3);
}

// ---- Dark neon ------------------------------------------------------------------------------------------------------

export interface NeonOptions {
  /** Line width in design units (default the theme outline, 3). */
  width?: number;
  /** Fill strength 0 to 1 of the shape's colour inside the line (default 0.14: an outline shape, not a solid one). */
  fill?: number;
  /** Glow rings: 0 turns the glow off (default 2). */
  glow?: number;
}

function neonStrokes(g: Graphics, theme: GameTheme, colour: string, width: number, glow: number, draw: () => void): void {
  for (let i = glow; i >= 1; i--) {
    draw();
    g.stroke({ color: colour, width: width + i * 6, alpha: 0.14 + 0.09 * (glow - i), cap: "round", join: "round" });
  }
  draw();
  g.stroke({ color: neonCore(theme, colour), width, cap: "round", join: "round" });
}

/** A neon rounded rectangle: dim tint fill, a faint wide halo, and a bright thin line. */
export function neonRect(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, colour: string, o: NeonOptions = {}): Graphics {
  const width = o.width ?? Math.max(2, theme.shape.outline);
  const fill = o.fill ?? 0.14;
  if (fill > 0) g.roundRect(x, y, w, h, radius).fill({ color: colour, alpha: fill });
  neonStrokes(g, theme, colour, width, o.glow ?? 2, () => g.roundRect(x, y, w, h, radius));
  return g;
}

/** A neon circle, same look as `neonRect`. */
export function neonCircle(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, colour: string, o: NeonOptions = {}): Graphics {
  const width = o.width ?? Math.max(2, theme.shape.outline);
  const fill = o.fill ?? 0.14;
  if (fill > 0) g.circle(cx, cy, radius).fill({ color: colour, alpha: fill });
  neonStrokes(g, theme, colour, width, o.glow ?? 2, () => g.circle(cx, cy, radius));
  return g;
}

/** A neon polygon from flat [x, y, x, y, ...] coordinates. */
export function neonPoly(g: Graphics, theme: GameTheme, flat: number[], colour: string, o: NeonOptions = {}): Graphics {
  const width = o.width ?? Math.max(2, theme.shape.outline);
  const fill = o.fill ?? 0.14;
  if (fill > 0) g.poly(flat, true).fill({ color: colour, alpha: fill });
  neonStrokes(g, theme, colour, width, o.glow ?? 2, () => g.poly(flat, true));
  return g;
}

/** A neon line or polyline from flat [x, y, x, y, ...] coordinates. */
export function neonLine(g: Graphics, theme: GameTheme, flat: number[], colour: string, o: NeonOptions = {}): Graphics {
  const width = o.width ?? Math.max(2, theme.shape.outline);
  neonStrokes(g, theme, colour, width, o.glow ?? 2, () => {
    g.moveTo(flat[0]!, flat[1]!);
    for (let i = 2; i < flat.length; i += 2) g.lineTo(flat[i]!, flat[i + 1]!);
  });
  return g;
}

/** Faint horizontal scanlines over a rectangle, the direction's texture. Draw once into a static Graphics. */
export function scanlines(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, gap = 8, alpha = 0.05): Graphics {
  for (let yy = y; yy < y + h; yy += gap) g.rect(x, yy, w, 2);
  g.fill({ color: theme.colors.text, alpha });
  return g;
}

/** A faint line grid (the neon floor), one stroke per line. */
export function neonGrid(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, cell = 80, alpha = 0.07): Graphics {
  for (let xx = x; xx <= x + w; xx += cell) g.moveTo(xx, y).lineTo(xx, y + h);
  for (let yy = y; yy <= y + h; yy += cell) g.moveTo(x, yy).lineTo(x + w, yy);
  g.stroke({ color: theme.colors.primary, width: 1.5, alpha });
  return g;
}

// ---- Ink sketch -----------------------------------------------------------------------------------------------------

export interface InkOptions {
  /** Outline width (default the theme outline, 4). */
  width?: number;
  /** Wash strength 0 to 1 (default 1: the pale wash fills the shape; 0 is an outline only). */
  wash?: number;
  /** Hatching along the lower edge, in design units of band height; 0 for none (default 0). */
  hatch?: number;
  /** Seed for the hand-drawn jitter. Give a moving shape a fixed seed so its outline does not shimmer. */
  seed?: number;
  /** Outline colour (default derived from the fill). */
  ink?: string;
}

/** Diagonal hatching lines clipped to a rectangle, a stroke per line (at most 14). */
export function hatchRect(g: Graphics, x: number, y: number, w: number, h: number, colour: string, alpha = 0.45, gap = 9, width = 1.6): Graphics {
  const n = Math.min(14, Math.ceil((w + h) / gap));
  const step = (w + h) / n;
  for (let i = 1; i < n; i++) {
    const d = i * step;
    // A 45 degree line x + y = d clipped to the rectangle, drawn from lower left to upper right.
    const x1 = Math.max(0, d - h);
    const y1 = Math.min(h, d);
    const x2 = Math.min(w, d);
    const y2 = Math.max(0, d - w);
    g.moveTo(x + x1, y + y1).lineTo(x + x2, y + y2);
  }
  g.stroke({ color: colour, width, alpha, cap: "round" });
  return g;
}

function inkLoop(g: Graphics, theme: GameTheme, pts: Pt[], wash: string | null, ink: string, width: number, wobble: number, seed: number): void {
  const a = wobblePoints(pts, wobble, seed);
  if (wash) {
    smoothPath(g, a, true);
    g.fill(wash);
  }
  smoothPath(g, a, true);
  g.stroke({ color: ink, width, cap: "round", join: "round" });
  // A second, thinner pass with other jitter: the sketched-twice look.
  const b = wobblePoints(pts, wobble * 1.3, seed + 7919);
  smoothPath(g, b, true);
  g.stroke({ color: ink, width: Math.max(1.5, width * 0.4), alpha: 0.5, cap: "round", join: "round" });
}

/** An ink-sketch rounded rectangle: pale wash, wobbling outline drawn twice, optional hatching along the bottom. */
export function inkRect(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, fill: string, o: InkOptions = {}): Graphics {
  const wobble = Math.min(theme.art?.wobble ?? 3, Math.min(w, h) / 6);
  const seed = o.seed ?? Math.round(x * 3 + y * 7 + w + h);
  const ink = o.ink ?? inkColour(theme, fill);
  const wash = (o.wash ?? 1) > 0 ? washColour(theme, fill) : null;
  inkLoop(g, theme, roundRectPoints(x, y, w, h, radius), wash, ink, o.width ?? Math.max(2, theme.shape.outline), wobble, seed);
  if ((o.hatch ?? 0) > 0) {
    const band = Math.min(o.hatch!, h * 0.5);
    hatchRect(g, x + 6, y + h - band - 5, Math.max(0, w - 12), band, ink, 0.4);
  }
  return g;
}

/** An ink-sketch circle. */
export function inkCircle(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string, o: InkOptions = {}): Graphics {
  const wobble = Math.min(theme.art?.wobble ?? 3, radius / 4);
  const seed = o.seed ?? Math.round(radius * 11 + 5);
  const ink = o.ink ?? inkColour(theme, fill);
  const wash = (o.wash ?? 1) > 0 ? washColour(theme, fill) : null;
  inkLoop(g, theme, circlePoints(cx, cy, radius), wash, ink, o.width ?? Math.max(2, theme.shape.outline), wobble, seed);
  if ((o.hatch ?? 0) > 0) {
    const band = Math.min(o.hatch!, radius);
    hatchRect(g, cx - radius * 0.55, cy + radius * 0.25, radius * 1.1, band * 0.8, ink, 0.4);
  }
  return g;
}

/** An ink-sketch polygon from flat [x, y, x, y, ...] coordinates. */
export function inkPoly(g: Graphics, theme: GameTheme, flat: number[], fill: string, o: InkOptions = {}): Graphics {
  const pts: Pt[] = [];
  for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i]!, y: flat[i + 1]! });
  // Subdivide the long edges so the wobble has somewhere to bend.
  const dense: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 40));
    for (let k = 0; k < n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  const ink = o.ink ?? inkColour(theme, fill);
  const wash = (o.wash ?? 1) > 0 ? washColour(theme, fill) : null;
  inkLoop(g, theme, dense, wash, ink, o.width ?? Math.max(2, theme.shape.outline), theme.art?.wobble ?? 3, o.seed ?? Math.round(flat[0]! * 5 + flat[1]!));
  return g;
}

/** A wobbling ink line or polyline from flat coordinates. */
export function inkLine(g: Graphics, theme: GameTheme, flat: number[], colour: string, width = 3, seed = 1): Graphics {
  const wobble = theme.art?.wobble ?? 3;
  const pts: Pt[] = [];
  for (let i = 0; i + 3 < flat.length + 0; i += 2) {
    const a = { x: flat[i]!, y: flat[i + 1]! };
    const b = { x: flat[i + 2]!, y: flat[i + 3]! };
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 36));
    for (let k = 0; k < n; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  pts.push({ x: flat[flat.length - 2]!, y: flat[flat.length - 1]! });
  const w = wobblePoints(pts, wobble * 0.7, seed);
  smoothPath(g, w, false);
  g.stroke({ color: colour, width, cap: "round", join: "round" });
  return g;
}

// ---- Direction-aware entry points ----------------------------------------------------------------------------------

/** A filled rounded rectangle in the game's art direction (neon outline, ink sketch, or plain fill plus theme outline). */
export function artRect(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, fill: string, o: NeonOptions & InkOptions = {}): Graphics {
  switch (artId(theme)) {
    case "neon":
      return neonRect(g, theme, x, y, w, h, radius, fill, o);
    case "sketch":
      return inkRect(g, theme, x, y, w, h, radius, fill, o);
    default:
      g.roundRect(x, y, w, h, radius).fill(fill);
      if (theme.shape.outline > 0) g.roundRect(x, y, w, h, radius).stroke({ color: theme.colors.ink, width: theme.shape.outline });
      return g;
  }
}

/** A filled circle in the game's art direction. */
export function artCircle(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string, o: NeonOptions & InkOptions = {}): Graphics {
  switch (artId(theme)) {
    case "neon":
      return neonCircle(g, theme, cx, cy, radius, fill, o);
    case "sketch":
      return inkCircle(g, theme, cx, cy, radius, fill, o);
    default:
      g.circle(cx, cy, radius).fill(fill);
      if (theme.shape.outline > 0) g.circle(cx, cy, radius).stroke({ color: theme.colors.ink, width: theme.shape.outline });
      return g;
  }
}

/** A filled polygon in the game's art direction. `flat` is [x, y, x, y, ...]. */
export function artPoly(g: Graphics, theme: GameTheme, flat: number[], fill: string, o: NeonOptions & InkOptions = {}): Graphics {
  switch (artId(theme)) {
    case "neon":
      return neonPoly(g, theme, flat, fill, o);
    case "sketch":
      return inkPoly(g, theme, flat, fill, o);
    default:
      g.poly(flat, true).fill(fill);
      if (theme.shape.outline > 0) g.poly(flat, true).stroke({ color: theme.colors.ink, width: theme.shape.outline });
      return g;
  }
}

/** A line in the game's art direction. */
export function artLine(g: Graphics, theme: GameTheme, flat: number[], colour: string, width = 3, seed = 1): Graphics {
  switch (artId(theme)) {
    case "neon":
      return neonLine(g, theme, flat, colour, { width });
    case "sketch":
      return inkLine(g, theme, flat, colour, width, seed);
    default:
      g.moveTo(flat[0]!, flat[1]!);
      for (let i = 2; i < flat.length; i += 2) g.lineTo(flat[i]!, flat[i + 1]!);
      g.stroke({ color: colour, width, cap: "round", join: "round" });
      return g;
  }
}

/** The direction's texture over a rectangle: scanlines for neon, nothing for the others (sketch hatches per object). */
export function artTexture(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number): Graphics {
  if (artId(theme) === "neon") scanlines(g, theme, x, y, w, h);
  return g;
}

/**
 * How a button or panel is drawn under the neon and sketch directions. `Button` and `drawPanel` call it after the other
 * directions' `drawArtSurface`; it returns true when it drew the surface, false for any other direction.
 */
export function drawInkNeonSurface(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, fill: string, kind: "button" | "panel"): boolean {
  switch (theme.art?.id) {
    case "neon":
      // A primary button is the one solid fill (it is button-sized, which the direction allows); a secondary button is a
      // dim tint with a light line, and a panel is its dark surface with a muted line.
      if (kind === "panel") {
        g.roundRect(x, y, w, h, radius).fill(fill);
        neonRect(g, theme, x, y, w, h, radius, mix(fill, theme.colors.textMuted, 0.55), { fill: 0, glow: 1, width: 2 });
      } else if (fill === theme.colors.secondary) {
        neonRect(g, theme, x, y, w, h, radius, mix(fill, theme.colors.text, 0.7), { fill: 0.35, glow: 1 });
      } else {
        neonRect(g, theme, x, y, w, h, radius, fill, { fill: 1, glow: 2 });
      }
      return true;
    case "sketch":
      // A pale wash with a wobbling ink outline; a button gets a few hatch strokes along its lower edge.
      inkRect(g, theme, x, y, w, h, radius, fill, { hatch: kind === "button" ? 14 : 0, seed: Math.round(w * 3 + h) });
      return true;
    default:
      return false;
  }
}

/** CSS colour with alpha, re-exported for DOM games that style with the same neon and ink colours. */
export { withAlpha as cssAlpha };
