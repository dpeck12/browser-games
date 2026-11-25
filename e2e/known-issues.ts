/**
 * Layout problems that are known and tracked. Each entry names the rule that
 * fails for a game and the issue that will fix it. The layout test passes
 * with an annotation while the problem exists, and FAILS once it is fixed
 * (on the worst-case device) so the entry gets removed. Do not add an entry
 * without an issue number.
 *
 * #30 = tap-target and safe-area pass. #27 = readability at the CrazyGames sizes.
 */
export type Rule = "tap-size" | "off-screen" | "safe-area" | "text-size";

export const KNOWN: Record<string, Partial<Record<Rule, string>>> = {
  "abyss-serpent": { "text-size": "#27" },
  "blast-chain": { "text-size": "#27" },
  "block-spin": { "text-size": "#27" },
  "demolition": { "text-size": "#27" },
  "idle-colony": { "text-size": "#27" },
  "light-puzzle": { "text-size": "#27" },
  "merge-dock": { "text-size": "#27" },
  "moonlit-fang": { "text-size": "#27" },
  "one-touch": { "text-size": "#27" },
  "orbit-arcade": { "text-size": "#27" },
  "perfect-drop": { "text-size": "#27" },
  "ring-defense": { "text-size": "#27" },
  "sprout-empire": { "text-size": "#27" },
  "territory": { "text-size": "#27" },
  "wet-paint": { "text-size": "#27" },
};
