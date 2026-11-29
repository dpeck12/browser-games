/**
 * Pixi-free design tokens that depend on a game's mood: depth (#216), motion (#220) and layout (#223).
 * Import from "@bg/core/tokens" in games that do not use Pixi; everything here is also re-exported from "@bg/core".
 * See docs/design-system.md section 8.
 */
import type { GameTheme } from "./theme-helpers";

type ArtId = NonNullable<GameTheme["art"]>["id"];

export type Mood = "calm" | "tense" | "playful" | "cosy" | "eerie" | "heroic" | "mechanical";

export const MOODS: readonly Mood[] = ["calm", "tense", "playful", "cosy", "eerie", "heroic", "mechanical"];

// The display font is unique per mood (docs/design-system.md 3c), so it identifies the mood of a generated theme
// without regenerating every theme.ts.
const MOOD_BY_DISPLAY_FONT: Record<string, Mood> = {
  Quicksand: "calm",
  "Barlow Condensed": "tense",
  Fredoka: "playful",
  "Baloo 2": "cosy",
  Cinzel: "eerie",
  Oswald: "heroic",
  "Chakra Petch": "mechanical",
};

/** The mood of a theme: `theme.mood` if set, otherwise worked out from its display font. Falls back to "calm". */
export function moodOf(theme: GameTheme): Mood {
  return (theme as { mood?: Mood }).mood ?? MOOD_BY_DISPLAY_FONT[theme.font.display] ?? "calm";
}

// --- depth (#216) -----------------------------------------------------------------------------------------------

/**
 * How a mood adds depth to flat shapes. Every effect is built from a few extra shapes with alpha (no filters, no
 * blur), so the cost is a handful of draw calls per object. Alphas are of the colour named in the helper.
 */
export interface DepthTokens {
  /** Light strip along the top of an object: height as a fraction of the object, and its alpha. 0 alpha means none. */
  highlight: { height: number; alpha: number };
  /** Glow ring around an object: how many stacked rings, how far they reach in design px, and the alpha of the nearest. */
  glow: { rings: number; reach: number; alpha: number };
  /** Shadow under an object. "hard" is an offset copy, "soft" is stacked growing copies, "none" draws nothing. */
  shadow: { kind: "hard" | "soft" | "none"; offset: number; alpha: number; layers: number };
  /** Dark edge of the screen: alpha at the corners, 0 means none. */
  vignette: number;
  /** How much lighter the top of a sky or panel gradient is than the bottom (0 flat, 1 strong). */
  gradient: number;
}

const DEPTH: Record<Mood, DepthTokens> = {
  calm: { highlight: { height: 0.18, alpha: 0.12 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "soft", offset: 8, alpha: 0.18, layers: 3 }, vignette: 0, gradient: 0.35 },
  tense: { highlight: { height: 0, alpha: 0 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "hard", offset: 6, alpha: 0.45, layers: 1 }, vignette: 0.35, gradient: 0.15 },
  playful: { highlight: { height: 0.3, alpha: 0.28 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "hard", offset: 8, alpha: 0.35, layers: 1 }, vignette: 0, gradient: 0.25 },
  cosy: { highlight: { height: 0.22, alpha: 0.18 }, glow: { rings: 3, reach: 18, alpha: 0.1 }, shadow: { kind: "soft", offset: 6, alpha: 0.2, layers: 3 }, vignette: 0.15, gradient: 0.3 },
  eerie: { highlight: { height: 0, alpha: 0 }, glow: { rings: 4, reach: 30, alpha: 0.3 }, shadow: { kind: "none", offset: 0, alpha: 0, layers: 0 }, vignette: 0.55, gradient: 0.2 },
  heroic: { highlight: { height: 0.2, alpha: 0.2 }, glow: { rings: 2, reach: 14, alpha: 0.12 }, shadow: { kind: "hard", offset: 5, alpha: 0.4, layers: 1 }, vignette: 0.25, gradient: 0.3 },
  mechanical: { highlight: { height: 0.1, alpha: 0.1 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "hard", offset: 4, alpha: 0.35, layers: 1 }, vignette: 0.2, gradient: 0.1 },
};

/**
 * Depth per art direction (#253). A theme with an `art` field uses these instead of its mood's depth. Directions add
 * their own entry when a game first uses them.
 */
const ART_DEPTH: Partial<Record<ArtId, DepthTokens>> = {
  // Paper: flat layers, no glow or highlight, a soft shadow that is an offset (two copies), no vignette.
  paper: { highlight: { height: 0, alpha: 0 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "soft", offset: 6, alpha: 0.2, layers: 2 }, vignette: 0, gradient: 0 },
  // Neon: light comes from the line's own glow (two rings), nothing is shadowed, filled or lifted.
  neon: { highlight: { height: 0, alpha: 0 }, glow: { rings: 2, reach: 12, alpha: 0.18 }, shadow: { kind: "none", offset: 0, alpha: 0, layers: 0 }, vignette: 0.3, gradient: 0 },
  // Sketch: flat paper, no gloss and no cast shadow; depth is hatching, drawn by the ink helpers.
  sketch: { highlight: { height: 0, alpha: 0 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "none", offset: 0, alpha: 0, layers: 0 }, vignette: 0, gradient: 0 },
  // Poster: flat, one hard offset shadow, no gradient or vignette (tone comes from halftone dots).
  poster: { highlight: { height: 0, alpha: 0 }, glow: { rings: 0, reach: 0, alpha: 0 }, shadow: { kind: "hard", offset: 8, alpha: 1, layers: 1 }, vignette: 0, gradient: 0 },
};

