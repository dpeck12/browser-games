/**
 * A pausable countdown for timed choices and quiz answers. Pure logic: the caller feeds it frame time.
 *
 * - It never counts down while paused, so a hidden tab or an ad cannot expire a question.
 * - It expires exactly once, however many ticks follow.
 * - It can be turned off (an untimed setting). A disabled countdown never expires and reports a full bar.
 */
export interface CountdownOptions {
  /** Whole-countdown length in seconds. */
  seconds: number;
  /** Switch to the "warn" stage at or below this many seconds left. Default 5. */
  warnAt?: number;
  /** False for an untimed game or setting. Default true. */
  enabled?: boolean;
  /** Called once when the time runs out. */
  onExpire?: () => void;
}

export type CountdownStage = "off" | "normal" | "warn" | "expired";

export class Countdown {
  private left: number;
  private paused = false;
  private fired = false;
  private readonly total: number;
  private readonly warnAt: number;
  private readonly enabled: boolean;
  private readonly onExpire?: () => void;

  constructor(opts: CountdownOptions) {
    this.total = Math.max(0.001, opts.seconds);
    this.left = this.total;
    this.warnAt = opts.warnAt ?? 5;
    this.enabled = opts.enabled ?? true;
    this.onExpire = opts.onExpire;
  }

  tick(dt: number): void {
    if (!this.enabled || this.paused || this.fired || !Number.isFinite(dt) || dt <= 0) return;
    this.left = Math.max(0, this.left - dt);
    if (this.left === 0) {
      this.fired = true;
      this.onExpire?.();
    }
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  /** Stop without expiring (the player answered). */
  stop(): void {
    this.fired = true;
  }

  get remaining(): number {
    return this.enabled ? this.left : this.total;
  }

  /** 1 when full, 0 when empty; always 1 when disabled. */
  get fraction(): number {
    return this.enabled ? this.left / this.total : 1;
  }

  get stage(): CountdownStage {
    if (!this.enabled) return "off";
    if (this.left === 0) return "expired";
    return this.left <= this.warnAt ? "warn" : "normal";
  }
}
