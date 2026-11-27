import type { Rng } from "./rng";
import { darken, materialOf, mix, type GameTheme } from "./theme-helpers";
import { moodOf } from "./tokens";

/**
 * Pixi-free scenery generator (#218). `backdropLayers(theme, setting, rng)` returns up to three layers of plain shapes
 * (far, middle, near) that follow docs/art-rules.md: one flat colour per shape, repetition with seeded variation of up
 * to 30% in size and spacing (never in colour), scenery mixed toward the background so it never competes with play
 * objects. The same seed gives the same picture. Each layer tiles seamlessly over its `period`.
 */

export type BackdropSetting = "space" | "sea" | "sky" | "forest" | "desert" | "fire" | "ice" | "candy" | "ruins" | "neon" | "workshop" | "cosy" | "swamp" | "abstract";

export const BACKDROP_SETTINGS: readonly BackdropSetting[] = ["space", "sea", "sky", "forest", "desert", "fire", "ice", "candy", "ruins", "neon", "workshop", "cosy", "swamp", "abstract"];

export type Shape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; color: string; alpha?: number }
  | { kind: "poly"; points: number[]; color: string; alpha?: number }
  | { kind: "circle"; x: number; y: number; r: number; color: string; alpha?: number };

export interface BackdropLayer {
  name: "far" | "mid" | "near";
  /** Parallax factor: the layer moves this fraction of the camera (far 0.2, mid 0.5, near 0.8). */
  depth: number;
  /** Width after which the layer repeats. Shapes lie inside 0..period. */
  period: number;
  shapes: Shape[];
}

export interface BackdropOptions {
  /** Field size in design units. */
  w?: number;
  h?: number;
  /** y of the horizon, where the middle layer stands. Default 62% of the height. */
  horizon?: number;
  /** Keep only these layers (all are still generated, so the others do not change). For a game whose play objects need the near band clear. */
  only?: BackdropLayer["name"][];
}

type Family = "skyline" | "town" | "waves" | "trees" | "dunes" | "peaks" | "clouds" | "stars" | "hills";

// Which scenery families each setting uses, per layer. A layer may be omitted.
const RECIPE: Record<BackdropSetting, { far: Family; mid: Family; near?: Family; material: string; stars: boolean; moon: boolean }> = {
  space: { far: "stars", mid: "hills", material: "crystal", stars: true, moon: false },
  sea: { far: "clouds", mid: "waves", near: "waves", material: "water", stars: false, moon: false },
  sky: { far: "clouds", mid: "peaks", near: "hills", material: "cloud", stars: false, moon: false },
  forest: { far: "hills", mid: "trees", near: "trees", material: "grass", stars: false, moon: false },
  desert: { far: "peaks", mid: "dunes", near: "dunes", material: "sand", stars: false, moon: false },
  fire: { far: "peaks", mid: "peaks", near: "hills", material: "rust", stars: false, moon: false },
  ice: { far: "peaks", mid: "peaks", near: "hills", material: "ice", stars: false, moon: false },
  candy: { far: "clouds", mid: "hills", near: "hills", material: "crystal", stars: false, moon: false },
  ruins: { far: "hills", mid: "town", near: "skyline", material: "stone", stars: true, moon: true },
  neon: { far: "stars", mid: "skyline", near: "skyline", material: "glow", stars: true, moon: false },
  workshop: { far: "hills", mid: "skyline", near: "skyline", material: "metal", stars: false, moon: false },
  cosy: { far: "clouds", mid: "town", near: "hills", material: "wood", stars: false, moon: false },
  swamp: { far: "hills", mid: "trees", near: "trees", material: "slime", stars: false, moon: true },
  abstract: { far: "stars", mid: "hills", material: "crystal", stars: false, moon: false },
};

/** Splits `period` into widths of `min`..`max` (a 30% spread is built in by choosing the range) summing to exactly `period`. */
export function spanWidths(rng: Rng, period: number, min: number, max: number): number[] {
  const widths: number[] = [];
  let sum = 0;
  while (sum < period) {
    const w = rng.range(min, max);
    widths.push(w);
    sum += w;
  }
  const k = period / sum;
  return widths.map((w) => w * k);
}

