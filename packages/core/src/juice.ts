import { type Container, Graphics } from "pixi.js";
import { Rng } from "./rng";

/**
 * Game feel ("juice") helpers: small effects that make actions feel strong.
 * Checklist for every important action: sound, shake, particles, a short
 * freeze on big hits, and eased (never linear) movement.
 * Background: "Juice it or lose it" (Jonasson & Purho) and "The art of
 * screenshake" (Jan Willem Nijman).
 */

// --- easing -------------------------------------------------------------

export const ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  /** Overshoots then settles: good for buttons and popups appearing. */
  outBack: (t: number) => {
    const c = 1.70158;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
  },
  /** Springy settle: good for scores and titles landing. */
  outElastic: (t: number) =>
    t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
};

export type Easing = (t: number) => number;

/**
 * Runs a value from 0 to 1 over `duration` seconds through an easing curve.
 * Call `update(dt)` each frame; `onUpdate` gets the eased value.
 */
export class Tween {
  private elapsed = 0;
  done = false;

  constructor(
    private readonly duration: number,
    private readonly onUpdate: (v: number) => void,
    private readonly easing: Easing = ease.outCubic,
    private readonly onDone?: () => void,
  ) {
    onUpdate(easing(0));
  }

  update(dt: number): void {
    if (this.done) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    this.onUpdate(this.easing(this.duration > 0 ? this.elapsed / this.duration : 1));
    if (this.elapsed >= this.duration) {
      this.done = true;
      this.onDone?.();
    }
  }
}

/** Keeps a list of tweens and drops finished ones. */
export class Tweens {
  private list: Tween[] = [];

  add(duration: number, onUpdate: (v: number) => void, easing?: Easing, onDone?: () => void): Tween {
    const t = new Tween(duration, onUpdate, easing, onDone);
    this.list.push(t);
    return t;
  }

  /** Scale `target` from 0 up to its size with an overshoot. */
  popIn(target: Container, duration = 0.35): Tween {
    return this.add(duration, (v) => target.scale.set(v), ease.outBack);
  }

  update(dt: number): void {
    for (const t of this.list) t.update(dt);
    this.list = this.list.filter((t) => !t.done);
  }
}

// --- screen shake -------------------------------------------------------

/**
 * Trauma-based shake: add trauma (0–1) on impacts, it decays over time, and
 * the offset grows with trauma squared, so small bumps stay subtle and big hits
 * feel big. Apply `offsetX/offsetY/angle` to a camera container each frame.
 */
export class Shake {
  trauma = 0;
  offsetX = 0;
  offsetY = 0;
  angle = 0;
  private time = 0;

  constructor(
    /** Maximum offset in design pixels at full trauma. */
    private readonly maxOffset = 18,
    /** Maximum rotation in radians at full trauma. */
    private readonly maxAngle = 0.04,
    /** Trauma lost per second. */
    private readonly decay = 1.6,
    /** Player setting: 0 turns shake off (offer this for motion sensitivity). */
    public strength = 1,
  ) {}

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    const s = this.trauma * this.trauma * this.strength;
    // Smooth pseudo-noise: sums of sines at unrelated frequencies.
    const n = (seed: number) => Math.sin(this.time * 47 + seed) * 0.6 + Math.sin(this.time * 83 + seed * 2.3) * 0.4;
    this.offsetX = this.maxOffset * s * n(1);
    this.offsetY = this.maxOffset * s * n(7);
    this.angle = this.maxAngle * s * n(13);
  }

  /** Apply to a container that is otherwise at rest at (baseX, baseY). */
  apply(target: Container, baseX = 0, baseY = 0): void {
    target.position.set(baseX + this.offsetX, baseY + this.offsetY);
    target.rotation = this.angle;
  }
}

// --- hit stop -----------------------------------------------------------

/**
 * Freezes the game for a few frames on a big impact, which makes it feel
 * heavy. Multiply your simulation `dt` by `scale(dt)`.
 */
export class HitStop {
  private remaining = 0;

  /** Freeze for `seconds` (0.05–0.12 is typical). Doesn't stack beyond the longest. */
  trigger(seconds: number): void {
    this.remaining = Math.max(this.remaining, seconds);
  }

  get active(): boolean {
    return this.remaining > 0;
  }

  /** Returns 0 while frozen, 1 otherwise. Call once per frame. */
  scale(dt: number): number {
    if (this.remaining <= 0) return 1;
    this.remaining -= dt;
    return 0;
  }
}

// --- particles ----------------------------------------------------------

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

export interface BurstOptions {
  count?: number;
  /** Colours picked at random per particle. */
  colors?: number[];
  /** Speed range in design px/s. */
  speed?: [number, number];
  /** Spread in radians around `angle`. Default full circle. */
  spread?: number;
  angle?: number;
  life?: [number, number];
  size?: [number, number];
  /** Downward acceleration in px/s². */
  gravity?: number;
}

/**
 * Cheap particle bursts drawn with one Graphics object. Add `root` to your
 * scene and call `update(dt)` every frame.
 */
export class Particles {
  readonly root = new Graphics();
  private list: Particle[] = [];
  private gravity = 0;
  private readonly rng = new Rng(Date.now() >>> 0);

  constructor(private readonly max = 400) {}

  burst(x: number, y: number, o: BurstOptions = {}): void {
    const count = o.count ?? 16;
    const colors = o.colors ?? [0xffffff];
    const [smin, smax] = o.speed ?? [80, 320];
    const [lmin, lmax] = o.life ?? [0.3, 0.7];
    const [zmin, zmax] = o.size ?? [3, 7];
    const spread = o.spread ?? Math.PI * 2;
    const angle = o.angle ?? 0;
    this.gravity = o.gravity ?? 600;
    for (let i = 0; i < count && this.list.length < this.max; i++) {
      const a = angle + (this.rng.next() - 0.5) * spread;
      const sp = smin + this.rng.next() * (smax - smin);
      const life = lmin + this.rng.next() * (lmax - lmin);
      this.list.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: zmin + this.rng.next() * (zmax - zmin),
        color: colors[Math.floor(this.rng.next() * colors.length)]!,
      });
    }
  }

  get count(): number {
    return this.list.length;
  }

  update(dt: number): void {
    const g = this.root.clear();
    for (const p of this.list) {
      p.life -= dt;
      p.vy += this.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = Math.max(0, p.life / p.maxLife);
      if (k > 0) g.circle(p.x, p.y, p.size * k).fill({ color: p.color, alpha: k });
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
}
