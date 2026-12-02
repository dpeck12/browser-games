import { Rng } from "@bg/core";
import {
  BUILDINGS,
  DOCTRINES,
  UPGRADES,
  advance,
  buildingOutput,
  buyUpgrade,
  canLaunch,
  chooseDoctrine,
  buyMark,
  collectGlint,
  markCost,
  colonyLaunchMultiplier,
  computeLayout,
  dimsOf,
  place,
  placeCost,
  ratePerSecond,
  rateWith,
  stepEvent,
  tap,
  tapValue,
  TUNING,
  veinTiles,
  type ColonyState,
} from "./economy";

/**
 * How a simulated player chooses WHERE a machine goes.
 *   smart  tries every kind on every tile and takes the one that pays back soonest, counting neighbours, power lines and veins
 *   naive  picks the kind by its plain rate (as if the board did not matter) and drops it on a random free tile
 *          (when the board is full, on a random tile holding a weaker machine)
 * Both have the same taps, the same ore and the same rules, so the gap between them is what placement is worth.
 */
export type Placement = "smart" | "naive";

/**
 * Simulated player for pacing tests: taps at a steady pace and always buys
 * the best-value machine (lowest cost per ore/s gained), waiting for it if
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
   * Models ore events: when set, events run with this seed and the player taps each glint with this
   * probability (0 = never notices, 1 = always). Left undefined, events are off, so the base pacing tests are unchanged.
   */
  events: { attention: number; seed?: number };
  /** Where machines go. Default `smart`. */
  placement: Placement;
  /** Seed for the naive player's random tiles. */
  seed: number;
}

export interface SimResult {
  /** Seconds to the first drone. */
  firstDrone: number;
  /** Seconds until the rock is mined out and launch is possible (Infinity if never). */
  launchAt: number;
  /** Longest gap between purchases before launch, in seconds. */
  longestWait: number;
  /** Time of each purchase (a placement; replacing a machine counts as one). */
  purchases: { t: number; index: number; tile: number; mark?: true }[];
  /** Time each upgrade was bought, by upgrade index (Infinity if never). Empty unless `upgrades` is on. */
  upgradeTimes: number[];
}

/** One planned action: put a new machine of `kind` on `tile` (replacing what is there), or (`mark`) buy the next Mark of `kind`. */
export interface Move {
  kind: number;
  tile: number;
  mark?: true;
}

function moveCostOf(s: ColonyState, m: Move): number | null {
  return m.mark ? markCost(s, m.kind) : placeCost(s, m.kind, m.tile);
}

function doMove(s: ColonyState, m: Move): boolean {
  return m.mark ? buyMark(s, m.kind) : place(s, m.kind, m.tile);
}

/**
 * The placement that pays for itself soonest, counting the wait to afford it:
 * (time to save up) + (net cost / ore per second it adds). `income` is the
 * player's total ore per second, taps included. Null when nothing helps.
 */
export function smartMove(s: ColonyState, income: number): Move | null {
  const veins = veinTiles(s.launches);
  const dims = dimsOf(s);
  const base = ratePerSecond(s);
  let best: Move | null = null;
  let bestScore = Infinity;
  const consider = (move: Move, cost: number, after: number) => {
    const gain = after - base;
    if (!(gain > 0)) return;
    const wait = Math.max(0, cost - s.ore) / Math.max(income, 1e-9);
    const score = wait + Math.max(0, cost) / gain;
    if (score < bestScore) {
      bestScore = score;
      best = move;
    }
  };
  for (let tile = 0; tile < s.grid.length; tile++) {
    for (let kind = 0; kind < BUILDINGS.length; kind++) {
      const cost = placeCost(s, kind, tile);
      if (cost === null) continue;
      const grid = s.grid.slice();
      grid[tile] = kind;
      consider({ kind, tile }, cost, rateWith(s, computeLayout(grid, dims, veins)));
    }
  }
  for (let kind = 0; kind < BUILDINGS.length; kind++) {
    const cost = markCost(s, kind);
    if (cost !== null) consider({ kind, tile: -1, mark: true }, cost, base * (1 + ((s.layout.sum[kind] ?? 0) * buildingOutput(s, kind) * colonyLaunchMultiplier(s) * (TUNING.marks.mult - 1)) / Math.max(base, 1e-9)));
  }
  return best;
}

/** A random free tile, or (board full) a random tile holding a machine with a lower plain rate than `kind`. -1 if none. */
function randomTile(s: ColonyState, kind: number, rng: Rng): number {
  const free: number[] = [];
  const weaker: number[] = [];
  s.grid.forEach((k, i) => {
    if (k < 0) free.push(i);
    else if (BUILDINGS[k]!.rate < BUILDINGS[kind]!.rate) weaker.push(i);
  });
  const pool = free.length > 0 ? free : weaker;
  return pool.length > 0 ? pool[Math.floor(rng.next() * pool.length)]! : -1;
}