const rect = (x: number, y: number, w: number, h: number, color: string, alpha?: number): Shape => ({ kind: "rect", x, y, w, h, color, ...(alpha !== undefined ? { alpha } : {}) });
const poly = (points: number[], color: string, alpha?: number): Shape => ({ kind: "poly", points, color, ...(alpha !== undefined ? { alpha } : {}) });
const circle = (x: number, y: number, r: number, color: string, alpha?: number): Shape => ({ kind: "circle", x, y, r, color, ...(alpha !== undefined ? { alpha } : {}) });

interface Ctx {
  rng: Rng;
  period: number;
  base: number; // y where this layer stands
  height: number; // typical height of its shapes
  color: string;
  detail: string;
}

function skyline(c: Ctx): Shape[] {
  const out: Shape[] = [];
  let x = 0;
  for (const w of spanWidths(c.rng, c.period, 90, 150)) {
    const h = c.height * c.rng.range(0.7, 1.3);
    out.push(rect(x, c.base - h, w, h, c.color));
    // Window rows: plain rectangles in the detail colour, a few per tower.
    const cols = Math.max(1, Math.floor(w / 36));
    const rows = Math.max(1, Math.floor(h / 70));
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        if (c.rng.chance(0.55)) out.push(rect(x + 12 + k * ((w - 24) / cols), c.base - h + 18 + r * 60, 14, 22, c.detail));
      }
    }
    x += w;
  }
  return out;
}

/** Gabled roofs (the Moonlit Fang failure, docs/art-rules.md): wall, then roof, then one detail. */
function town(c: Ctx): Shape[] {
  const out: Shape[] = [];
  let x = 0;
  for (const w of spanWidths(c.rng, c.period, 110, 190)) {
    const wallH = c.height * c.rng.range(0.7, 1.3) * 0.55;
    const over = w * 0.08;
    const roofH = w * c.rng.range(0.45, 0.6);
    out.push(rect(x, c.base - wallH, w, wallH, c.color));
    out.push(poly([x - over, c.base - wallH, x + w / 2, c.base - wallH - roofH, x + w + over, c.base - wallH], c.color));
    if (c.rng.chance(0.5)) out.push(rect(x + w * 0.68, c.base - wallH - roofH * 0.75, w * 0.1, roofH * 0.4, c.detail));
    else out.push(rect(x + w * 0.4, c.base - wallH * 0.7, w * 0.2, wallH * 0.35, c.detail));
    x += w;
  }
  return out;
}

function waves(c: Ctx): Shape[] {
  const out: Shape[] = [];
  const cycles = Math.max(2, Math.round(c.period / 320));
  const amp = c.height * 0.12;
  const phase = c.rng.range(0, Math.PI * 2);
  const steps = cycles * 12;
  const pts: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * c.period;
    pts.push(x, c.base - c.height * 0.5 + Math.sin((i / steps) * cycles * Math.PI * 2 + phase) * amp);
  }
  pts.push(c.period, c.base + c.height, 0, c.base + c.height);
  out.push(poly(pts, c.color));
  return out;
}

function trees(c: Ctx): Shape[] {
  const out: Shape[] = [];
  let x = 0;
  for (const w of spanWidths(c.rng, c.period, 70, 110)) {
    const h = c.height * c.rng.range(0.7, 1.3);
    out.push(rect(x + w * 0.45, c.base - h * 0.25, w * 0.1, h * 0.25, c.detail));
    out.push(poly([x, c.base - h * 0.2, x + w / 2, c.base - h, x + w, c.base - h * 0.2], c.color));
    x += w;
  }
  return out;
}

function dunes(c: Ctx): Shape[] {
  return waves({ ...c, height: c.height * 1.2 });
}

function peaks(c: Ctx): Shape[] {
  const out: Shape[] = [];
  let x = 0;
  for (const w of spanWidths(c.rng, c.period, 180, 280)) {
    const h = c.height * c.rng.range(0.7, 1.3);
    out.push(poly([x, c.base, x + w / 2, c.base - h, x + w, c.base], c.color));
    x += w;
  }
  return out;
}

function hills(c: Ctx): Shape[] {
  const out: Shape[] = [];
  let x = 0;
  for (const w of spanWidths(c.rng, c.period, 220, 340)) {
    const h = c.height * c.rng.range(0.7, 1.3);
    out.push(circle(x + w / 2, c.base + w * 0.35, Math.max(w * 0.5, h), c.color));
    x += w;
  }
  return out;
}

