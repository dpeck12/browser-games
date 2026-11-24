/**
 * Pebble Colony economy. Pure and deterministic: no PixiJS, no clocks. Every
 * function takes the state and a span of seconds, so offline earnings run the
 * exact same code as live play (`advance(state, offlineSeconds)`).
 */

export interface BuildingDef {
  id: string;
  name: string;
  /** Cost of the first one, in ore. */
  baseCost: number;
  /** Each one bought makes the next cost this many times more. */
  growth: number;
  /** Ore per second each one mines (before the launch bonus). */
  rate: number;
}

/** Tuning. Everything that affects pacing lives here; pacing tests guard it. */
export const TUNING = {
  /** Ore per tap before the share of production below. */
  tapBase: 1,
  /** Each tap also gives this many seconds' worth of current production. */
  tapRateSeconds: 0.15,
  buildings: [
    { id: "drone", name: "Drone", baseCost: 10, growth: 1.15, rate: 0.5 },
    { id: "smelter", name: "Smelter", baseCost: 150, growth: 1.15, rate: 8 },
    { id: "habitat", name: "Habitat", baseCost: 2_500, growth: 1.12, rate: 150 },
    { id: "drill", name: "Deep Drill", baseCost: 40_000, growth: 1.08, rate: 2_800 },
  ] satisfies BuildingDef[],
  /** Ore in the first rock. Once it is all mined the colony can launch. */
  rockSize: 400_000_000,
  /** Each new rock is this many times bigger than the last. */
  rockGrowth: 6,
  /** Permanent production bonus per launch (+100% each). */
  launchBonus: 1,
  /** Offline earnings stop after this long away. */
  offlineCapSeconds: 8 * 60 * 60,
} as const;

export const BUILDINGS: readonly BuildingDef[] = TUNING.buildings;

export interface ColonyState {
  /** Ore in hand. */
  ore: number;
  /** Ore mined from the current rock (it runs out at `rockCapacity`). */
  mined: number;
  /** How many of each building, in `BUILDINGS` order. */
  counts: number[];
  /** Launches done so far (the permanent bonus). */
  launches: number;
  /** Lifetime ore mined, all rocks. */
  totalMined: number;
  /** Lifetime taps, for stats. */
  taps: number;
}

export function newColony(): ColonyState {
  return { ore: 0, mined: 0, counts: BUILDINGS.map(() => 0), launches: 0, totalMined: 0, taps: 0 };
}

export function rockCapacity(s: ColonyState): number {
  return TUNING.rockSize * TUNING.rockGrowth ** s.launches;
}

export function rockLeft(s: ColonyState): number {
  return Math.max(0, rockCapacity(s) - s.mined);
}

export function launchMultiplier(launches: number): number {
  return 1 + TUNING.launchBonus * launches;
}

/** Ore per second from buildings. */
export function ratePerSecond(s: ColonyState): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) r += (s.counts[i] ?? 0) * BUILDINGS[i]!.rate;
  return r * launchMultiplier(s.launches);
}

export function tapValue(s: ColonyState): number {
  return TUNING.tapBase * launchMultiplier(s.launches) + ratePerSecond(s) * TUNING.tapRateSeconds;
}

export function buildingCost(index: number, owned: number): number {
  const b = BUILDINGS[index]!;
  return Math.ceil(b.baseCost * b.growth ** owned);
}

export function costOf(s: ColonyState, index: number): number {
  return buildingCost(index, s.counts[index] ?? 0);
}

export function canAfford(s: ColonyState, index: number): boolean {
  return s.ore >= costOf(s, index);
}

/** Buys one building if affordable. Returns true on success. */
export function buy(s: ColonyState, index: number): boolean {
  const cost = costOf(s, index);
  if (s.ore < cost) return false;
  s.ore -= cost;
  s.counts[index] = (s.counts[index] ?? 0) + 1;
  return true;
}

/** Adds mined ore, limited by what is left in the rock. Returns the amount added. */
export function mine(s: ColonyState, amount: number): number {
  const got = Math.min(Math.max(0, amount), rockLeft(s));
  s.ore += got;
  s.mined += got;
  s.totalMined += got;
  return got;
}

/** One tap on the rock. Returns the ore gained (0 once the rock is mined out). */
export function tap(s: ColonyState): number {
  s.taps++;
  return mine(s, tapValue(s));
}

/** Runs buildings for `seconds`. Returns the ore gained. Same code for live and offline time. */
export function advance(s: ColonyState, seconds: number): number {
  if (!(seconds > 0)) return 0;
  return mine(s, ratePerSecond(s) * seconds);
}

export function canLaunch(s: ColonyState): boolean {
  return rockLeft(s) <= 0;
}

/** Launch to a bigger rock: buildings and ore reset, the launch bonus stays. */
export function launch(s: ColonyState): boolean {
  if (!canLaunch(s)) return false;
  s.launches++;
  s.ore = 0;
  s.mined = 0;
  s.counts = BUILDINGS.map(() => 0);
  return true;
}

/**
 * Seconds of offline time to credit between two wall-clock readings (ms).
 * Clocks can go backwards (time zone or manual changes): that counts as zero.
 */
export function offlineSeconds(lastSeenMs: number, nowMs: number): number {
  if (!Number.isFinite(lastSeenMs) || !Number.isFinite(nowMs)) return 0;
  const s = (nowMs - lastSeenMs) / 1000;
  return Math.min(TUNING.offlineCapSeconds, Math.max(0, s));
}

/** Seconds until `index` is affordable at the current rate (0 if now, Infinity if never). */
export function secondsUntilAffordable(s: ColonyState, index: number): number {
  const need = costOf(s, index) - s.ore;
  if (need <= 0) return 0;
  const r = ratePerSecond(s);
  return r > 0 ? need / r : Infinity;
}