/** Depth tokens for a theme: its art direction's if it has one that defines depth, otherwise its mood's. */
export function depthOf(theme: GameTheme): DepthTokens {
  return (theme.art ? ART_DEPTH[theme.art.id] : undefined) ?? DEPTH[moodOf(theme)];
}

/** Worst-case extra shapes one object costs under these tokens (used by the performance-budget test). */
export function depthShapeCost(d: DepthTokens): number {
  return (d.highlight.alpha > 0 ? 1 : 0) + d.glow.rings + (d.shadow.kind === "none" ? 0 : d.shadow.layers);
}

// --- motion (#220) ----------------------------------------------------------------------------------------------

export type EasingName = "outQuad" | "inOutQuad" | "outCubic" | "outBack" | "outElastic";
export type Material = "wood" | "water" | "stone" | "metal" | "fire" | "slime" | "glow" | "gold";

/** How things move in a mood: how long, how springy, how much they squash. Durations are in seconds. */
export interface MotionTokens {
  /** Easing for things entering (popups, titles, buttons appearing). */
  enter: EasingName;
  /** Easing for things leaving and for screen transitions. */
  exit: EasingName;
  /** Short, base and long durations: button press and score pop, popups, screen transitions. */
  fast: number;
  base: number;
  slow: number;
  /** Squash on landing and pressing: the fraction a shape loses in height (and gains in width). 0 is rigid. */
  squash: number;
  /** Scale a button shrinks to while pressed. */
  press: number;
  /** Peak scale of a score pop before it settles to 1. */
  pop: number;
  /** Screen transition style. */
  transition: "fade" | "slide" | "wipe" | "iris";
}

const MOTION: Record<Mood, MotionTokens> = {
  calm: { enter: "outCubic", exit: "inOutQuad", fast: 0.18, base: 0.4, slow: 0.7, squash: 0.06, press: 0.97, pop: 1.12, transition: "fade" },
  tense: { enter: "outQuad", exit: "outQuad", fast: 0.1, base: 0.22, slow: 0.35, squash: 0, press: 0.94, pop: 1.2, transition: "wipe" },
  playful: { enter: "outBack", exit: "outCubic", fast: 0.14, base: 0.34, slow: 0.55, squash: 0.22, press: 0.9, pop: 1.4, transition: "iris" },
  cosy: { enter: "outBack", exit: "inOutQuad", fast: 0.18, base: 0.4, slow: 0.65, squash: 0.14, press: 0.95, pop: 1.2, transition: "fade" },
  eerie: { enter: "outCubic", exit: "inOutQuad", fast: 0.2, base: 0.5, slow: 0.9, squash: 0.04, press: 0.98, pop: 1.1, transition: "fade" },
  heroic: { enter: "outElastic", exit: "outCubic", fast: 0.14, base: 0.3, slow: 0.5, squash: 0.1, press: 0.94, pop: 1.3, transition: "slide" },
  mechanical: { enter: "outQuad", exit: "outQuad", fast: 0.08, base: 0.2, slow: 0.3, squash: 0, press: 0.95, pop: 1.15, transition: "slide" },
};

/** Motion tokens for a theme's mood. */
export function motionOf(theme: GameTheme): MotionTokens {
  return MOTION[moodOf(theme)];
}

/** A burst recipe for a material: how many bits, how fast, how long, how they fall, what shape they are. */
export interface MaterialBurst {
  count: number;
  speed: [number, number];
  life: [number, number];
  size: [number, number];
  gravity: number;
  /** Cone half-width in radians around the direction (a full circle is 2π). */
  spread: number;
}

/** Recipes by material. The colour always comes from the theme (`materialOf`), never from here. */
export const MATERIAL_BURSTS: Record<Material, MaterialBurst> = {
  wood: { count: 10, speed: [120, 340], life: [0.35, 0.7], size: [5, 10], gravity: 900, spread: Math.PI * 1.2 },
  water: { count: 16, speed: [100, 300], life: [0.3, 0.6], size: [3, 7], gravity: 1100, spread: Math.PI * 0.9 },
  stone: { count: 8, speed: [90, 260], life: [0.4, 0.8], size: [6, 12], gravity: 1000, spread: Math.PI * 1.4 },
  metal: { count: 12, speed: [200, 480], life: [0.2, 0.45], size: [2, 5], gravity: 700, spread: Math.PI * 2 },
  fire: { count: 14, speed: [60, 220], life: [0.3, 0.7], size: [4, 9], gravity: -300, spread: Math.PI * 0.8 },
  slime: { count: 12, speed: [60, 200], life: [0.4, 0.8], size: [5, 11], gravity: 800, spread: Math.PI * 1.6 },
  glow: { count: 14, speed: [30, 140], life: [0.6, 1.1], size: [3, 8], gravity: -40, spread: Math.PI * 2 },
  gold: { count: 12, speed: [140, 360], life: [0.4, 0.8], size: [3, 7], gravity: 800, spread: Math.PI * 1.6 },
};

