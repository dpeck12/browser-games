/**
 * Pure helpers for game feel, kept out of the scene so they can be tested.
 */

/** Lets an event through at most once per `gap` ms. Used to keep late-wave sound density sane. */
export class Throttle {
  private last = -Infinity;

  constructor(private readonly gapMs: number) {}

  /** True (and arms the throttle) if enough time has passed since the last accepted call. */
  take(nowMs: number): boolean {
    if (nowMs - this.last < this.gapMs) return false;
    this.last = nowMs;
    return true;
  }
}

/** Minimum gaps between sounds of each kind, in ms. Shots cap at 12.5 per second. */
export const SOUND_GAP_MS = { shot: 80, pop: 90, leak: 250 } as const;

/** Whether the build-step hint should show: until the player has built a tower of their own. */
export function needsBuildHint(taught: boolean, towers: readonly (string | null)[]): boolean {
  if (taught) return false;
  return towers.filter((t) => t !== null).length <= 1;
}

/** The empty slot to pulse in the tutorial, or -1 if none is free. */
export function guideSlot(towers: readonly (string | null)[]): number {
  return towers.findIndex((t) => t === null);
}
