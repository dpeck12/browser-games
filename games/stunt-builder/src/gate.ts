import type { CarInput } from "./sim/car";

/**
 * Blocks driver input until every gas/brake press from before a run began has been let go (#169).
 * Tapping Retry, Drive or "tap to resume" with a finger that stays down used to read as gas on the new run
 * (and, in "ready", start it at once). Lock when a run begins or resumes; the gate opens the first frame
 * nothing is held, so the next press is a fresh one.
 */
export class InputGate {
  private locked = false;

  get isLocked(): boolean {
    return this.locked;
  }

  lock(): void {
    this.locked = true;
  }

  /** The input to use this frame: nothing while locked, the real input once it has been released. */
  filter(input: CarInput): CarInput {
    if (this.locked) {
      if (!input.gas && !input.brake) this.locked = false;
      return { gas: false, brake: false };
    }
    return input;
  }
}
