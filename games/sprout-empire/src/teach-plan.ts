/** Index of the first plot that is ready to harvest (growth >= 1), or null. Pure, so the demo target can be tested. */
export function firstReadyPlot(plots: readonly number[]): number | null {
  const i = plots.findIndex((p) => p >= 1);
  return i < 0 ? null : i;
}

/**
 * Whether the harvest demo should be showing: the player is in live play (not title, paused or blocked by an
 * ad / rotate notice) and a plot is ready. Before the first crop is ready nothing shows, so the hand never
 * presses an empty plot.
 */
export function showHarvestDemo(live: boolean, plots: readonly number[]): boolean {
  return live && firstReadyPlot(plots) !== null;
}
