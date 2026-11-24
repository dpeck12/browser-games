/**
 * Fixed-timestep accumulator.
 *
 * Physics and AI run at a fixed rate (default 60 Hz) regardless of frame rate,
 * so a game plays the same on a 30 fps phone and a 144 Hz monitor, and AI
 * trained offline sees the same timing as in the browser. Rendering can
 * interpolate with `alpha`.
 */
export class FixedStep {
  private accumulator = 0;

  constructor(
    readonly dt = 1 / 60,
    /** Cap on steps per frame, so a long pause doesn't trigger a spiral of catch-up. */
    readonly maxSteps = 5,
  ) {}

  /**
   * Advance by `elapsedSeconds` of real time, calling `step(dt)` zero or more times.
   * Returns the interpolation factor in [0, 1) for rendering between steps.
   */
  advance(elapsedSeconds: number, step: (dt: number) => void): number {
    this.accumulator += Math.max(0, elapsedSeconds);
    let steps = 0;
    while (this.accumulator >= this.dt && steps < this.maxSteps) {
      step(this.dt);
      this.accumulator -= this.dt;
      steps++;
    }
    if (steps === this.maxSteps && this.accumulator >= this.dt) {
      // Drop the backlog rather than fall further behind.
      this.accumulator = 0;
    }
    return this.accumulator / this.dt;
  }

  reset(): void {
    this.accumulator = 0;
  }
}
