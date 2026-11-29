import type { Graphics } from "pixi.js";
import { darken, lightColour, mix, shadowInk, type GameTheme } from "./theme-helpers";

/**
 * Rendering helpers for the Poster and Paper cut-out art directions (#271, #272, docs/art-directions.md). Plain shapes
 * with alpha: no filters, no blur. Each helper caps the shapes it draws, so a scene stays inside the frame budget.
 * Colours come from the theme (`shadowInk`, `lightColour`, `mix`, `darken`), never raw hex.
 */

/** Small seeded generator (mulberry32), so the same seed always draws the same picture. */
export function artRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Poster -------------------------------------------------------------------------------------------------------

/** A hard (no blur) shadow of a rounded rect, offset down and right by `offset` (default the theme's `shape.shadow`). */
export function drawHardShadowRect(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, offset = theme.shape.shadow): Graphics {
  if (offset > 0) g.roundRect(x + offset, y + offset, w, h, radius).fill(shadowInk(theme));
  return g;
}

/** A hard shadow of a circle. */
export function drawHardShadowCircle(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, offset = theme.shape.shadow): Graphics {
  if (offset > 0) g.circle(cx + offset, cy + offset, radius).fill(shadowInk(theme));
  return g;
}

/** Text drop shadow options (Pixi `dropShadow`) for a poster title: hard, no blur. Pass as `dropShadow` in a text style. */
export function hardTextShadow(theme: GameTheme, distance = 6): { alpha: number; angle: number; blur: number; color: string; distance: number } {
  return { alpha: 1, angle: Math.PI / 4, blur: 0, color: shadowInk(theme), distance };
}

export interface HalftoneOptions {
  /** Distance between dot centres, design units. Default 16. */
  pitch?: number;
  /** Radius of the biggest dot. Default pitch * 0.5. */
  maxRadius?: number;
  alpha?: number;
  /** Where the dots are biggest: the named edge, the four `edges` of the box, or its `centre`. Default "bottom". */
  heavy?: "top" | "bottom" | "left" | "right" | "edges" | "centre";
  /** Upper limit on dots; the pitch grows to stay under it. Default 600. */
  maxDots?: number;
}

/**
 * A halftone screen in the box: a staggered grid of dots whose size follows a gradient (the print way to fake tone).
 * Dots under 1 unit are skipped. Use it for the ground behind play and for shading a big shape, never for small decoration.
 */
export function drawHalftone(g: Graphics, x: number, y: number, w: number, h: number, colour: string, opts: HalftoneOptions = {}): Graphics {
  let pitch = opts.pitch ?? 16;
  const maxDots = opts.maxDots ?? 600;
  while ((w / pitch) * (h / pitch) > maxDots) pitch += 2;
  const maxR = opts.maxRadius ?? pitch * 0.5;
  const heavy = opts.heavy ?? "bottom";
  let any = false;
  let row = 0;
  // Even rows are centred in the box, so the left and right edges look the same (the layout test's edge-strip rule).
  const cols = Math.max(1, Math.floor(w / pitch));
  const x0 = (w - (cols - 1) * pitch) / 2;
  for (let py = pitch / 2; py < h; py += pitch * 0.866, row++) {
    for (let px = x0 + (row % 2 ? pitch / 2 : 0); px < w; px += pitch) {
      const u = px / w;
      const v = py / h;
      let t: number;
      if (heavy === "top") t = 1 - v;
      else if (heavy === "bottom") t = v;
      else if (heavy === "left") t = 1 - u;
      else if (heavy === "right") t = u;
      else if (heavy === "edges") t = Math.min(1, Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2) ** 2;
      else t = 1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
      const r = maxR * t;
      if (r < 1) continue;
      g.circle(x + px, y + py, r);
      any = true;
    }
  }
  if (any) g.fill({ color: colour, alpha: opts.alpha ?? 1 });
  return g;
}

// ---- Paper cut-out ------------------------------------------------------------------------------------------------

