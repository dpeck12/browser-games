/** Layout of the two HUD buttons, kept apart from the scene so it can be tested. Design pixels. */

/** Pause and mute targets: the 88 px minimum the layout spec enforces. */
export const BUTTON_SIZE = 88;
const MARGIN = 12;
const GAP = 12;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Pause sits in the top-right corner; mute sits to its left. */
export function hudButtons(viewWidth: number): { pause: Rect; mute: Rect } {
  const pause = { x: viewWidth - MARGIN - BUTTON_SIZE, y: MARGIN, w: BUTTON_SIZE, h: BUTTON_SIZE };
  const mute = { x: pause.x - GAP - BUTTON_SIZE, y: MARGIN, w: BUTTON_SIZE, h: BUTTON_SIZE };
  return { pause, mute };
}

export function inRect(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** Seconds left on the match clock as m:ss, never negative. */
export function clock(timeLimitS: number, time: number): string {
  const left = Math.max(0, Math.ceil(timeLimitS - time));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/**
 * Does this press belong to the world (select / send)? A press on either HUD button never does, so pressing
 * mute cannot also select an island, and pressing pause cannot either.
 */
export function pressGoesToWorld(pressed: boolean, onPause: boolean, onMute: boolean): boolean {
  return pressed && !onPause && !onMute;
}
