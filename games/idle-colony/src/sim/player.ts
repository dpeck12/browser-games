import { BUILDINGS, UPGRADES, advance, buy, buyUpgrade, canLaunch, costOf, launchMultiplier, ratePerSecond, tap, tapValue, type ColonyState } from "./economy";

/**
 * Simulated player for pacing tests: taps at a steady pace and always buys
 * the best-value building (lowest cost per ore/s gained), waiting for it if
 * it is not affordable yet.
 */
export interface SimOptions {
  /** Taps per second while playing. */
  tapsPerSecond: number;
  /** Simulation step in seconds. */
  step: number;
  /** Give up after this many seconds. */
  maxSeconds: number;
  /** Also buy upgrades with metal as soon as they are affordable (cheapest first). Off by default, so the base pacing tests are unchanged. */
  upgrades: boolean;
}

export interface SimResult {
  /** Seconds to the first drone. */
  firstDrone: number;
  /** Seconds until the rock is mined out and launch is possible (Infinity if never). */
  launchAt: number;
  /** Longest gap between purchases before launch, in seconds. */
  longestWait: number;
  /** Time of each purchase. */
  purchases: { t: number; index: number }[];
  /** Time each upgrade was bought, by upgrade index (Infinity if never). Empty unless `upgrades` is on. */
  upgradeTimes: number[];
}

/**
 * The building that pays for itself soonest, counting the wait to afford it:
 * (time to save up) + (cost / ore per second it adds). `income` is the
 * player's total ore per second, taps included.
 */
export function bestValue(s: ColonyState, income: number): number {
  let best = 0;
  let bestScore = Infinity;
  const gainMul = launchMultiplier(s.launches);
  for (let i = 0; i < BUILDINGS.length; i++) {
    const cost = costOf(s, i);
    const wait = Math.max(0, cost - s.ore) / Math.max(income, 1e-9);
    const score = wait + cost / (BUILDINGS[i]!.rate * gainMul);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

export function simulate(s: ColonyState, opts: Partial<SimOptions> = {}): SimResult {
  const { tapsPerSecond = 3, step = 0.1, maxSeconds = 3 * 3600, upgrades = false } = opts;
  const upgradeTimes = UPGRADES.map(() => Infinity);
  const purchases: { t: number; index: number }[] = [];
  let t = 0;
  let tapDebt = 0;
  let firstDrone = Infinity;
  let lastBuy = 0;
  let longestWait = 0;
  while (t < maxSeconds && !canLaunch(s)) {
    tapDebt += tapsPerSecond * step;
    while (tapDebt >= 1) {
      tap(s);
      tapDebt--;
    }
    advance(s, step);
    t += step;
    if (upgrades) for (let u = 0; u < UPGRADES.length; u++) if (buyUpgrade(s, u)) upgradeTimes[u] = t;
    for (;;) {
      const i = bestValue(s, ratePerSecond(s) + tapsPerSecond * tapValue(s));
      if (!buy(s, i)) break;
      purchases.push({ t, index: i });
      longestWait = Math.max(longestWait, t - lastBuy);
      lastBuy = t;
      if (i === 0 && firstDrone === Infinity) firstDrone = t;
    }
  }
  return { firstDrone, launchAt: canLaunch(s) ? t : Infinity, longestWait, purchases, upgradeTimes };
}
