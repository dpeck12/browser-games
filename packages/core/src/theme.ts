import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { BUTTON_LABEL } from "./test-hook-types";
import { darken, displayFamily, bodyFamily, themeCase, type GameTheme } from "./theme-helpers";

// Pixi-free parts of the theme (the GameTheme type, colour helpers, font loading) live in ./theme-helpers so that
// games that do not use Pixi (Wobble Wheels) can import them without pulling it in (#138). Re-exported here.
export { bodyFamily, darken, displayFamily, lightColour, loadThemeFonts, materialOf, mix, objectRadius, outlineColour, themeCase, withAlpha, type GameTheme } from "./theme-helpers";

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
  private hasIcon = false;
  private cx = 0;
  private cy = 0;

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
    this.label.anchor.set(0.5);
    this.root.addChild(this.bg, this.icon, this.label);
    // Lets display tests find this button and measure its tap target.
    this.root.label = BUTTON_LABEL;
  }

  setText(text: string): void {
    this.label.text = themeCase(this.theme, text);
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
    this.label.style.fontSize = Math.max(size, this.theme.scale.caption);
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
    this.label.position.set(cx + (this.hasIcon ? 22 : 0), cy);
    this.draw();
    if (this.hasIcon) this.setVideoIcon(true);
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
