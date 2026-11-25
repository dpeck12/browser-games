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
    { id: "drill", name: "Deep Drill", baseCost: 30_000, growth: 1.08, rate: 2_800 },
  ] satisfies BuildingDef[],
  /** Ore in the first rock. Once it is all mined the colony can launch. */
  rockSize: 460_000_000,
  /** Each new rock is this many times bigger than the last. */
  rockGrowth: 6,
  /** Permanent production bonus per launch (+100% each). */
  launchBonus: 1,
  /** Offline earnings stop after this long away. */
  offlineCapSeconds: 8 * 60 * 60,
  /**
   * Metal, the second resource: each building of these kinds also makes metal every second. Ore buys
   * buildings; metal buys upgrades. Only the later buildings make it, so the second resource starts
   * with the first Smelter.
   */
  metalPerSecond: { drone: 0, smelter: 0.005, habitat: 0.05, drill: 0.6 } as Record<string, number>,
  /** Ore events: a random one every so often during live play (never offline). */
  events: {
    /** Seconds between events, min and max. The first comes a little sooner. */
    gap: [55, 110] as const,
    firstGap: 40,
    /** How long each lasts, in seconds. */
    life: { vein: 10, meteors: 12, surge: 15 },
    /** Relative chance of each. */
    weights: { vein: 5, meteors: 3, surge: 2 },
    /** A vein pays this many seconds of production (at least `veinMinTaps` taps' worth). */
    veinSeconds: 90,
    veinMinTaps: 25,
    /** Meteor shower: taps pay this many times as much. Surge: buildings produce this many times as much. */
    meteorTapMult: 4,
    surgeMult: 2,
  },
} as const;

export const BUILDINGS: readonly BuildingDef[] = TUNING.buildings;

/** One-off upgrades bought with metal. Permanent: they survive a launch. */
export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  /** Metal to buy it. */
  cost: number;
  /** What it multiplies: one building's output, or the value of a tap. */
  target: { building: string } | { tap: true };
  mult: number;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: "pick", name: "Magnetic pick", desc: "Taps pay 50% more", cost: 160, target: { tap: true }, mult: 1.5 },
  { id: "bits", name: "Hardened bits", desc: "Drones mine 25% more", cost: 600, target: { building: "drone" }, mult: 1.25 },
  { id: "furnace", name: "Furnace tuning", desc: "Smelters make 25% more", cost: 2_000, target: { building: "smelter" }, mult: 1.25 },
  { id: "seals", name: "Pressure seals", desc: "Habitats make 25% more", cost: 7_200, target: { building: "habitat" }, mult: 1.25 },
  { id: "diamond", name: "Diamond bits", desc: "Deep Drills make 25% more", cost: 24_000, target: { building: "drill" }, mult: 1.25 },
];

export type EventKind = "vein" | "meteors" | "surge";

/** A live ore event. A vein is a spot on the rock to tap; the others change the numbers while they last. */
export interface ColonyEvent {
  kind: EventKind;
  /** Seconds left. */
  left: number;
  /** Where a vein sits on the rock, as an angle in radians (unused by the other kinds). */
  angle: number;
}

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
  /** Metal in hand (the second resource) and lifetime metal made. */
  metal: number;
  metalTotal: number;
  /** Level (0 or 1) of each upgrade, in `UPGRADES` order. */
  upgrades: number[];
  /** Veins tapped, lifetime. */
  veins: number;
  /** The ore event happening now, or null. Not saved. */
  event: ColonyEvent | null;
  /** Seconds until the next event while none is on. Not saved. */
  nextEvent: number;
  /** Ids of achievements earned (see achievements.ts). */
  achievements: string[];
}