function clouds(c: Ctx): Shape[] {
  const out: Shape[] = [];
  let x = 0;
  for (const w of spanWidths(c.rng, c.period, 200, 320)) {
    const r = (w / 6) * c.rng.range(0.7, 1.3);
    const y = c.base - c.height * c.rng.range(0.4, 1.3);
    out.push(circle(x + w * 0.35, y, r, c.color), circle(x + w * 0.5, y - r * 0.4, r * 1.2, c.color), circle(x + w * 0.65, y, r * 0.9, c.color));
    x += w;
  }
  return out;
}

function stars(c: Ctx): Shape[] {
  const out: Shape[] = [];
  const n = Math.round(c.period / 40);
  for (let i = 0; i < n; i++) {
    const big = c.rng.chance(0.15);
    out.push(circle(c.rng.range(0, c.period), c.rng.range(0, c.base), big ? 3 : 1.8, c.color, big ? 0.9 : 0.6));
  }
  return out;
}

const FAMILIES: Record<Family, (c: Ctx) => Shape[]> = { skyline, town, waves, trees, dunes, peaks, clouds, stars, hills };

/**
 * Generates the layers for a setting. Colours are chosen by role: far is the background lifted a little toward the
 * surface, middle is the surface pulled toward the background, near is the setting's material pulled toward the
 * background. On dark themes everything stays darker than play objects; on light themes it stays paler.
 */
export function backdropLayers(theme: GameTheme, setting: BackdropSetting, rng: Rng, o: BackdropOptions = {}): BackdropLayer[] {
  const w = o.w ?? 1280;
  const h = o.h ?? 720;
  const horizon = o.horizon ?? h * 0.62;
  const r = RECIPE[setting];
  const bg = theme.colors.bg;
  const material = theme.materials[r.material] ?? materialOf(theme, "stone");
  // On a subtle dark palette (surface barely lighter than bg) mixing only between the two is invisible, so dark themes
  // lift the bands toward the text colour a little (found on Moonlit Fang, #225). They stay far darker than play objects.
  const dark = theme.mode === "dark";
  const far = dark ? mix(mix(bg, theme.colors.surface, 0.6), theme.colors.text, 0.05) : mix(bg, theme.colors.surface, 0.5);
  const mid = dark ? mix(theme.colors.surface, theme.colors.text, 0.09) : mix(theme.colors.surface, bg, 0.3);
  const near = mix(material, bg, 0.55);
  const detailOf = (c: string) => (theme.mode === "dark" ? mix(c, theme.colors.text, 0.12) : darken(c, 0.2));
  const layers: BackdropLayer[] = [];

  const build = (name: BackdropLayer["name"], family: Family, depth: number, base: number, height: number, color: string): void => {
    const layerRng = rng.fork(); // each layer gets its own stream so adding one does not reshuffle the others
    const shapes = FAMILIES[family]({ rng: layerRng, period: w, base, height, color, detail: family === "stars" ? theme.colors.text : detailOf(color) });
    layers.push({ name, depth, period: w, shapes });
  };

  build("far", r.far, 0.2, horizon - 20, h * (r.far === "stars" ? 0.55 : 0.28), r.far === "stars" ? theme.colors.text : far);
  if (r.stars && r.far !== "stars") {
    const layerRng = rng.fork();
    layers[0]!.shapes.unshift(...stars({ rng: layerRng, period: w, base: horizon * 0.7, height: 0, color: theme.colors.text, detail: theme.colors.text }));
  }
  if (r.moon) {
    const moonR = Math.round(h * 0.07);
    layers[0]!.shapes.push(circle(w * 0.78, h * 0.18, moonR, mix(bg, theme.colors.text, 0.35)));
  }
  build("mid", r.mid, 0.5, horizon + 40, h * 0.3, mid);
  if (r.near) build("near", r.near, 0.8, h - 10, h * 0.22, near);
  // The mood can lift the far band slightly: playful and cosy scenery is a little brighter than eerie or tense.
  const lift = moodOf(theme) === "playful" || moodOf(theme) === "cosy" ? 0.08 : 0;
  if (lift > 0) for (const s of layers[0]!.shapes) if (s.kind !== "circle" || s.alpha === undefined) s.color = mix(s.color, theme.colors.text, lift);
  return o.only ? layers.filter((l) => o.only!.includes(l.name)) : layers;
}

/** Total number of shapes across layers (the performance test keeps this under a budget). */
export function backdropShapeCount(layers: BackdropLayer[]): number {
  return layers.reduce((n, l) => n + l.shapes.length, 0);
}
