import type { Run } from "./sim/run";

export type RunEvent =
  | { kind: "engine" }
  | { kind: "boost" }
  | { kind: "landing"; airtime: number; x: number; y: number }
  | { kind: "newBest" };

/** Minimum time off the ground (s) that counts as a jump worth a landing thump. */
export const MIN_AIRTIME = 0.3;
/** Minimum gap (s) between engine cues, so tapping gas does not buzz. */
export const ENGINE_GAP = 0.35;

/**
 * Turns per-frame run state into one-shot events for sound and effects: gas pressed, booster lit, landing after a
 * jump, and passing the previous best distance. Call `observe` once per frame while driving.
 */
export class RunEvents {
  private airtime = 0;
  private wasGas = false;
  private wasBoosting = false;
  private sinceEngine = ENGINE_GAP;
  private bestAnnounced = false;

  /** `previousBest` is the best distance (m) on this course before the run; 0 means no chime for passing it. */
  constructor(private readonly previousBest: number) {}

  observe(run: Run, gas: boolean, dt: number): RunEvent[] {
    const out: RunEvent[] = [];
    this.sinceEngine += dt;
    if (gas && !this.wasGas && this.sinceEngine >= ENGINE_GAP) {
      out.push({ kind: "engine" });
      this.sinceEngine = 0;
    }
    this.wasGas = gas;

    const boosting = run.car.boosting;
    if (boosting && !this.wasBoosting) out.push({ kind: "boost" });
    this.wasBoosting = boosting;

    if (run.grounded) {
      if (this.airtime >= MIN_AIRTIME) {
        const p = run.car.position;
        out.push({ kind: "landing", airtime: this.airtime, x: p.x, y: p.y });
      }
      this.airtime = 0;
    } else {
      this.airtime += dt;
    }

    if (!this.bestAnnounced && this.previousBest > 0 && run.distance > this.previousBest) {
      this.bestAnnounced = true;
      out.push({ kind: "newBest" });
    }
    return out;
  }
}