export function newColony(): ColonyState {
  return {
    ore: 0,
    mined: 0,
    counts: BUILDINGS.map(() => 0),
    launches: 0,
    totalMined: 0,
    taps: 0,
    metal: 0,
    metalTotal: 0,
    upgrades: UPGRADES.map(() => 0),
    veins: 0,
    event: null,
    nextEvent: TUNING.events.firstGap,
    achievements: [],
  };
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

/** Product of the multipliers of the bought upgrades that apply to `building` (or to taps if undefined). */
export function upgradeMultiplier(s: ColonyState, building?: string): number {
  let m = 1;
  UPGRADES.forEach((u, i) => {
    if (!(s.upgrades[i]! > 0)) return;
    if (building !== undefined ? "building" in u.target && u.target.building === building : "tap" in u.target) m *= u.mult;
  });
  return m;
}

/** Ore per second from buildings (a surge event doubles it while it lasts). */
export function ratePerSecond(s: ColonyState): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) {
    const b = BUILDINGS[i]!;
    r += (s.counts[i] ?? 0) * b.rate * upgradeMultiplier(s, b.id);
  }
  const surge = s.event?.kind === "surge" ? TUNING.events.surgeMult : 1;
  return r * launchMultiplier(s.launches) * surge;
}

/** Metal per second: smelters, habitats and drills each make a little. */
export function metalPerSecond(s: ColonyState): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) r += (s.counts[i] ?? 0) * (TUNING.metalPerSecond[BUILDINGS[i]!.id] ?? 0);
  return r;
}

export function tapValue(s: ColonyState): number {
  const base = (TUNING.tapBase * launchMultiplier(s.launches) + ratePerSecond(s) * TUNING.tapRateSeconds) * upgradeMultiplier(s);
  return base * (s.event?.kind === "meteors" ? TUNING.events.meteorTapMult : 1);
}

export function upgradeBought(s: ColonyState, index: number): boolean {
  return (s.upgrades[index] ?? 0) > 0;
}

export function canAffordUpgrade(s: ColonyState, index: number): boolean {
  return !upgradeBought(s, index) && s.metal >= UPGRADES[index]!.cost;
}

/** Buys an upgrade with metal. Returns true on success. */
export function buyUpgrade(s: ColonyState, index: number): boolean {
  if (!canAffordUpgrade(s, index)) return false;
  s.metal -= UPGRADES[index]!.cost;
  s.upgrades[index] = 1;
  return true;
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
  const made = metalPerSecond(s) * seconds;
  s.metal += made;
  s.metalTotal += made;
  return mine(s, ratePerSecond(s) * seconds);
}

/** Minimal random source for events: anything with `next()` in [0, 1). The scene passes a seeded Rng. */
export interface RandomSource {
  next(): number;
}

/**
 * Advances the event clock by `dt` live seconds: counts down to the next event, rolls one when it is due,
 * and ends a running one. Never called for offline time, so being away cannot burn events.
 * Returns the event that just started, if any.
 */
export function stepEvent(s: ColonyState, dt: number, rng: RandomSource): ColonyEvent | null {
  const ev = TUNING.events;
  if (s.event) {
    s.event.left -= dt;
    if (s.event.left <= 0) {
      s.event = null;
      s.nextEvent = ev.gap[0] + rng.next() * (ev.gap[1] - ev.gap[0]);
    }
    return null;
  }
  s.nextEvent -= dt;
  if (s.nextEvent > 0) return null;
  const total = ev.weights.vein + ev.weights.meteors + ev.weights.surge;
  let roll = rng.next() * total;
  const kind: EventKind = (roll -= ev.weights.vein) < 0 ? "vein" : (roll -= ev.weights.meteors) < 0 ? "meteors" : "surge";
  s.event = { kind, left: ev.life[kind], angle: -Math.PI * 0.15 - rng.next() * Math.PI * 0.7 };
  return s.event;
}

/** Ore a vein would pay right now. */
export function veinValue(s: ColonyState): number {
  const base = Math.max(ratePerSecond(s) * TUNING.events.veinSeconds, tapValue(s) * TUNING.events.veinMinTaps);
  return base;
}

/** Taps a vein: pays ore, ends the event. Returns the ore gained (0 if there is no vein). */
export function collectVein(s: ColonyState): number {
  if (s.event?.kind !== "vein") return 0;
  const got = mine(s, veinValue(s));
  s.event = null;
  s.veins++;
  s.nextEvent = TUNING.events.gap[0];
  return got;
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
  // Metal and upgrades are permanent, like the launch bonus. A running event ends with the rock.
  s.event = null;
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
