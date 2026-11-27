import { Container, Graphics, Text } from "pixi.js";
import { drawLitRect } from "./depth";
import { Tweens } from "./juice";
import { scorePop } from "./motion";
import { bodyStyle, displayStyle, outlineColour, type GameTheme } from "./theme";
import { mix } from "./theme-helpers";

/**
 * Themed HUD and icon kit (#222): `drawIcon` and the components `ScorePill`, `Lives`, `ProgressBar` and `Toast`. Colours,
 * fonts, radius and outline come from the theme, so the same call looks different in each game. Sizes follow the
 * layout tokens: the HUD band is 88 design units tall (`SAFE.hudTop`) and text never goes below `theme.scale.caption`.
 */

export type IconName = "pause" | "play" | "retry" | "home" | "heart" | "star" | "coin" | "trophy" | "timer" | "check" | "close" | "lock" | "video";

export const ICON_NAMES: readonly IconName[] = ["pause", "play", "retry", "home", "heart", "star", "coin", "trophy", "timer", "check", "close", "lock", "video"];

/**
 * Draws a small icon centred on (cx, cy) in a box of `size` design units, in one flat colour. Every icon is a few
 * polygons and circles (no strokes thinner than size/10), so it stays readable at 48 design px.
 */
export function drawIcon(g: Graphics, name: IconName, cx: number, cy: number, size: number, colour: string): Graphics {
  const s = size / 2;
  const x = (u: number) => cx + u * s;
  const y = (u: number) => cy + u * s;
  const line = size / 8;
  switch (name) {
    case "pause":
      g.roundRect(x(-0.6), y(-0.7), s * 0.5, s * 1.4, s * 0.1).fill(colour).roundRect(x(0.1), y(-0.7), s * 0.5, s * 1.4, s * 0.1).fill(colour);
      break;
    case "play":
      g.poly([x(-0.5), y(-0.7), x(0.7), y(0), x(-0.5), y(0.7)]).fill(colour);
      break;
    case "retry": {
      // An open ring with an arrow head: points on a circle, then a triangle.
      const r = s * 0.62;
      for (let i = 0; i <= 14; i++) {
        const a = -Math.PI * 0.1 + (Math.PI * 1.6 * i) / 14;
        if (i === 0) g.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        else g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
      }
      g.stroke({ color: colour, width: line * 1.4, cap: "round", join: "round" });
      g.poly([x(0.9), y(-0.55), x(0.15), y(-0.5), x(0.62), y(0.15)]).fill(colour);
      break;
    }
    case "home":
      g.poly([x(-0.95), y(-0.05), x(0), y(-0.9), x(0.95), y(-0.05)]).fill(colour).rect(x(-0.65), y(-0.05), s * 1.3, s * 0.95).fill(colour);
      break;
    case "heart":
      g.circle(x(-0.38), y(-0.28), s * 0.45).fill(colour).circle(x(0.38), y(-0.28), s * 0.45).fill(colour).poly([x(-0.8), y(-0.05), x(0.8), y(-0.05), x(0), y(0.85)]).fill(colour);
      break;
    case "star": {
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 5;
        const r = i % 2 === 0 ? 0.95 : 0.4;
        pts.push(x(r * Math.cos(a)), y(r * Math.sin(a)));
      }
      g.poly(pts).fill(colour);
      break;
    }
    case "coin":
      g.circle(cx, cy, s * 0.9).fill(colour).circle(cx, cy, s * 0.55).stroke({ color: mix(colour, "#000000", 0.35), width: line });
      break;
    case "trophy":
      g.roundRect(x(-0.55), y(-0.85), s * 1.1, s * 1.1, s * 0.3).fill(colour).rect(x(-0.12), y(0.2), s * 0.24, s * 0.4).fill(colour).roundRect(x(-0.5), y(0.6), s * 1.0, s * 0.25, s * 0.08).fill(colour);
      break;
    case "timer":
      g.circle(cx, cy + s * 0.1, s * 0.78).stroke({ color: colour, width: line * 1.2 }).rect(x(-0.18), y(-0.95), s * 0.36, s * 0.2).fill(colour).moveTo(cx, cy + s * 0.1).lineTo(cx, y(-0.4)).stroke({ color: colour, width: line, cap: "round" });
      break;
    case "check":
      g.moveTo(x(-0.75), y(0.05)).lineTo(x(-0.2), y(0.6)).lineTo(x(0.8), y(-0.6)).stroke({ color: colour, width: line * 1.6, cap: "round", join: "round" });
      break;
    case "close":
      g.moveTo(x(-0.65), y(-0.65)).lineTo(x(0.65), y(0.65)).moveTo(x(0.65), y(-0.65)).lineTo(x(-0.65), y(0.65)).stroke({ color: colour, width: line * 1.6, cap: "round" });
      break;
    case "lock":
      g.roundRect(x(-0.7), y(-0.1), s * 1.4, s * 1.0, s * 0.15).fill(colour).circle(cx, y(-0.3), s * 0.45).stroke({ color: colour, width: line * 1.3 });
      break;
    case "video":
      g.roundRect(x(-0.9), y(-0.55), s * 1.2, s * 1.1, s * 0.2).fill(colour).poly([x(0.4), y(-0.2), x(0.95), y(-0.55), x(0.95), y(0.55), x(0.4), y(0.2)]).fill(colour);
      break;
  }
  return g;
}

