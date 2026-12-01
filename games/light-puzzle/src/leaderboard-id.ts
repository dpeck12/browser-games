/**
 * The Playgama leaderboard for total stars (#309). No imports on purpose: `vite.config.ts` reads this file too,
 * and the game and the emitted `playgama-bridge-config.json` must agree on the id.
 *
 * The dashboard side (developer.playgama.com, Bridge SaaS, Leaderboards) must have a leaderboard with this exact
 * id, score mode Best, sorted high to low.
 */
export const LEADERBOARD_ID = "total_stars";

/** The game's Playgama id, shown at the top of the Bridge SaaS pages. Public by design: it ships in the build. */
export const PLAYGAMA_PUBLIC_TOKEN = "cmx4k05r103xrrl0hyzc85pvj";
