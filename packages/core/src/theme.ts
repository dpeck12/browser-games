import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { drawInkNeonSurface } from "./art-ink-neon";
import { drawArtSurface } from "./art-poster-paper";
import { BUTTON_LABEL } from "./test-hook-types";
import { darken, displayFamily, bodyFamily, lightColour, shadowInk, snapTo, themeCase, type GameTheme } from "./theme-helpers";

// Pixi-free parts of the theme (the GameTheme type, colour helpers, font loading) live in ./theme-helpers so that
// games that do not use Pixi (Wobble Wheels) can import them without pulling it in (#138). Re-exported here.
export { bodyFamily, darken, displayFamily, lightColour, loadThemeFonts, materialOf, mix, objectRadius, outlineColour, shadowInk, snapTo, themeCase, withAlpha, type GameTheme } from "./theme-helpers";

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

/** Draws a themed panel (surface fill, panel radius, optional outline) into `g`. */
export function drawPanel(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number): Graphics {
  if (drawArtSurface(g, theme, x, y, w, h, theme.shape.panel, theme.colors.surface, "panel") || drawInkNeonSurface(g, theme, x, y, w, h, theme.shape.panel, theme.colors.surface, "panel")) return g;
  if (theme.art?.id === "pixel") {
    // Pixel direction: edges on the grid and a hard offset shadow.
    const px = snapTo(theme, x);
    const py = snapTo(theme, y);
    const pw = snapTo(theme, w);
    const ph = snapTo(theme, h);
    if (theme.shape.shadow > 0) g.rect(px + theme.shape.shadow, py + theme.shape.shadow, pw, ph).fill({ color: shadowInk(theme), alpha: 0.5 });
    g.rect(px, py, pw, ph).fill(theme.colors.surface);
    if (theme.shape.outline > 0) g.rect(px, py, pw, ph).stroke({ color: theme.colors.ink, width: theme.shape.outline, alignment: 1 });
    return g;
  }
  g.roundRect(x, y, w, h, theme.shape.panel).fill(theme.colors.surface);
  if (theme.shape.outline > 0) g.roundRect(x, y, w, h, theme.shape.panel).stroke({ color: theme.colors.ink, width: theme.shape.outline });
  return g;
}

/**
 * Shrinks `text` in steps (default 8 design units, the Pixel direction's font grid) until it is no wider than
 * `maxWidth` or reaches `minSize`. For wide display fonts (Press Start 2P is one em per glyph) on titles that must
 * stay on one line. Never goes below `minSize` (the theme's readable minimum, `theme.scale.caption`, by default 31).
 */
