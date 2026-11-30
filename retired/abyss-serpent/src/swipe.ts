import type { Dir } from "./sim/serpent";

/** Drag distance (design px) before a swipe turns the serpent. */
export const SWIPE_MIN = 24;

/** The turn a drag from `from` to `to` asks for along its dominant axis, or null if it hasn't moved far enough. */
export function swipeDir(from: { x: number; y: number }, to: { x: number; y: number }, min = SWIPE_MIN): Dir | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) + Math.abs(dy) < min) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/**
 * Tracks one finger. `update` returns a turn as soon as the drag passes the
 * threshold while the finger is still down, then re-arms from that point so a
 * second turn needs a fresh drag.
 */
export class SwipeTracker {
  private origin: { x: number; y: number } | null = null;

  private ignoring = false;

  /** Ignore the finger that is down right now (it pressed a button, e.g. mute) until it lifts. */
  ignoreCurrent(): void {
    this.ignoring = true;
    this.origin = null;
  }

  update(pressed: boolean, held: boolean, released: boolean, p: { x: number; y: number }): Dir | null {
    if (this.ignoring) {
      if (released || (!held && !pressed)) this.ignoring = false;
      return null;
    }
    if (pressed) this.origin = { ...p };
    if (!this.origin) return null;
    let d: Dir | null = null;
    if (held || released) {
      d = swipeDir(this.origin, p);
      if (d) this.origin = { ...p };
    }
    if (released || !held) this.origin = null;
    return d;
  }

  reset(): void {
    this.origin = null;
    this.ignoring = false;
  }
}