// --- layout (#223) ----------------------------------------------------------------------------------------------

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Design-unit spacing scale. Use these and nothing in between. */
export const SPACE = { xs: 8, s: 16, m: 24, l: 32, xl: 48, xxl: 64, huge: 96 } as const;

/** The play field in design units (same as DESIGN_WIDTH and DESIGN_HEIGHT in scale.ts). */
export const FIELD = { w: 1280, h: 720 } as const;

/**
 * Safe zones in design units. HUD goes in the top band; the pause button in the top-right corner; thumbs rest on the
 * bottom corners, so no HUD reads from there. Nothing the player must read sits in the outer `edge` margin (phone
 * notches, rounded corners and portal chrome).
 */
export const SAFE = {
  edge: SPACE.m,
  hudTop: { x: SPACE.m, y: SPACE.m, w: FIELD.w - SPACE.m * 2, h: 88 } as Rect,
  pause: { x: FIELD.w - SPACE.m - 88, y: SPACE.m, w: 88, h: 88 } as Rect,
  thumbLeft: { x: 0, y: FIELD.h - 240, w: 320, h: 240 } as Rect,
  thumbRight: { x: FIELD.w - 320, y: FIELD.h - 240, w: 320, h: 240 } as Rect,
} as const;

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export interface TitleLayout {
  title: Rect;
  subtitle: Rect;
  play: Rect;
  secondary: Rect;
  footer: Rect;
}

/** Title screen: title in the upper third, one primary button at the centre-low, secondary row under it. */
export function titleLayout(theme: GameTheme): TitleLayout {
  const bh = theme.shape.buttonHeight;
  const cx = FIELD.w / 2;
  const title = { x: cx - 480, y: 120, w: 960, h: theme.scale.title + SPACE.s };
  const subtitle = { x: cx - 420, y: title.y + title.h + SPACE.s, w: 840, h: theme.scale.body + SPACE.s };
  const play = { x: cx - 180, y: 430, w: 360, h: bh };
  const secondary = { x: cx - 180, y: play.y + bh + SPACE.m, w: 360, h: bh };
  const footer = { x: SAFE.edge, y: FIELD.h - SAFE.edge - theme.scale.caption, w: FIELD.w - SAFE.edge * 2, h: theme.scale.caption };
  return { title, subtitle, play, secondary, footer };
}

export interface PlayLayout {
  hudLeft: Rect;
  hudCentre: Rect;
  hudRight: Rect;
  pause: Rect;
  field: Rect;
}

/** Play screen: score left, progress or lives centre, pause top right, and the field under the HUD band. */
export function playLayout(): PlayLayout {
  const band = SAFE.hudTop;
  const pause = SAFE.pause;
  const side = 360;
  const hudLeft = { x: band.x, y: band.y, w: side, h: band.h };
  const hudRight = { x: pause.x - SPACE.m - side, y: band.y, w: side, h: band.h };
  const hudCentre = { x: hudLeft.x + side + SPACE.m, y: band.y, w: hudRight.x - SPACE.m - (hudLeft.x + side + SPACE.m), h: band.h };
  const field = { x: 0, y: band.y + band.h + SPACE.s, w: FIELD.w, h: FIELD.h - (band.y + band.h + SPACE.s) };
  return { hudLeft, hudCentre, hudRight, pause, field };
}

export interface EndLayout {
  panel: Rect;
  heading: Rect;
  score: Rect;
  buttons: Rect[];
}

/** End screen: a centred panel with the heading, the score, and one to three buttons stacked under it. */
export function endLayout(theme: GameTheme, buttonCount = 2): EndLayout {
  const bh = theme.shape.buttonHeight;
  const n = Math.min(3, Math.max(1, buttonCount));
  const buttonsH = n * bh + (n - 1) * SPACE.s;
  const h = SPACE.l + theme.scale.heading + SPACE.m + theme.scale.title + SPACE.xl + buttonsH + SPACE.l;
  const w = 720;
  const panel = { x: (FIELD.w - w) / 2, y: Math.max(SAFE.edge, (FIELD.h - h) / 2), w, h };
  const heading = { x: panel.x + SPACE.l, y: panel.y + SPACE.l, w: w - SPACE.l * 2, h: theme.scale.heading };
  const score = { x: heading.x, y: heading.y + heading.h + SPACE.m, w: heading.w, h: theme.scale.title };
  const buttons: Rect[] = [];
  let y = score.y + score.h + SPACE.xl;
  for (let i = 0; i < n; i++) {
    buttons.push({ x: panel.x + (w - 400) / 2, y, w: 400, h: bh });
    y += bh + SPACE.s;
  }
  return { panel, heading, score, buttons };
}
