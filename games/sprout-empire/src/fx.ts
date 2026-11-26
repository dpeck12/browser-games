/**
 * Sprout Empire effects bookkeeping: pure, no PixiJS, so the caps can be tested.
 * play.ts draws what these hold.
 */

/** Most coin pop-ups alive at once. The oldest is dropped when a new one needs room. */
export const MAX_POPUPS = 12;
/** Most particles alive at once (passed to core Particles as its hard cap). */
export const MAX_PARTICLES = 240;
export const POPUP_LIFE = 0.9;
/** Seconds a plot pulses after a harvest. */
export const PULSE_LIFE = 0.28;
/** Peak extra scale of the pulse. */
export const PULSE_SCALE = 0.14;

export interface Popup {
  x: number;
  y: number;
  text: string;
  age: number;
}

/** Floating "+N" labels with a hard cap. */
export class Popups {
  readonly items: Popup[] = [];

  spawn(x: number, y: number, text: string): void {
    if (this.items.length >= MAX_POPUPS) this.items.shift();
    this.items.push({ x, y, text, age: 0 });
  }

  update(dt: number): void {
    for (const p of this.items) p.age += dt;
    for (let i = this.items.length - 1; i >= 0; i--) if (this.items[i]!.age >= POPUP_LIFE) this.items.splice(i, 1);
  }
}

/** Per-plot harvest pulse timers. */
export class Pulses {
  private readonly t = new Map<number, number>();

  start(plot: number): void {
    this.t.set(plot, PULSE_LIFE);
  }

  update(dt: number): void {
    for (const [k, v] of this.t) {
      if (v - dt <= 0) this.t.delete(k);
      else this.t.set(k, v - dt);
    }
  }

  /** Scale multiplier for a plot: 1 at rest, up to 1 + PULSE_SCALE right after a harvest. */
  scale(plot: number): number {
    const left = this.t.get(plot);
    if (left === undefined) return 1;
    const k = left / PULSE_LIFE;
    return 1 + PULSE_SCALE * k * k;
  }

  get active(): number {
    return this.t.size;
  }
}

/** Plots that were ready before a step and have been harvested (reset) by it, e.g. by barns. */
export function harvestedPlots(before: readonly number[], after: readonly number[]): number[] {
  const out: number[] = [];
  const n = Math.min(before.length, after.length);
  for (let i = 0; i < n; i++) if (before[i]! >= 1 && after[i]! < 1) out.push(i);
  return out;
}

/** Particles for one harvest burst: fewer each when many land in the same frame, never below 2. */
export function harvestBurstCount(harvestsThisFrame: number): number {
  return Math.max(2, Math.floor(10 / Math.max(1, harvestsThisFrame)));
}

/** "+N" label: whole numbers plain, otherwise one decimal. */
export function popupLabel(value: number): string {
  const r = Math.round(value * 10) / 10;
  return `+${Number.isInteger(r) ? r : r.toFixed(1)}`;
}