/**
 * The naive player's move. It judges every option by plain rate (a new machine, or a Mark of a kind it owns, as if the board
 * did not matter) and takes the best; the tile for a new machine is a random free one.
 */
export function naiveMove(s: ColonyState, income: number, rng: Rng): Move | null {
  const gainMul = colonyLaunchMultiplier(s);
  let best: Move | null = null;
  let bestScore = Infinity;
  const consider = (move: Move, cost: number, gain: number) => {
    const wait = Math.max(0, cost - s.ore) / Math.max(income, 1e-9);
    const score = wait + cost / gain;
    if (score < bestScore) {
      bestScore = score;
      best = move;
    }
  };
  for (let k = 0; k < BUILDINGS.length; k++) {
    const tile = randomTile(s, k, rng);
    if (tile >= 0) consider({ kind: k, tile }, placeCost(s, k, tile) ?? Infinity, buildingOutput(s, k) * gainMul);
    const cost = markCost(s, k);
    const owned = s.counts[k] ?? 0;
    if (cost !== null && owned > 0) consider({ kind: k, tile: -1, mark: true }, cost, owned * buildingOutput(s, k) * gainMul * (TUNING.marks.mult - 1));
  }
  return best;
}

/**
 * Lays out a fixed set of machines (`counts` per kind) on an empty board of the colony's size, ignoring ore and prices.
 * `smart` adds them one at a time, dearest kind first, each on the tile that raises the rate most; `naive` shuffles them
 * onto random tiles. Used to compare layouts of the same machines. Returns the ore per second.
 */
export function layoutRate(base: ColonyState, counts: readonly number[], placement: Placement, seed = 1): number {
  const s = structuredClone(base);
  s.grid = s.grid.map(() => -1);
  const kinds: number[] = [];
  for (let k = BUILDINGS.length - 1; k >= 0; k--) for (let n = 0; n < (counts[k] ?? 0); n++) kinds.push(k);
  const veins = veinTiles(s.launches);
  const dims = dimsOf(s);
  if (placement === "naive") {
    const rng = new Rng(seed);
    const tiles = s.grid.map((_, i) => i);
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
    }
    kinds.forEach((k, i) => {
      s.grid[tiles[i]!] = k;
    });
  } else {
    for (const k of kinds) {
      let bestTile = -1;
      let bestRate = -Infinity;
      for (let t = 0; t < s.grid.length; t++) {
        if (s.grid[t]! >= 0) continue;
        s.grid[t] = k;
        const r = rateWith(s, computeLayout(s.grid, dims, veins));
        s.grid[t] = -1;
        if (r > bestRate) {
          bestRate = r;
          bestTile = t;
        }
      }
      if (bestTile >= 0) s.grid[bestTile] = k;
    }
  }
  return rateWith(s, computeLayout(s.grid, dims, veins));
}

export function simulate(s: ColonyState, opts: Partial<SimOptions> = {}): SimResult {
  const { tapsPerSecond = 3, step = 0.1, maxSeconds = 3 * 3600, upgrades = false, doctrine = [], events, placement = "smart", seed = 1 } = opts;
  const rng = new Rng(events?.seed ?? 7);
  const placer = new Rng(seed);
  const upgradeTimes = UPGRADES.map(() => Infinity);
  const purchases: SimResult["purchases"] = [];
  let t = 0;
  let tapDebt = 0;
  let firstDrone = Infinity;
  let lastBuy = 0;
  let longestWait = 0;
  /** The move the player has decided on and is saving up for; re-decided now and then as income grows. */
  let target: Move | null = null;
  let decidedAt = -Infinity;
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
      if (started?.kind === "glint" && rng.next() < events.attention) collectGlint(s);
    }
    for (let tier = 0; tier < DOCTRINES.length; tier++) if ((doctrine[tier] ?? -1) >= 0) chooseDoctrine(s, tier, doctrine[tier]!);
    if (upgrades) for (let u = 0; u < UPGRADES.length; u++) if (buyUpgrade(s, u)) upgradeTimes[u] = t;
    for (;;) {
      const income = ratePerSecond(s) + tapsPerSecond * tapValue(s);
      const cost = target ? moveCostOf(s, target) : null;
      // Re-decide after a purchase, every 3 s while saving, and when the target is no longer valid.
      if ((target && cost === null) || t - decidedAt >= 3) {
        target = placement === "smart" ? smartMove(s, income) : naiveMove(s, income, placer);
        decidedAt = t;
      }
      if (!target || !doMove(s, target)) break;
      purchases.push({ t, index: target.kind, tile: target.tile, ...(target.mark ? { mark: true as const } : {}) });
      longestWait = Math.max(longestWait, t - lastBuy);
      lastBuy = t;
      if (target.kind === 0 && !target.mark && firstDrone === Infinity) firstDrone = t;
      target = null;
      decidedAt = -Infinity;
    }
  }
  return { firstDrone, launchAt: canLaunch(s) ? t : Infinity, longestWait, purchases, upgradeTimes };
}
