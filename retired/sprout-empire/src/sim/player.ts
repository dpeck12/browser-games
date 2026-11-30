import { advance, buy, costOf, isMaxed, newFarm, TUNING, tap, festival, canFestival, type Farm, type Kind } from "./farm";

/**
 * A simple player for pacing tests: taps ready plots at `tapsPerSecond` and
 * buys in a fixed order whenever it can afford the next item. It isn't a
 * skilled player, so pacing bands built on it are a guide, not a promise.
 */
const ORDER: Kind[] = ["barn", "sprinkler", "market"];

export function nextPurchase(f: Farm): Kind | null {
  // Plots first, then barns for passive income, then growth and sales. Plots grow
  // with barns, because a barn can only harvest plots that are ready.
  if (f.plots.length < Math.min(TUNING.maxPlots, 4 + 2 * f.barns) && !isMaxed(f, "plot") && costOf(f, "plot") <= f.coins + 1e-9) return "plot";
  for (const k of ORDER) {
    if (k === "sprinkler" && f.sprinklers >= f.plots.length) continue;
    if (costOf(f, k) <= f.coins + 1e-9) return k;
  }
  return null;
}

export interface PacingResult {
  /** Seconds until the first festival, or null if not reached in time. */
  firstFestival: number | null;
  /** Seconds until the first purchase. */
  firstBuy: number;
  /** Longest stretch without a purchase, in seconds. */
  longestWait: number;
  /** Total purchases. */
  purchases: number;
}

/** Run the simulated player for `maxSeconds`. */
export function simulate(tapsPerSecond: number, maxSeconds: number, f: Farm = newFarm()): PacingResult {
  const dt = 0.1;
  const tapEvery = tapsPerSecond > 0 ? 1 / tapsPerSecond : Infinity;
  let sinceTap = 0;
  let sincePurchase = 0;
  let longestWait = 0;
  let firstBuy = -1;
  let purchases = 0;
  let firstFestival: number | null = null;

  for (let t = 0; t < maxSeconds; t += dt) {
    advance(f, dt);
    sinceTap += dt;
    sincePurchase += dt;

    // Tap the first ready plot, at the player's rate.
    if (sinceTap >= tapEvery) {
      sinceTap = 0;
      const ready = f.plots.findIndex((p) => p >= 1);
      if (ready >= 0) tap(f, ready);
    }

    // Buy whatever the player can afford, one item per tick.
    const next = nextPurchase(f);
    if (next && buy(f, next)) {
      purchases++;
      if (firstBuy < 0) firstBuy = f.time;
      longestWait = Math.max(longestWait, sincePurchase);
      sincePurchase = 0;
    }

    if (firstFestival === null && canFestival(f)) {
      firstFestival = f.time;
      festival(f);
    }
  }
  longestWait = Math.max(longestWait, sincePurchase);
  return { firstFestival, firstBuy: firstBuy < 0 ? Infinity : firstBuy, longestWait, purchases };
}

/** What the dev-only autopilot does this frame. */
export interface AutopilotAction {
  tapPlot: number | null;
  buy: Kind | null;
  festival: boolean;
}

/** Autopilot for `?autopilot` (dev only): same choices as the pacing bot. */
export function autopilotAction(f: Farm): AutopilotAction {
  const ready = f.plots.findIndex((p) => p >= 1);
  return { tapPlot: ready >= 0 ? ready : null, buy: nextPurchase(f), festival: canFestival(f) };
}
