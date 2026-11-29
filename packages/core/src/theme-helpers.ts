/**
 * Pixi-free theme helpers: the GameTheme type, colour maths and font loading. Import from "@bg/core/theme-helpers" in
 * games that do not use Pixi; everything here is also re-exported from "@bg/core".
 */
/**
 * The look of one game: colour roles, object materials, fonts and shapes. Each game has a generated
 * `src/theme.ts` (from scripts/design/apply-briefs.mjs) that exports one of these. Games read colours by role
 * name instead of hard-coding hex values. See docs/design-system.md.
 */
export interface GameTheme {
  /** Game title, for tooling. */
  name: string;
  mode: "dark" | "light";
  colors: {
    bg: string;
    surface: string;
    /** Pause and game-over dimmer. Draw it at alpha 0.75. */
    overlay: string;
    text: string;
    textMuted: string;
    /** The one main call to action, progress, the player. */
    primary: string;
    /** Label colour on a primary button. */
    onPrimary: string;
    secondary: string;
    /** Titles, score, highlights, rewards. */
    accent: string;
    positive: string;
    danger: string;
    /** Dark colour for outlines. */
    ink: string;
  };
  /** Every material colour in this theme, by name (wood, stone, water, ...). */
  materials: Record<string, string>;
  /** The four materials this game uses most, in order, already separated from each other. */
  entities: [string, string, string, string];
  font: {
    display: string;
    body: string;
    displayWeight: number;
    bodyWeight: number;
    titleCase: "none" | "upper";
    /** Letter spacing as a fraction of the font size. */
    tracking: number;
    /** Font files to load, relative to the page (for example "./fonts/fredoka-700.woff2"). */
    files: { family: string; weight: number; url: string }[];
  };
  shape: {
    /** Button corner radius, design units. */
    radius: number;
    /** Panel corner radius. */
    panel: number;
    /** Outline width on titles, buttons, panels and objects. 0 means none. */
    outline: number;
    /** Darker band under a button. 0 means none. */
    lip: number;
    /** Hard drop shadow offset. 0 means none. */
    shadow: number;
    /** Object corner rounding as a fraction of the shorter side (0 square, 0.5 pill). */
    object: number;
    /** Minimum button height (88, the project's tap-target rule). */
    buttonHeight: number;
  };
  /** Type scale in design units. Nothing the player must read goes below `caption`. */
  scale: { title: number; heading: number; button: number; body: number; caption: number; legal: number };
  /**
   * The brief's mood, set when the display font no longer identifies it (a game on an art direction uses that
   * direction's display font). Depth and motion tokens read it first (`moodOf`).
   */
  mood?: "calm" | "tense" | "playful" | "cosy" | "eerie" | "heroic" | "mechanical";
  /**
   * Rendering style from the game's art direction (#253, docs/art-directions.md). Absent on a game that keeps the
   * classic look. `pixelGrid` is 0 for smooth edges, otherwise the unit everything snaps to (see `snapTo`).
   */
  art?: {
    id: "paper" | "neon" | "sketch" | "pixel" | "toy" | "poster";
    pixelGrid: number;
    texture: "none" | "grain" | "halftone" | "scanline" | "hatch";
    lighting: "flat" | "lit" | "glow";
    wobble: number;
  };
}

/** Rounds `v` to the theme's pixel grid (a multiple of `art.pixelGrid`); returns `v` unchanged when the theme has no grid. */
export function snapTo(theme: GameTheme, v: number): number {
  const grid = theme.art?.pixelGrid ?? 0;
  return grid > 0 ? Math.round(v / grid) * grid : v;
}

const SYSTEM_FALLBACK = "system-ui, -apple-system, Segoe UI, sans-serif";

/** CSS font-family value for the display font, with the system font as fallback. */
export function displayFamily(theme: GameTheme): string {
  return `${theme.font.display}, ${SYSTEM_FALLBACK}`;
}
/** CSS font-family value for the body font, with the system font as fallback. */
export function bodyFamily(theme: GameTheme): string {
  return `${theme.font.body}, ${SYSTEM_FALLBACK}`;
}

/**
 * Loads the theme's font files. Call once at start-up, before the first scene draws, so the first frame already uses
 * the real fonts. Never rejects and never waits longer than `timeoutMs`: if a font fails or is slow, the game starts
 * with the system font instead of hanging.
 */
export async function loadThemeFonts(theme: GameTheme, timeoutMs = 3000): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return;
  const loads = theme.font.files.map(async (f) => {
    const face = new FontFace(f.family, `url(${f.url}) format("woff2")`, { weight: String(f.weight) });
    await face.load();
    document.fonts.add(face);
  });
  const all = Promise.allSettled(loads).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
  await Promise.race([all, timeout]);
}

/** Applies the theme's title case rule ("none" leaves the text as written). */
export function themeCase(theme: GameTheme, text: string): string {
  return theme.font.titleCase === "upper" ? text.toUpperCase() : text;
}

/** Mixes a #rrggbb colour toward black by `amount` (0 to 1). Used for button lips. */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = 1 - Math.min(1, Math.max(0, amount));
  const c = (shift: number) => Math.round(((n >> shift) & 255) * f);
  return "#" + [16, 8, 0].map((s) => c(s).toString(16).padStart(2, "0")).join("");
}

/** Corner radius for a game object of the given size under this theme. */
export function objectRadius(theme: GameTheme, width: number, height: number): number {
  return Math.round(Math.min(width, height) * theme.shape.object);
}

/** Mixes two #rrggbb colours: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const k = Math.min(1, Math.max(0, t));
  const c = (shift: number) => Math.round(((x >> shift) & 255) * (1 - k) + ((y >> shift) & 255) * k);
  return "#" + [16, 8, 0].map((s) => c(s).toString(16).padStart(2, "0")).join("");
}

/** #rrggbb to an "rgba(r, g, b, a)" string, for CSS overlays. (For Pixi, pass { color, alpha } instead.) */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * The colour that lights things on this theme: the text colour on a dark theme (light on dark), white on a light theme
 * (where the text colour is dark and would darken a highlight instead). Use it for highlights, foam, glints and sky lift.
 */
export function lightColour(theme: GameTheme): string {
  return theme.mode === "dark" ? theme.colors.text : "#ffffff";
}

/**
 * Colour of a drop shadow. Classic themes use black. Paper uses its warm ink (a softer shadow on card). Poster uses black
 * on a light theme and, on a dark theme where black would vanish into the ground, a lifted slab of the ground colour.
 */
export function shadowInk(theme: GameTheme): string {
  if (theme.art?.id === "paper") return theme.colors.ink;
  if (theme.art?.id === "poster" && theme.mode === "dark") return mix(theme.colors.bg, theme.colors.text, 0.16);
  return "#000000";
}

/** A material colour by name. Throws if the theme has no such material, so a typo fails loudly instead of drawing "undefined". */
export function materialOf(theme: GameTheme, name: string): string {
  const c = theme.materials[name];
  if (c === undefined) throw new Error(`theme "${theme.name}" has no material "${name}"`);
  return c;
}

/**
 * Outline colour for an object filled with `fill`. On a light theme it is the fill darkened (a classic dark outline).
 * On a dark theme a dark outline vanishes into the background, so it is the fill lightened toward the text colour
 * (a rim light) instead. Use it for characters, enemies and pieces; UI text keeps `theme.colors.ink` (#137).
 */
export function outlineColour(theme: GameTheme, fill: string): string {
  return theme.mode === "dark" ? mix(fill, theme.colors.text, 0.4) : darken(fill, 0.5);
}

