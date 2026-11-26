/** Pure helpers for the fang's visual effects (no Pixi), so they can be unit tested. */

/** Moves `cur` toward `target` exponentially; snaps when within half a pixel. */
export function approach(cur: number, target: number, dt: number, rate = 22): number {
  const next = cur + (target - cur) * (1 - Math.exp(-rate * dt));
  return Math.abs(target - next) < 0.5 ? target : next;
}

/** Stretch along the vertical by speed (px/s), plus a squash that decays after landing (squash 0..1). */
export function fangScale(vy: number, squash: number): { sx: number; sy: number } {
  const stretch = Math.min(0.35, Math.abs(vy) / 2400);
  const sy = Math.max(0.6, 1 + stretch - 0.3 * Math.max(0, Math.min(1, squash)));
  return { sx: 1 / sy, sy };
}

export interface FloatText {
  text: string;
  x: number;
  y: number;
  age: number;
}

/** Short-lived "+5" labels that rise and fade. Capped so it stays cheap. */
export class FloatTexts {
  list: FloatText[] = [];
  constructor(
    private readonly max = 6,
    readonly life = 0.8,
    private readonly rise = 70,
  ) {}

  add(text: string, x: number, y: number): void {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ text, x, y, age: 0 });
  }

  update(dt: number): void {
    for (const f of this.list) f.age += dt;
    this.list = this.list.filter((f) => f.age < this.life);
  }

  /** Current y and alpha of a label. */
  pose(f: FloatText): { y: number; alpha: number } {
    const k = Math.min(1, f.age / this.life);
    return { y: f.y - this.rise * (1 - (1 - k) * (1 - k)), alpha: 1 - k * k };
  }
}
