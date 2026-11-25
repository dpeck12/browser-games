/** What to do once an ad break (or the lack of one) has finished. */
export type AfterBreak = "playing" | "ready";

/**
 * Retry and Play are one tap: when no ad really ran, the tap that pressed the
 * button also starts the run. After an ad the tap is spent (fresh gesture
 * needed to resume audio and input), so wait in "ready" for the next one.
 */
export function afterBreak(adShown: boolean): AfterBreak {
  return adShown ? "ready" : "playing";
}

/** The control tips stay until the player has both hopped out and dropped in. */
export function tipsDone(learnedHop: boolean, learnedDrop: boolean): boolean {
  return learnedHop && learnedDrop;
}
