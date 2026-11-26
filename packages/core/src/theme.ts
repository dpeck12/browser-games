import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { BUTTON_LABEL } from "./test-hook-types";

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

/** Text style in the display font (titles, buttons, HUD numbers). Colour defaults to `text`. */
export function displayStyle(theme: GameTheme, size: number, extra: TextStyleOptions = {}): TextStyleOptions {
  return {
    fill: theme.colors.text,
    fontFamily: displayFamily(theme),
    fontSize: size,
    fontWeight: String(theme.font.displayWeight) as TextStyleOptions["fontWeight"],
    letterSpacing: Math.round(theme.font.tracking * size * 10) / 10,
    ...extra,
  };
}

/** Text style in the body font (sentences, hints, captions). Colour defaults to `text`. */
export function bodyStyle(theme: GameTheme, size: number, extra: TextStyleOptions = {}): TextStyleOptions {
  return {
    fill: theme.colors.text,
    fontFamily: bodyFamily(theme),
    fontSize: size,
    fontWeight: String(theme.font.bodyWeight) as TextStyleOptions["fontWeight"],
    ...extra,
  };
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

/** Draws a themed panel (surface fill, panel radius, optional outline) into `g`. */
export function drawPanel(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number): Graphics {
  g.roundRect(x, y, w, h, theme.shape.panel).fill(theme.colors.surface);
  if (theme.shape.outline > 0) g.roundRect(x, y, w, h, theme.shape.panel).stroke({ color: theme.colors.ink, width: theme.shape.outline });
  return g;
}

export type ButtonKind = "primary" | "secondary";

/**
 * A themed button drawn from shapes and hit-tested in design coordinates. Replaces the per-game Button classes.
 * Colours, radius, outline, lip and shadow all come from the theme. Height is never below the theme's tap-target minimum.
 */
export class Button {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly label: Text;
  private readonly icon = new Graphics();
  private rect = { x: 0, y: 0, w: 0, h: 0 };
  private enabled = true;

  constructor(
    private readonly theme: GameTheme,
    text: string,
    private readonly kind: ButtonKind = "primary",
    private readonly w = 320,
    private readonly h = theme.shape.buttonHeight,
  ) {
    if (h < theme.shape.buttonHeight) this.h = theme.shape.buttonHeight;
    const fill = kind === "primary" ? theme.colors.onPrimary : theme.colors.text;
    this.label = new Text({ text: themeCase(theme, text), style: displayStyle(theme, theme.scale.button, { fill }) });
    this.label.anchor.set(0.5);
    this.root.addChild(this.bg, this.icon, this.label);
    // Lets display tests find this button and measure its tap target.
    this.root.label = BUTTON_LABEL;
  }

  setText(text: string): void {
    this.label.text = themeCase(this.theme, text);
  }

  /** Greyed out and ignoring taps. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.root.alpha = on ? 1 : 0.5;
    this.draw();
  }

  /** Small "video" icon at the left edge, for rewarded buttons when ads are on. */
  setVideoIcon(on: boolean): void {
    this.icon.clear();
    if (!on) return;
    const colour = this.kind === "primary" ? this.theme.colors.onPrimary : this.theme.colors.text;
    const x = this.rect.x + 26;
    const y = this.rect.y + this.h / 2;
    this.icon.roundRect(x, y - 13, 30, 26, 5).fill(colour).poly([x + 30, y - 6, x + 42, y - 13, x + 42, y + 13, x + 30, y + 6]).fill(colour);
  }

  /** The button's height in design units (never below the theme's minimum tap size). */
  get height(): number {
    return this.h;
  }

  /** Centre the button at (cx, cy). */
  place(cx: number, cy: number): void {
    this.rect = { x: cx - this.w / 2, y: cy - this.h / 2, w: this.w, h: this.h };
    this.label.position.set(cx, cy);
    this.draw();
  }

  contains(p: { x: number; y: number }): boolean {
    const r = this.rect;
    return this.enabled && this.root.visible && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  private draw(): void {
    const { x, y, w, h } = this.rect;
    const s = this.theme.shape;
    const fill = this.kind === "primary" ? this.theme.colors.primary : this.theme.colors.secondary;
    const g = this.bg.clear();
    if (s.shadow > 0) g.roundRect(x + s.shadow, y + s.shadow, w, h, s.radius).fill({ color: "#000000", alpha: 0.45 });
    if (s.lip > 0) g.roundRect(x, y + s.lip, w, h, s.radius).fill(darken(fill, 0.3));
    g.roundRect(x, y, w, h, s.radius).fill(fill);
    if (s.outline > 0) g.roundRect(x, y, w, h, s.radius).stroke({ color: this.theme.colors.ink, width: s.outline });
  }
}
