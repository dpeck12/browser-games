/** When the ghost hand may be on screen: only while a run is playing, never paused, falling, on a menu or under an ad. */
export function teachShowing(mode: string, blocked: boolean, active: boolean): boolean {
  return active && mode === "playing" && !blocked;
}