/** The outline of a rounded rect with a small seeded wobble on each point: an edge cut by hand, never perfect. */
export function paperOutline(x: number, y: number, w: number, h: number, radius: number, seed: number, wobble = 1.2): number[] {
  const rnd = artRng(seed);
  const r = Math.min(radius, w / 2, h / 2);
  const pts: number[] = [];
  const jit = (): number => (rnd() - 0.5) * 2 * wobble;
  const corner = (cx: number, cy: number, from: number): void => {
    for (let i = 0; i <= 3; i++) {
      const a = from + (i * Math.PI) / 6;
      pts.push(cx + Math.cos(a) * r + jit(), cy + Math.sin(a) * r + jit());
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  return pts;
}

/** Soft offset shadow of a paper layer: two offset copies, the nearer one darker. Colour from the theme's `shadowInk`. */
function paperShadow(g: Graphics, theme: GameTheme, pts: number[], lift: number): void {
  const ink = shadowInk(theme);
  g.poly(pts.map((v, i) => (i % 2 ? v + lift * 1.7 : v + lift * 0.5))).fill({ color: ink, alpha: 0.1 });
  g.poly(pts.map((v, i) => (i % 2 ? v + lift : v + lift * 0.3))).fill({ color: ink, alpha: 0.16 });
}

export interface PaperLayerOptions {
  radius?: number;
  seed?: number;
  /** Shadow offset, design units. Default `theme.shape.shadow` (6). 0 draws no shadow. */
  lift?: number;
  /** Colours of sheets stacked on top of `fill`, each inset by `inset`. */
  layers?: readonly string[];
  inset?: number;
}

/** One sheet of cut card: soft offset shadow, then the fill, then optional smaller sheets glued on top of it. */
export function drawPaperLayer(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, fill: string, opts: PaperLayerOptions = {}): Graphics {
  const radius = opts.radius ?? Math.min(theme.shape.panel, Math.min(w, h) / 2);
  const seed = opts.seed ?? Math.round(x * 7 + y * 13 + w * 3 + h);
  const wobble = Math.max(0.6, theme.art?.wobble ?? 1);
  const lift = opts.lift ?? theme.shape.shadow;
  const pts = paperOutline(x, y, w, h, radius, seed, wobble);
  if (lift > 0) paperShadow(g, theme, pts, lift);
  g.poly(pts).fill(fill);
  const inset = opts.inset ?? 8;
  let i = 1;
  for (const c of opts.layers ?? []) {
    const k = inset * i;
    if (w - k * 2 < 8 || h - k * 2 < 8) break;
    g.poly(paperOutline(x + k, y + k, w - k * 2, h - k * 2, Math.max(2, radius - k * 0.6), seed + i * 31, wobble)).fill(c);
    i++;
  }
  return g;
}

/** A paper circle (a coin, a sun, a hill top): the shadow, the disc, and an optional smaller disc of another colour on it. */
export function drawPaperDisc(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string, inner?: string): Graphics {
  const lift = theme.shape.shadow;
  const ink = shadowInk(theme);
  if (lift > 0) {
    g.circle(cx + lift * 0.5, cy + lift * 1.7, radius).fill({ color: ink, alpha: 0.1 });
    g.circle(cx + lift * 0.3, cy + lift, radius).fill({ color: ink, alpha: 0.16 });
  }
  g.circle(cx, cy, radius).fill(fill);
  if (inner) g.circle(cx, cy, radius * 0.62).fill(inner);
  return g;
}

/**
 * Paper grain: tiny light and dark flecks scattered over the box, never more than `count` of each. Draw it once into a
 * static layer (the same seed always gives the same grain).
 */
export function drawGrain(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, seed = 1, count = 420): Graphics {
  const rnd = artRng(seed);
  const n = Math.min(count, 900);
  const dark = theme.mode === "dark" ? theme.colors.overlay : theme.colors.ink;
  const light = lightColour(theme);
  for (let i = 0; i < n; i++) g.rect(x + rnd() * w, y + rnd() * h, 2 + Math.floor(rnd() * 2), 2);
  g.fill({ color: dark, alpha: 0.06 });
  for (let i = 0; i < n; i++) g.rect(x + rnd() * w, y + rnd() * h, 2, 2 + Math.floor(rnd() * 2));
  g.fill({ color: light, alpha: 0.08 });
  return g;
}

/** A hill or ridge cut from paper: a seeded wavy top edge down to `baseY`, filled, with a soft shadow above it. */
export function drawPaperRidge(g: Graphics, theme: GameTheme, x: number, w: number, topY: number, baseY: number, amp: number, fill: string, seed: number): Graphics {
  const rnd = artRng(seed);
  const steps = Math.max(4, Math.round(w / 90));
  const top: number[] = [];
  // The two ends sit at the same height, so a wide view looks the same at its left and right edges (edge-strip rule).
  for (let i = 0; i <= steps; i++) top.push(x + (w * i) / steps, i === 0 || i === steps ? topY : topY + (rnd() - 0.5) * 2 * amp);
  const pts = [...top, x + w, baseY, x, baseY];
  const lift = theme.shape.shadow;
  if (lift > 0) g.poly(pts.map((v, i) => (i % 2 ? v - lift * 0.6 : v))).fill({ color: shadowInk(theme), alpha: 0.14 });
  g.poly(pts).fill(fill);
  return g;
}

/** The shade of a paper layer under another (used for the cut edge): the fill darkened a little. */
export function paperEdge(fill: string): string {
  return darken(fill, 0.14);
}

/** Mixes a layer toward the ground, so far sheets sit back behind near ones. */
export function paperRecede(theme: GameTheme, fill: string, amount: number): string {
  return mix(fill, theme.colors.bg, amount);
}

/**
 * How a button or panel is drawn under the Poster or Paper direction. `Button` and `drawPanel` call this first: it
 * returns true when it drew the surface, false when another direction or the classic code should.
 */
export function drawArtSurface(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, fill: string, kind: "button" | "panel"): boolean {
  switch (theme.art?.id) {
    case "poster": {
      // Big flat shape, hard offset shadow, black keyline; a halftone strip on a button gives it print tone.
      drawHardShadowRect(g, theme, x, y, w, h, radius);
      g.roundRect(x, y, w, h, radius).fill(fill);
      if (kind === "button") drawHalftone(g, x + 4, y + h * 0.45, w - 8, h * 0.55 - 4, darken(fill, 0.22), { pitch: 11, maxRadius: 4.2, heavy: "bottom", maxDots: 140 });
      if (theme.shape.outline > 0) g.roundRect(x, y, w, h, radius).stroke({ color: theme.colors.ink, width: theme.shape.outline });
      return true;
    }
    case "paper": {
      // A sheet of card with a soft offset shadow; a button has a lighter sheet glued on top, a panel a plain one.
      const top = kind === "button" ? [mix(fill, theme.mode === "dark" ? theme.colors.text : "#ffffff", 0.12)] : [];
      drawPaperLayer(g, theme, x, y, w, h, fill, { radius, layers: top, inset: 5 });
      return true;
    }
    default:
      return false;
  }
}
