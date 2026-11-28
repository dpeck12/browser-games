/**
 * Layout problems that are known and tracked. Each entry names the rule that
 * fails for a game and the issue that will fix it. The layout test passes
 * with an annotation while the problem exists, and FAILS once it is fixed
 * (on the worst-case device) so the entry gets removed. Do not add an entry
 * without an issue number.
 *
 * #30 = tap-target and safe-area pass. #27 = readability at the CrazyGames sizes.
 */
export type Rule = "tap-size" | "off-screen" | "safe-area" | "text-size" | "edge-strip";

export const KNOWN: Record<string, Partial<Record<Rule, string>>> = {
  // Title overlay dim drawn only to 1280 design px (overlayDim in play.ts); other session owns that file. Fix: rect(-640, 0, 2560, 720), as in the other games.
  "perfect-drop": { "edge-strip": "#178" },
};
