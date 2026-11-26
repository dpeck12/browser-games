/**
 * Decides when the player has done what the ghost hand showed: move, then stop. Pure (no Pixi), so it can be tested.
 * Feed it the stick magnitude every frame the run is playing; it returns true once, on the frame the demo is done.
 */
export class MoveStopWatch {
  private moved = 0;
  private idle = 0;

  /** Seconds of movement before it counts as a real move (not a twitch). */
  static readonly MOVE_TIME = 0.25;
  /** Seconds standing still after moving before the demo counts as learned. */
  static readonly STOP_TIME = 0.3;

  update(dt: number, stickMagnitude: number): boolean {
    if (stickMagnitude > 0.25) {
      this.moved += dt;
      this.idle = 0;
      return false;
    }
    if (this.moved < MoveStopWatch.MOVE_TIME) return false;
    this.idle += dt;
    return this.idle >= MoveStopWatch.STOP_TIME;
  }

  reset(): void {
    this.moved = 0;
    this.idle = 0;
  }
}

/** Only the first run of a save that has never finished a run gets the demo. */
export function shouldTeach(runs: number, taught: boolean): boolean {
  return runs === 0 && !taught;
}
