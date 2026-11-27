import { Container, Graphics } from "pixi.js";
import { ease, type Easing, type Particles, type Tweens } from "./juice";
import { materialOf, type GameTheme } from "./theme-helpers";
import { MATERIAL_BURSTS, motionOf, type EasingName, type Material, type MotionTokens } from "./tokens";

/**
 * Motion language (#220): per-mood easing, durations and squash from the theme (`motionOf`), plus the things built on
 * them: screen transitions, a button press, a score pop and material-based particle bursts.
 */

/** The easing function for a token name. */
export function easeNamed(name: EasingName): Easing {
  return ease[name];
}

/** Scale of a shape squashed by `amount` (0 to 1, where 1 is the full mood squash): thinner when taller, wider when shorter. */
export function squashScale(theme: GameTheme, amount: number): { sx: number; sy: number } {
  const k = motionOf(theme).squash * Math.min(1, Math.max(0, amount));
  return { sx: 1 + k * 0.6, sy: 1 - k };
}

/** A button press: shrinks to the mood's press scale and springs back. Uses `target`'s centre as the pivot (set its pivot first). */
export function pressTween(tweens: Tweens, theme: GameTheme, target: Container): void {
  const m = motionOf(theme);
  tweens.add(
    m.fast,
    (v) => target.scale.set(1 - (1 - m.press) * Math.sin(v * Math.PI)),
    ease.linear,
    () => target.scale.set(1),
  );
}

/** A score pop: the target scales up to the mood's pop size and settles to 1 with the mood's entry easing. */
export function scorePop(tweens: Tweens, theme: GameTheme, target: Container): void {
  const m = motionOf(theme);
  const settle = easeNamed(m.enter);
  tweens.add(
    m.base,
    (v) => target.scale.set(1 + (m.pop - 1) * (1 - settle(v))),
    ease.linear,
    () => target.scale.set(1),
  );
}

/** A popup or title arriving: scale from 0.6 to 1 and fade in, using the mood's entry easing and base duration. */
export function enterTween(tweens: Tweens, theme: GameTheme, target: Container): void {
  const m = motionOf(theme);
  tweens.add(m.base, (v) => {
    target.scale.set(0.6 + 0.4 * v);
    target.alpha = Math.min(1, v * 1.5);
  }, easeNamed(m.enter), () => {
    target.scale.set(1);
    target.alpha = 1;
  });
}

/**
 * A material burst: wood chips, a water splash, stone bits, sparks and so on. The recipe is the material's
 * (`MATERIAL_BURSTS`), the colour is the theme's material colour (plus its darkened twin for variety).
 * `angle` is the direction in radians (default straight up), `scale` multiplies the count.
 */
export function materialBurst(particles: Particles, theme: GameTheme, material: Material, x: number, y: number, angle = -Math.PI / 2, scale = 1): void {
  const r = MATERIAL_BURSTS[material];
  const base = parseInt(materialOf(theme, material).slice(1), 16);
  particles.burst(x, y, {
    count: Math.max(1, Math.round(r.count * scale)),
    colors: [base],
    speed: r.speed,
    life: r.life,
    size: r.size,
    gravity: r.gravity,
    spread: r.spread,
    angle,
  });
}

export type TransitionKind = MotionTokens["transition"];

/**
 * A screen transition drawn over the scene: covers the field, calls `onCovered` once when the screen is fully hidden
 * (swap the scene there), then uncovers. Duration is twice the mood's `base` time. Add `root` last so it is on top.
 * The style (fade, slide, wipe, iris) comes from the mood unless given.
 */
export class ScreenTransition {
  readonly root = new Container();
  private readonly g = new Graphics();
  private t = 1;
  private total = 0;
  private fired = true;
  private onCovered: (() => void) | undefined;
  private kind: TransitionKind = "fade";

  constructor(private readonly theme: GameTheme, private readonly w = 1280, private readonly h = 720) {
    this.root.addChild(this.g);
    this.root.visible = false;
  }

  get active(): boolean {
    return this.t < 1;
  }

  start(onCovered: () => void, kind: TransitionKind = motionOf(this.theme).transition): void {
    this.kind = kind;
    this.onCovered = onCovered;
    this.total = motionOf(this.theme).base * 2;
    this.t = 0;
    this.fired = false;
    this.root.visible = true;
    this.draw(0);
  }

  update(dt: number): void {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / this.total);
    // Cover for the first half, uncover for the second. `c` is how covered the screen is (0 to 1 to 0).
    const c = this.t < 0.5 ? this.t * 2 : (1 - this.t) * 2;
    if (this.t >= 0.5 && !this.fired) {
      this.fired = true;
      this.onCovered?.();
    }
    this.draw(ease.inOutQuad(c));
    if (this.t >= 1) {
      this.root.visible = false;
      this.g.clear();
    }
  }

  private draw(c: number): void {
    const { w, h } = this;
    const colour = this.theme.colors.overlay;
    const g = this.g.clear();
    if (c <= 0) return;
    // On the way in the cover moves from the left; on the way out it leaves to the right.
    const leaving = this.t >= 0.5;
    if (this.kind === "fade") g.rect(0, 0, w, h).fill({ color: colour, alpha: c });
    else if (this.kind === "slide") g.rect(leaving ? w - w * c : 0, 0, w * c, h).fill(colour);
    else if (this.kind === "wipe") g.rect(0, leaving ? h - h * c : 0, w, h * c).fill(colour);
    else {
      // Iris: a dark frame with a circular hole that closes (cover) and opens (uncover).
      const r = Math.hypot(w, h) / 2 * (1 - c);
      g.rect(0, 0, w, h).fill(colour);
      if (r > 1) g.circle(w / 2, h / 2, r).cut();
    }
  }
}
