import { displayStyle, mix, type GameTheme } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { PALETTE } from "./palette-theme";
import { glow } from "./tile-fx";

/**
 * Floating score and Kindling pops, and expanding glow rings where tiles burst (ticket #315). Both are capped (RINGS, POPS) so
 * a long chain costs the same as a short one. With reduced motion rings are never made and a pop appears in place and fades,
 * with no rise or bounce.
 */
export const RINGS = 14;
export const POPS = 8;
const RING_S = 0.38;
const POP_S = 0.95;

interface Ring {
  x: number;
  y: number;
  size: number;
  color: string;
  age: number;
}

interface PopSlot {
  text: Text;
  x: number;
  y: number;
  age: number;
  /** Seconds left; 0 when the slot is free. */
  live: boolean;
  big: number;
}

/** Scale of a pop `age` seconds in: a quick overshoot to full size. Pure, for the test. */
export function popScale(age: number, reduced: boolean): number {
  if (reduced) return 1;
  const k = Math.min(1, age / 0.16);
  return 0.5 + 0.5 * k + 0.22 * Math.sin(k * Math.PI);
}

export class JuiceFx {
  readonly root = new Container();
  private readonly g = new Graphics();
  private rings: Ring[] = [];
  private readonly pops: PopSlot[] = [];

  constructor(theme: GameTheme, private readonly reduced: () => boolean) {
    this.root.addChild(this.g);
    for (let i = 0; i < POPS; i++) {
      const text = new Text({ text: "", style: displayStyle(theme, theme.scale.button, { fill: PALETTE.glow, align: "center", stroke: { color: PALETTE.plate, width: 8, join: "round" } }) });
      text.anchor.set(0.5);
      text.visible = false;
      this.root.addChild(text);
      this.pops.push({ text, x: 0, y: 0, age: 0, live: false, big: 1 });
    }
  }

  /** A ring of light at (x, y), `size` px wide at its fullest. */
  ring(x: number, y: number, color: string, size: number): void {
    if (this.reduced()) return;
    if (this.rings.length >= RINGS) this.rings.shift();
    this.rings.push({ x, y, size, color, age: 0 });
  }

  /** A word or number that floats up from (x, y). `big` scales it (1 normal); `color` defaults to warm gold. */
  pop(x: number, y: number, text: string, big = 1, color: string = PALETTE.glow): void {
    // Take a free slot, or the oldest.
    const slot = this.pops.find((p) => !p.live) ?? this.pops.reduce((a, b) => (b.age > a.age ? b : a));
    slot.x = x;
    slot.y = y;
    slot.age = 0;
    slot.live = true;
    slot.big = big;
    slot.text.text = text;
    slot.text.style.fill = color;
    slot.text.visible = true;
  }

  update(dt: number): void {
    const g = this.g.clear();
    const reduced = this.reduced();
    for (const r of this.rings) {
      r.age += dt;
      const k = Math.min(1, r.age / RING_S);
      const rad = r.size * (0.25 + 0.75 * (1 - (1 - k) ** 2));
      const hot = mix(r.color, PALETTE.white, 0.45);
      glow(g, r.x, r.y, rad * 1.05, r.color, 0.6 * (1 - k), 4);
      g.circle(r.x, r.y, rad * 0.55).fill({ color: hot, alpha: 0.55 * (1 - k) ** 2 });
      g.circle(r.x, r.y, rad).stroke({ color: hot, width: 8 * (1 - k) + 1.5, alpha: 0.95 * (1 - k) });
    }
    this.rings = this.rings.filter((r) => r.age < RING_S);
    for (const p of this.pops) {
      if (!p.live) continue;
      p.age += dt;
      if (p.age >= POP_S) {
        p.live = false;
        p.text.visible = false;
        continue;
      }
      const k = p.age / POP_S;
      p.text.position.set(p.x, p.y + (reduced ? 0 : -64 * (1 - (1 - k) ** 2)));
      p.text.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      p.text.scale.set(popScale(p.age, reduced) * p.big);
    }
  }

  /** Drop everything (a new level, going home). */
  clear(): void {
    this.rings = [];
    for (const p of this.pops) {
      p.live = false;
      p.text.visible = false;
    }
    this.g.clear();
  }
}
