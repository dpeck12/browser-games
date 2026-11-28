/**
 * Text reveal for the text-first shell: type text in at a steady rate, let the player skip to the end, and stop
 * while the game is paused. Pure logic: the caller feeds it frame time and draws `visible()`.
 *
 * It counts code points, not UTF-16 units, so an emoji or an accented letter is never cut in half.
 */
export interface RevealOptions {
  /** Characters per second. Default 40. */
  cps?: number;
  /** Show everything at once (the player's "instant text" setting). */
  instant?: boolean;
}

export class TextReveal {
  private readonly chars: string[];
  private shown = 0;
  private carry = 0;
  private paused = false;
  private readonly cps: number;
  private readonly instant: boolean;

  constructor(
    readonly text: string,
    opts: RevealOptions = {},
  ) {
    this.chars = Array.from(text);
    this.cps = Math.max(1, opts.cps ?? 40);
    this.instant = opts.instant ?? false;
    if (this.instant) this.shown = this.chars.length;
  }

  /** Advance by `dt` seconds. A negative or non-finite step does nothing. */
  advance(dt: number): void {
    if (this.paused || this.done || !Number.isFinite(dt) || dt <= 0) return;
    this.carry += dt * this.cps;
    const whole = Math.floor(this.carry);
    if (whole > 0) {
      this.shown = Math.min(this.chars.length, this.shown + whole);
      this.carry -= whole;
    }
  }

  /** Show the rest now. Returns true when this call did something (the text was not already complete). */
  skip(): boolean {
    if (this.done) return false;
    this.shown = this.chars.length;
    this.carry = 0;
    return true;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  get done(): boolean {
    return this.shown >= this.chars.length;
  }

  /** The text shown so far. */
  visible(): string {
    return this.chars.slice(0, this.shown).join("");
  }

  /** Seconds left until the text is complete at the current rate. */
  remainingSeconds(): number {
    return Math.max(0, (this.chars.length - this.shown - this.carry) / this.cps);
  }
}
