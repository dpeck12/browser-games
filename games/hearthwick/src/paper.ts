import { darken, materialOf, mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";

/**
 * Paper cut-out drawing kit for one building (design doc 4.1). Shapes are given in "units" of a 140 wide, 100 high box
 * with the origin at the middle of the ground line and y pointing up; `k` turns units into design pixels.
 *
 * A building has four layers, one per level cleared: 1 walls, 2 roof, 3 door and trimmings, 4 lit windows. `stage` may be
 * fractional (2.4 = the third layer 40% coloured in), which is how the repair animation fills a layer in.
 */
export interface PaperOpts {
  cx: number;
  ground: number;
  /** Pixels per unit. */
  k: number;
  /** Layers built, 0 to 4, fractional while animating. */
  stage: number;
  /** Seconds for the glow; 0 when motion is reduced. */
  time: number;
  /** Index of the building, so neighbours do not glow in step. */
  seed: number;
}

/** Offset of the soft shadow sheet under every paper piece, in pixels. */
const SHADOW = 2;

export class Paper {
  readonly grey: string;
  private readonly snowColour: string;
  private readonly darkWindow: string;

  constructor(
    private readonly g: Graphics,
    readonly theme: GameTheme,
    readonly o: PaperOpts,
  ) {
    const T = theme.colors;
    this.grey = mix(T.textMuted, T.bg, 0.5);
    this.snowColour = mix(T.bg, T.onPrimary, 0.85);
    this.darkWindow = darken(mix(T.surface, T.textMuted, 0.4), 0.3);
  }

  px = (u: number): number => this.o.cx + u * this.o.k;
  py = (u: number): number => this.o.ground - u * this.o.k;

  /** How far layer `n` (1 to 4) is built, 0 to 1. */
  built(n: number): number {
    return Math.min(1, Math.max(0, this.o.stage - (n - 1)));
  }

  /** Colour of a part of layer `n`: grey until built, the material's colour after. `shade` above 0 darkens, below 0 lightens. */
  paint(material: string, n: number, shade = 0): string {
    const base = materialOf(this.theme, material);
    const white = this.theme.colors.onPrimary;
    const shaded = shade >= 0 ? darken(base, shade) : mix(base, white, -shade);
    const grey = shade >= 0 ? darken(this.grey, shade * 0.5) : mix(this.grey, white, -shade * 0.5);
    return mix(grey, shaded, this.built(n));
  }

  /** A paper rectangle (x, y is its bottom left). */
  rect(x: number, y: number, w: number, h: number, colour: string, radius = 2): void {
    const { g } = this;
    const [X, Y, W, H] = [this.px(x), this.py(y + h), w * this.o.k, h * this.o.k];
    g.roundRect(X + SHADOW + 1, Y + SHADOW + 2, W, H, radius).fill({ color: this.theme.colors.ink, alpha: 0.1 });
    g.roundRect(X + SHADOW, Y + SHADOW, W, H, radius).fill({ color: this.theme.colors.ink, alpha: 0.14 });
    g.roundRect(X, Y, W, H, radius).fill(colour);
  }

  /** A paper polygon from [x, y] unit points. */
  poly(points: ReadonlyArray<readonly [number, number]>, colour: string): void {
    const flat = (dx: number, dy: number): number[] => points.flatMap(([x, y]) => [this.px(x) + dx, this.py(y) + dy]);
    this.g.poly(flat(SHADOW + 1, SHADOW + 2)).fill({ color: this.theme.colors.ink, alpha: 0.1 });
    this.g.poly(flat(SHADOW, SHADOW)).fill({ color: this.theme.colors.ink, alpha: 0.14 });
    this.g.poly(flat(0, 0)).fill(colour);
  }

  circle(x: number, y: number, r: number, colour: string): void {
    this.g.circle(this.px(x) + SHADOW, this.py(y) + SHADOW, r * this.o.k).fill({ color: this.theme.colors.ink, alpha: 0.14 });
    this.g.circle(this.px(x), this.py(y), r * this.o.k).fill(colour);
  }

  ellipse(x: number, y: number, rx: number, ry: number, colour: string, alpha = 1): void {
    this.g.ellipse(this.px(x), this.py(y), rx * this.o.k, ry * this.o.k).fill({ color: colour, alpha });
  }

  /** A line in unit space, `width` in units. */
  line(x1: number, y1: number, x2: number, y2: number, width: number, colour: string, alpha = 1): void {
    this.g.moveTo(this.px(x1), this.py(y1)).lineTo(this.px(x2), this.py(y2)).stroke({ color: colour, width: Math.max(1, width * this.o.k), cap: "round", alpha });
  }

  /** Snow thins as the building is mended: thick at stage 0, a dusting at stage 4. */
  private snowAlpha(): number {
    return 1 - 0.19 * Math.min(4, this.o.stage);
  }

  /** Snow cap on a gable roof: from the apex down both slopes. */
  snowGable(l: readonly [number, number], a: readonly [number, number], r: readonly [number, number]): void {
    const at = (p: readonly [number, number], t: number): [number, number] => [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t];
    const dip = (p: [number, number]): [number, number] => [p[0], p[1] - 6];
    this.g.poly([a, at(r, 0.6), dip(at(r, 0.36)), dip(at(l, 0.36)), at(l, 0.6)].flatMap(([x, y]) => [this.px(x), this.py(y)])).fill({ color: this.snowColour, alpha: this.snowAlpha() });
  }

  /** Snow on a flat top edge. */
  snowFlat(x: number, y: number, w: number): void {
    this.g.roundRect(this.px(x), this.py(y + 5), w * this.o.k, 6 * this.o.k, 3).fill({ color: this.snowColour, alpha: this.snowAlpha() });
  }

  /** A window that is dark until the fourth layer, then warm and glowing. `arch` rounds the top. */
  window(x: number, y: number, w: number, h: number, arch = false): void {
    const lit = this.built(4);
    const T = this.theme.colors;
    const gold = materialOf(this.theme, "gold");
    const colour = mix(this.darkWindow, mix(gold, T.onPrimary, 0.55), lit);
    if (lit > 0) {
      const glow = 0.8 + 0.2 * Math.sin(this.o.time * 2 + this.o.seed);
      this.g.circle(this.px(x + w / 2), this.py(y + h / 2), Math.max(w, h) * 0.95 * this.o.k).fill({ color: gold, alpha: 0.4 * glow * lit });
    }
    this.rect(x, y, w, h, colour, arch ? w * this.o.k * 0.5 : 2);
  }

  /** A warm light that appears with the fourth layer (lantern, forge, clock). */
  lamp(x: number, y: number, r: number): void {
    const lit = this.built(4);
    const gold = materialOf(this.theme, "gold");
    if (lit > 0) this.g.circle(this.px(x), this.py(y), r * 2.4 * this.o.k).fill({ color: gold, alpha: 0.26 * lit * (0.85 + 0.15 * Math.sin(this.o.time * 2.3 + this.o.seed)) });
    this.circle(x, y, r, mix(this.paint("wood", 3, 0.2), mix(gold, this.theme.colors.bg, 0.2), lit));
  }

  /** Smoke puffs over a chimney, only once the building is lit. */
  smoke(x: number, y: number): void {
    const lit = this.built(4);
    if (lit <= 0) return;
    const c = mix(this.theme.colors.bg, this.theme.colors.onPrimary, 0.7);
    for (let i = 0; i < 3; i++) this.g.circle(this.px(x + i * 4), this.py(y + 6 + i * 11 + Math.sin(this.o.time * 0.8 + i) * 2), (4 + i * 1.6) * this.o.k).fill({ color: c, alpha: 0.7 * lit * (1 - i * 0.22) });
  }
}
