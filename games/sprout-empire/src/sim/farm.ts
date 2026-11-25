/**
 * Sprout Empire simulation: pure, deterministic, no PixiJS.
 *
 * Plots grow crops. A ready plot is harvested by a tap, or automatically by
 * barns. Harvests sell for coins. Coins buy more plots and buildings:
 * sprinklers speed growth, markets pay more, and barns harvest for you.
 * Each season has a coin goal. Reaching it starts the next season (the
 * "festival"), which resets the farm but keeps a permanent bonus per season.
 */
export const TUNING = {
  /** Seconds for a plot to grow from empty to ready, before any sprinklers. */
  growSeconds: 8,
  /** Coins per harvest, before the market and season bonuses. */
  cropValue: 2,
  /** Each sprinkler speeds growth by this fraction. */
  sprinklerBoost: 0.1,
  /** Each market adds this fraction to what a harvest sells for. */
  marketBoost: 0.2,
  /** Each barn harvests this many ready plots per second. */
  barnRate: 0.7,
  /** Each season adds this fraction to everything, permanently. */
  seasonBonus: 0.25,
  /** Coins needed to finish season 0, and the factor for each season after. */
  goalStart: 2400,
  goalGrowth: 2.2,
  /** Starting plots. */
  startPlots: 3,
  /** Costs: each purchase's cost grows by this factor per owned. */
  plotCost: { base: 10, growth: 1.6 },
  sprinklerCost: { base: 60, growth: 1.5 },
  barnCost: { base: 100, growth: 1.5 },
  marketCost: { base: 500, growth: 1.7 },
} as const;

export type Kind = "plot" | "sprinkler" | "barn" | "market";

export interface Farm {
  /** Coins in hand. */
  coins: number;
  /** Growth progress per plot, 0 (empty) to 1 (ready). */
  plots: number[];
  sprinklers: number;
  barns: number;
  markets: number;
  /** Season number, starting at 0. */
  season: number;
  /** Coins earned this season, for the goal. */
  seasonEarned: number;
  /** Lifetime harvests and taps, for stats. */
  harvests: number;
  taps: number;
  /** Seconds played. */
  time: number;
  /** Fractional harvests from barns, carried between frames. */
  barnCarry: number;
}

export function newFarm(): Farm {
  return {
    coins: 0,
    plots: Array.from({ length: TUNING.startPlots }, () => 0),
    sprinklers: 0,
    barns: 0,
    markets: 0,
    season: 0,
    seasonEarned: 0,
    harvests: 0,
    taps: 0,
    time: 0,
    barnCarry: 0,
  };
}

/** Coins needed to finish the current season. */
export function seasonGoal(season: number): number {
  return Math.round(TUNING.goalStart * TUNING.goalGrowth ** season);
}

/** Multiplier from the season bonus. */
export function seasonMultiplier(season: number): number {
  return 1 + TUNING.seasonBonus * season;
}

/** Coins one harvest sells for right now. */
export function harvestValue(f: Farm): number {
  return TUNING.cropValue * (1 + TUNING.marketBoost * f.markets) * seasonMultiplier(f.season);
}

/** Growth speed of one plot, in progress per second. */
export function growthRate(f: Farm): number {
  return (1 + TUNING.sprinklerBoost * f.sprinklers) / TUNING.growSeconds;
}

export function costOf(f: Farm, kind: Kind): number {
  switch (kind) {
    case "plot": {
      const extra = f.plots.length - TUNING.startPlots;
      return Math.round(TUNING.plotCost.base * TUNING.plotCost.growth ** extra);
    }
    case "sprinkler":
      return Math.round(TUNING.sprinklerCost.base * TUNING.sprinklerCost.growth ** f.sprinklers);
    case "barn":
      return Math.round(TUNING.barnCost.base * TUNING.barnCost.growth ** f.barns);
    case "market":
      return Math.round(TUNING.marketCost.base * TUNING.marketCost.growth ** f.markets);
  }
}

/** Harvest a ready plot. Returns the coins gained, or 0 if no plot is ready. */
export function harvest(f: Farm, plot: number): number {
  if (plot < 0 || plot >= f.plots.length || f.plots[plot]! < 1) return 0;
  f.plots[plot] = 0;
  return sell(f);
}

/** Sell one harvest. */
function sell(f: Farm): number {
  const gained = harvestValue(f);
  f.coins += gained;
  f.seasonEarned += gained;
  f.harvests++;
  return gained;
}

/** Tap a plot: harvest it if it's ready. Counts as a tap either way. */
export function tap(f: Farm, plot: number): number {
  f.taps++;
  return harvest(f, plot);
}

/** Buy one of a kind. Returns false if you can't afford it. */
export function buy(f: Farm, kind: Kind): boolean {
  const cost = costOf(f, kind);
  if (f.coins < cost) return false;
  f.coins -= cost;
  if (kind === "plot") f.plots.push(0);
  else if (kind === "sprinkler") f.sprinklers++;
  else if (kind === "barn") f.barns++;
  else f.markets++;
  return true;
}

/** Grow plots and let barns harvest. */
export function advance(f: Farm, dt: number): void {
  f.time += dt;
  const rate = growthRate(f);
  for (let i = 0; i < f.plots.length; i++) {
    f.plots[i] = Math.min(1, f.plots[i]! + rate * dt);
  }
  // Barns harvest the ready plot that has been waiting longest (the first one in order).
  f.barnCarry += f.barns * TUNING.barnRate * dt;
  while (f.barnCarry >= 1) {
    const ready = f.plots.findIndex((p) => p >= 1);
    if (ready < 0) {
      f.barnCarry = Math.min(f.barnCarry, 1);
      break;
    }
    f.barnCarry -= 1;
    f.plots[ready] = 0;
    sell(f);
  }
}

/** True once the season's coin goal is reached. */
export function canFestival(f: Farm): boolean {
  return f.seasonEarned >= seasonGoal(f.season);
}

/**
 * The festival: start the next season. Plots, buildings and coins reset. The
 * season bonus carries on. Returns false if the goal isn't met.
 */
export function festival(f: Farm): boolean {
  if (!canFestival(f)) return false;
  const season = f.season + 1;
  const { harvests, taps, time } = f;
  const fresh = newFarm();
  Object.assign(f, fresh, { season, harvests, taps, time });
  return true;
}
