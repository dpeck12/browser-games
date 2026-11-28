/** Pure routing rules for the title screen, kept apart from the DOM so they can be tested. */

/** Where the Play tap goes: straight into course 1 until any course has been finished, then the course list. */
export function playTarget(bestStars: readonly number[]): "level" | "select" {
  return bestStars.some((s) => s > 0) ? "select" : "level";
}

/** Whether the run is frozen: a portal ad is showing or the tab is hidden. */
export function isFrozen(adPlaying: boolean, hidden: boolean): boolean {
  return adPlaying || hidden;
}

/**
 * What a pause request (the Pause button, P or Esc) does on each screen: a run in progress pauses, a paused run
 * resumes, and every other screen (title, course list, crash, result) ignores it.
 */
export function togglePause(screen: string): "paused" | "playing" | null {
  if (screen === "playing") return "paused";
  if (screen === "paused") return "playing";
  return null;
}
