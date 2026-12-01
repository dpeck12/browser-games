/**
 * Tap-to-select and keyboard-cursor logic for the dock (#308). Pure: no pixi, no sim, so it is unit tested on its own.
 * PlayScene turns pointer taps and key presses into a DockTarget, calls `resolveTap`, and runs the returned action on the sim.
 */

/** Where a tap or an Enter press landed. */
export type DockTarget = { kind: "slot"; slot: number } | { kind: "ship" } | { kind: "discard" } | { kind: "none" };

/** A move the sim should try: crate `from` onto another slot (merge or move), onto the ship (deliver) or overboard (discard). */
export interface Act {
  from: number;
  to: Exclude<DockTarget, { kind: "none" }>;
}

export interface TapResult {
  selected: number | null;
  act: Act | null;
}

/** A press that moves less than this many design px counts as a tap, not a drag. */
export const TAP_SLOP = 24;

export function isTap(dx: number, dy: number, slop: number = TAP_SLOP): boolean {
  return dx * dx + dy * dy <= slop * slop;
}

/**
 * Nothing selected: tapping a crate selects it, anything else does nothing.
 * Something selected: the same slot or empty water deselects; another slot or the ship asks the sim to act.
 * `canPick` says whether a slot holds a crate that can be picked up (filled, not under fog).
 */
export function resolveTap(selected: number | null, target: DockTarget, canPick: (slot: number) => boolean): TapResult {
  if (selected === null) {
    return target.kind === "slot" && canPick(target.slot) ? { selected: target.slot, act: null } : { selected: null, act: null };
  }
  if (target.kind === "none") return { selected: null, act: null };
  if (target.kind === "slot" && target.slot === selected) return { selected: null, act: null };
  return { selected: null, act: { from: selected, to: target } };
}

/**
 * The sim refused the act (crates do not match, ship does not want it, fog). Tapping another crate moves the selection there;
 * a refused delivery or discard keeps the crate selected so the player can try again; anything else deselects.
 */
export function afterFailedAct(act: Act, canPick: (slot: number) => boolean): number | null {
  if (act.to.kind !== "slot") return act.from;
  return canPick(act.to.slot) ? act.to.slot : null;
}

export type Dir = "left" | "right" | "up" | "down";

/** Next slot in a direction over a `cols` x `rows` grid, skipping closed (blocked) slots; stays put at an edge. Row-major, no wrap. */
export function moveCursor(cursor: number, dir: Dir, cols: number, rows: number, isOpen: (slot: number) => boolean): number {
  const dx = dir === "left" ? -1 : dir === "right" ? 1 : 0;
  const dy = dir === "up" ? -1 : dir === "down" ? 1 : 0;
  let c = cursor % cols;
  let r = Math.floor(cursor / cols);
  for (;;) {
    c += dx;
    r += dy;
    if (c < 0 || c >= cols || r < 0 || r >= rows) return cursor;
    if (isOpen(r * cols + c)) return r * cols + c;
  }
}

/** Where the keyboard cursor starts: the first crate that can be picked up, else the first open slot, else 0. */
export function startCursor(count: number, canPick: (slot: number) => boolean, isOpen: (slot: number) => boolean): number {
  for (let i = 0; i < count; i++) if (canPick(i)) return i;
  for (let i = 0; i < count; i++) if (isOpen(i)) return i;
  return 0;
}

/** Arrow key code to a direction, or null. */
export function dirOfKey(code: string): Dir | null {
  switch (code) {
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    default:
      return null;
  }
}
