import { Rng } from "@bg/core";
import { BUILDINGS, DOCTRINES, UPGRADES, advance, assignCrew, buy, buyUpgrade, buildingOutput, canLaunch, chooseDoctrine, collectVein, colonyLaunchMultiplier, costOf, crewMultiplier, crewTotal, ratePerSecond, stepEvent, tap, tapValue, type ColonyState } from "./economy";

/**
 * How a simulated player staffs the machine lines (`none` leaves crew unassigned, so older pacing tests are unchanged).
 * Each fixed policy puts everyone on one line (the top ore line while the wanted line is not owned yet):
 *   ore     the line that makes the most ore
 *   tap     the Drones (taps pay more)
 *   metal   the Smelters (metal comes faster)
 *   cost    the Habitats (every machine is cheaper)
 *   spread  crew shared evenly over the lines owned
 *   chase   like `ore`, but moves everyone onto the line with a rich seam while it lasts (when the player notices it)
 */
export type CrewPolicy = "none" | "ore" | "tap" | "metal" | "cost" | "spread" | "chase";

/** Line each fixed policy wants (undefined = the top ore line). */
const POLICY_LINE: Partial<Record<CrewPolicy, number>> = { tap: 0, metal: 1, cost: 2 };

/** The line with the most ore per second before crew (ties go to the later, dearer line). */
function topLine(s: ColonyState): number {
  let best = 0;
  let bestOre = -1;
  for (let i = 0; i < BUILDINGS.length; i++) {
    const ore = ((s.counts[i] ?? 0) * buildingOutput(s, i)) / crewMultiplier(s, i);
    if (ore >= bestOre && (s.counts[i] ?? 0) > 0) {
      bestOre = ore;
      best = i;
    }
  }
  return best;
}

/** Crew per line the policy wants right now. */
function crewTarget(s: ColonyState, policy: CrewPolicy, seamLine: number | null): number[] {
  const total = crewTotal(s);
  const out = BUILDINGS.map(() => 0);
  const owned = BUILDINGS.map((_, i) => i).filter((i) => (s.counts[i] ?? 0) > 0);
  if (owned.length === 0) return out;
  if (policy === "spread") {
    for (let k = 0; k < total; k++) out[owned[k % owned.length]!]!++;
    return out;
  }
  let line = topLine(s);
  const wanted = POLICY_LINE[policy];
  if (wanted !== undefined && (s.counts[wanted] ?? 0) > 0) line = wanted;
  if (policy === "chase" && seamLine !== null) line = seamLine;
  out[line] = total;
  return out;
}

/** Moves crew to match `target`: takes them off first, then puts the freed ones on. Only lines that change retool. */
function staff(s: ColonyState, target: number[]): void {
  for (let i = 0; i < BUILDINGS.length; i++) while ((s.crew[i] ?? 0) > (target[i] ?? 0)) assignCrew(s, i, -1);
  for (let i = 0; i < BUILDINGS.length; i++) while ((s.crew[i] ?? 0) < (target[i] ?? 0) && assignCrew(s, i, 1));
}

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
  /**
   * Doctrine to take in each tier (option index, or -1 for none), bought as soon as the metal covers it.
   * Metal goes to doctrine first, then to the flat upgrades.
   */
  doctrine: number[];
  /**
   * Models ore events: when set, events run with this seed and the player taps each vein with this
   * probability (0 = never notices, 1 = always). Left undefined, events are off, so the base pacing tests are unchanged.
   */
  events: { attention: number; seed?: number };
  /** How crew is assigned (re-checked every 5 s and when a rich seam starts). Default `none`. */
  crew: CrewPolicy;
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
  const gainMul = colonyLaunchMultiplier(s);
  for (let i = 0; i < BUILDINGS.length; i++) {
    const cost = costOf(s, i);
    const wait = Math.max(0, cost - s.ore) / Math.max(income, 1e-9);
    const score = wait + cost / (buildingOutput(s, i) * gainMul);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

export function simulate(s: ColonyState, opts: Partial<SimOptions> = {}): SimResult {
  const { tapsPerSecond = 3, step = 0.1, maxSeconds = 3 * 3600, upgrades = false, doctrine = [], events, crew = "none" } = opts;
  const rng = new Rng(events?.seed ?? 7);
  const upgradeTimes = UPGRADES.map(() => Infinity);
  const purchases: { t: number; index: number }[] = [];
  let t = 0;
  let tapDebt = 0;
  let crewClock = 0;
  /** The line of a rich seam the player has noticed (null when none, or missed). */
  let seamLine: number | null = null;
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
    if (events) {
      const started = stepEvent(s, step, rng);
      if (started?.kind === "vein" && rng.next() < events.attention) collectVein(s);
      if (started?.kind === "seam") seamLine = rng.next() < events.attention ? (started.line ?? null) : null;
      if (s.event?.kind !== "seam") seamLine = null;
    }
    crewClock += step;
    if (crew !== "none" && (crewClock >= 5 || (seamLine !== null && s.event?.left === 15))) {
      crewClock = 0;
      staff(s, crewTarget(s, crew, seamLine));
    }
    for (let tier = 0; tier < DOCTRINES.length; tier++) if ((doctrine[tier] ?? -1) >= 0) chooseDoctrine(s, tier, doctrine[tier]!);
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