export function fitFontSize(text: Text, maxWidth: number, minSize = 31, step = 8): Text {
  while (text.width > maxWidth && Number(text.style.fontSize) - step >= minSize) text.style.fontSize = Number(text.style.fontSize) - step;
  return text;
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
  private hasIcon = false;
  private cx = 0;
  private cy = 0;
  /** The label size before any fitting: the theme's button size, or what `setFontSize` asked for. */
  private baseSize: number;

  constructor(
    private readonly theme: GameTheme,
    text: string,
    private kind: ButtonKind = "primary",
    private w = 320,
    private readonly h = theme.shape.buttonHeight,
  ) {
    if (h < theme.shape.buttonHeight) this.h = theme.shape.buttonHeight;
    const fill = kind === "primary" ? theme.colors.onPrimary : theme.colors.text;
    this.label = new Text({ text: themeCase(theme, text), style: displayStyle(theme, theme.scale.button, { fill }) });
    this.baseSize = theme.scale.button;
    this.label.anchor.set(0.5);
    this.root.addChild(this.bg, this.icon, this.label);
    // Lets display tests find this button and measure its tap target.
    this.root.label = BUTTON_LABEL;
  }

  setText(text: string): void {
    this.label.text = themeCase(this.theme, text);
    this.fit();
  }

  /**
   * Art-direction themes only: keeps a label inside the button. A wide display font (Press Start 2P is one em per glyph)
   * first steps down in size, never below `scale.caption` (31); if it still does not fit, the label switches to the
   * narrower body font at its full size, then steps down the same way. Themes with no art direction are untouched.
   */
  private fit(): void {
    if (!this.theme.art) return;
    const room = this.w - 32 - (this.hasIcon ? 44 : 0);
    const style = this.label.style;
    style.fontFamily = displayFamily(this.theme);
    style.fontWeight = String(this.theme.font.displayWeight) as NonNullable<TextStyleOptions["fontWeight"]>;
    style.letterSpacing = Math.round(this.theme.font.tracking * this.baseSize * 10) / 10;
    let size = this.baseSize;
    style.fontSize = size;
    while (this.label.width > room && size - 2 >= this.theme.scale.caption) style.fontSize = size -= 2;
    if (this.label.width <= room) return;
    style.fontFamily = bodyFamily(this.theme);
    style.fontWeight = String(this.theme.font.bodyWeight) as NonNullable<TextStyleOptions["fontWeight"]>;
    style.letterSpacing = 0;
    size = this.baseSize;
    style.fontSize = size;
    while (this.label.width > room && size - 2 >= this.theme.scale.caption) style.fontSize = size -= 2;
  }

  /** Switches between the primary and secondary look (for example a Rush toggle that is on or off). */
  setKind(kind: ButtonKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.label.style.fill = kind === "primary" ? this.theme.colors.onPrimary : this.theme.colors.text;
    this.setVideoIcon(this.hasIcon);
    this.draw();
  }

  /** Label size in design units (default `theme.scale.button`). Never below `theme.scale.caption`, the readable minimum. */
  setFontSize(size: number): void {
    this.baseSize = Math.max(size, this.theme.scale.caption);
    this.label.style.fontSize = this.baseSize;
    this.fit();
  }

  /** Changes the width and redraws. Place the button again afterwards if it was already placed. */
  setWidth(w: number): void {
    this.w = w;
    this.place(this.cx, this.cy);
  }

  /** Where the button is, in design units: its tap target. Read-only copy. */
  get bounds(): { x: number; y: number; w: number; h: number } {
    return { ...this.rect };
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
    this.hasIcon = on;
    // With an icon the label moves right of it, so a narrow button never has the two collide.
    this.label.position.x = this.cx + (on ? 22 : 0);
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
    this.cx = cx;
    this.cy = cy;
    this.rect = { x: cx - this.w / 2, y: cy - this.h / 2, w: this.w, h: this.h };
    this.fit();
    this.label.position.set(cx + (this.hasIcon ? 22 : 0), cy);
    this.draw();
    if (this.hasIcon) this.setVideoIcon(true);
  }

  contains(p: { x: number; y: number }): boolean {
    const r = this.rect;
    return this.enabled && this.root.visible && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  private draw(): void {
    const s = this.theme.shape;
    // Pixel direction: every edge on the grid. Other themes draw where the button was placed.
    const sn = (v: number): number => snapTo(this.theme, v);
    const x = sn(this.rect.x);
    const y = sn(this.rect.y);
    const w = sn(this.rect.w);
    const h = sn(this.rect.h);
    const fill = this.kind === "primary" ? this.theme.colors.primary : this.theme.colors.secondary;
    const g = this.bg.clear();
    if (drawArtSurface(g, this.theme, x, y, w, h, s.radius, fill, "button") || drawInkNeonSurface(g, this.theme, x, y, w, h, s.radius, fill, "button")) return;
    if (s.shadow > 0) g.roundRect(x + s.shadow, y + s.shadow, w, h, s.radius).fill({ color: shadowInk(this.theme), alpha: 0.45 });
    if (s.lip > 0) g.roundRect(x, y + s.lip, w, h, s.radius).fill(darken(fill, 0.3));
    g.roundRect(x, y, w, h, s.radius).fill(fill);
    // Soft toy direction: a glossy bar across the top of the button.
    if (this.theme.art?.lighting === "lit") g.roundRect(x + s.radius * 0.6, y + 8, w - s.radius * 1.2, h * 0.2, h * 0.1).fill({ color: lightColour(this.theme), alpha: 0.35 });
    if (s.outline > 0) g.roundRect(x, y, w, h, s.radius).stroke({ color: this.theme.colors.ink, width: s.outline });
  }
}