/** Height of every HUD component, matching the HUD band in the layout tokens. */
export const HUD_HEIGHT = 64;

/**
 * Score pill: an icon, a label and a number in a themed rounded pill. `setValue` redraws the number and pops it (the
 * mood's pop, from `scorePop`) when it goes up. Place with `place(x, y)` (top left).
 */
export class ScorePill {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly iconG = new Graphics();
  private readonly value: Text;
  private readonly tweens = new Tweens();
  private shown = "";
  private numeric = 0;

  constructor(private readonly theme: GameTheme, private readonly icon: IconName | null = "star", private readonly width = 240, label?: string) {
    this.value = new Text({ text: "0", style: displayStyle(theme, theme.scale.body, { fill: theme.colors.text }) });
    this.value.anchor.set(0, 0.5);
    this.root.addChild(this.bg, this.iconG, this.value);
    if (label) {
      const l = new Text({ text: label, style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
      l.anchor.set(1, 0.5);
      l.position.set(width - 20, HUD_HEIGHT / 2);
      this.root.addChild(l);
    }
    this.draw();
    this.layout();
  }

  private draw(): void {
    const t = this.theme;
    this.bg.clear();
    // A pill, so the HUD reads as small and light next to the big panels.
    drawLitRect(this.bg, { ...t, shape: { ...t.shape, object: 0.5 } }, 0, 0, this.width, HUD_HEIGHT, t.colors.surface);
    this.iconG.clear();
    if (this.icon) drawIcon(this.iconG, this.icon, 32, HUD_HEIGHT / 2, 34, t.colors.accent);
  }

  private layout(): void {
    this.value.position.set(this.icon ? 64 : 24, HUD_HEIGHT / 2);
  }

  place(x: number, y: number): void {
    this.root.position.set(x, y);
  }

  /** Sets the number. A bigger number than before pops. */
  setValue(n: number | string): void {
    const text = String(n);
    if (text === this.shown) return;
    this.shown = text;
    this.value.text = text;
    const num = typeof n === "number" ? n : Number.parseFloat(text);
    if (Number.isFinite(num) && num > this.numeric) {
      scorePop(this.tweens, this.theme, this.value);
    }
    if (Number.isFinite(num)) this.numeric = num;
  }

  update(dt: number): void {
    this.tweens.update(dt);
  }

  get text(): string {
    return this.value.text;
  }
}

/** Lives: a row of hearts (or any icon). Filled hearts are `danger`, spent ones are a faint outline. */
export class Lives {
  readonly root = new Container();
  private readonly g = new Graphics();
  private count: number;

  constructor(private readonly theme: GameTheme, private readonly max = 3, private readonly icon: IconName = "heart", private readonly size = 44) {
    this.count = max;
    this.root.addChild(this.g);
    this.draw();
  }

  set(n: number): void {
    const v = Math.max(0, Math.min(this.max, Math.round(n)));
    if (v === this.count) return;
    this.count = v;
    this.draw();
  }

  get value(): number {
    return this.count;
  }

  /** Width of the row, to place it. */
  get width(): number {
    return this.max * (this.size + 12);
  }

  private draw(): void {
    const g = this.g.clear();
    for (let i = 0; i < this.max; i++) {
      const cx = this.size / 2 + i * (this.size + 12);
      const on = i < this.count;
      drawIcon(g, this.icon, cx, this.size / 2, this.size, on ? this.theme.colors.danger : mix(this.theme.colors.bg, this.theme.colors.text, 0.18));
    }
  }
}

/** A themed progress bar: surface track, primary fill with the theme's radius, and a lighter top edge. `set(0..1)` fills it. */
export class ProgressBar {
  readonly root = new Container();
  private readonly g = new Graphics();
  private fraction = 0;

  constructor(private readonly theme: GameTheme, private readonly w = 480, private readonly h = 28, private readonly fill: string = theme.colors.primary) {
    this.root.addChild(this.g);
    this.draw();
  }

  set(f: number): void {
    const v = Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : 0;
    if (v === this.fraction) return;
    this.fraction = v;
    this.draw();
  }

  get value(): number {
    return this.fraction;
  }

  private draw(): void {
    const t = this.theme;
    const r = this.h / 2;
    const g = this.g.clear();
    g.roundRect(0, 0, this.w, this.h, r).fill(mix(t.colors.bg, t.colors.text, 0.12));
    if (this.fraction > 0) {
      const fw = Math.max(this.h, this.w * this.fraction);
      g.roundRect(0, 0, fw, this.h, r).fill(this.fill);
      g.roundRect(r * 0.6, 3, Math.max(0, fw - r * 1.2), this.h * 0.3, this.h * 0.15).fill({ color: t.colors.text, alpha: 0.18 });
    }
    if (t.shape.outline > 0) g.roundRect(0, 0, this.w, this.h, r).stroke({ color: outlineColour(t, t.colors.surface), width: Math.max(2, t.shape.outline * 0.6) });
  }
}

/** A short message that slides in, waits and leaves: "New best!", "Level 4". One at a time; a new `show` replaces the old. */
export class Toast {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly label: Text;
  private time = 0;
  private life = 0;

  constructor(private readonly theme: GameTheme, private readonly w = 520) {
    this.label = new Text({ text: "", style: displayStyle(theme, theme.scale.button, { fill: theme.colors.text }) });
    this.label.anchor.set(0.5);
    this.label.position.set(w / 2, HUD_HEIGHT / 2);
    this.root.addChild(this.bg, this.label);
    this.root.visible = false;
    this.root.pivot.set(w / 2, 0);
  }

  /** Shows `text` for `seconds` (default 1.6). */
  show(text: string, seconds = 1.6): void {
    this.label.text = text;
    const t = this.theme;
    this.bg.clear();
    drawLitRect(this.bg, { ...t, shape: { ...t.shape, object: 0.5 } }, 0, 0, this.w, HUD_HEIGHT, t.colors.surface);
    this.time = 0;
    this.life = seconds;
    this.root.visible = true;
    this.apply();
  }

  get visible(): boolean {
    return this.root.visible;
  }

  update(dt: number): void {
    if (!this.root.visible) return;
    this.time += dt;
    if (this.time >= this.life) {
      this.root.visible = false;
      return;
    }
    this.apply();
  }

  private apply(): void {
    // Slides down 24 units and fades in over the first 0.2 s, fades out over the last 0.3 s.
    const inK = Math.min(1, this.time / 0.2);
    const outK = Math.min(1, (this.life - this.time) / 0.3);
    this.root.alpha = Math.min(inK, outK);
    this.root.y = this.baseY + (1 - inK) * -24;
  }

  private baseY = 0;
  /** Centres the toast on x with its top at y. */
  place(cx: number, y: number): void {
    this.baseY = y;
    this.root.x = cx;
    this.root.y = y;
    this.apply();
  }
}
