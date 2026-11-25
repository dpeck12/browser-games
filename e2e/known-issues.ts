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
  "abyss-serpent": { "safe-area": "#30", "text-size": "#27" },
  "demolition": { "tap-size": "#30", "safe-area": "#30", "text-size": "#27" },
  "idle-colony": { "text-size": "#27" },
  "light-puzzle": { "safe-area": "#30", "text-size": "#27" },
  "merge-dock": { "tap-size": "#30", "safe-area": "#30", "text-size": "#27" },
  "moonlit-fang": { "safe-area": "#30", "text-size": "#27" },
  "one-touch": { "tap-size": "#30", "safe-area": "#30", "text-size": "#27" },
  "orbit-arcade": { "safe-area": "#30", "text-size": "#27" },
  "perfect-drop": { "safe-area": "#30", "text-size": "#27" },
  "ragdoll-duel": { "tap-size": "#30", "safe-area": "#30" },
  "ring-defense": { "text-size": "#27" },
  "sprout-empire": { "safe-area": "#30", "text-size": "#27" },
  "stunt-builder": { "tap-size": "#30", "safe-area": "#30" },
  "territory": { "text-size": "#27" },
  "wet-paint": { "safe-area": "#30", "text-size": "#27" },
};
