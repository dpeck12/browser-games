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
    life: { vein: 10, meteors: 12, seam: 15 },
    /** Relative chance of each. */
    weights: { vein: 5, meteors: 3, seam: 3 },
    /** A vein pays this many seconds of production (at least `veinMinTaps` taps' worth). */
    veinSeconds: 30,
    veinMinTaps: 15,
    /** Meteor shower: taps pay this many times as much. Rich seam: all ore and metal are this many times as much while crew is working the seam's line. */
    meteorTapMult: 4,
    seamMult: 3,
  },
  /**
   * Crew: people the colony can put on a machine line. The pool grows with machines owned and with launches.
   * A line with crew makes (and smelts metal) more, with diminishing returns, so spreading and stacking both cost something.
   * Crew that was just moved to a line does nothing for `retool` seconds.
   */
  crew: {
    /** Crew a new colony has. */
    start: 1,
    /** One more crew for every this many machines owned on the current rock... */
    perMachines: 15,
    /** ...up to this many from machines. */
    machineCap: 6,
    /** The pool never exceeds this, launches included. */
    hardCap: 8,
    /** Seconds before newly assigned crew starts working. */
    retool: 4,
    /** Working crew `c` on a line counts as `c ** exponent` (diminishing returns); each line turns that into its own effects. */
    exponent: 0.7,
    /**
     * What a line's crew does, per unit of `c ** exponent`, in `BUILDINGS` order. `ore`: that line makes this much more;
     * `tap`: taps pay this much more; `metal`: all metal comes this much faster; `cost`: every machine costs this much less (never below `costFloor`).
     */
    lines: [
      { ore: 0.1, tap: 0.8 },
      { ore: 0.1, metal: 1.5 },
      { ore: 0.1, cost: 0.12 },
      { ore: 0.15 },
    ] as { ore: number; tap?: number; metal?: number; cost?: number }[],
    costFloor: 0.7,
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

/**
 * Doctrines: three tiers of mutually exclusive choices, bought with metal. Pick one option in a tier and
 * the others in it are closed for this rock. They are cleared at every launch, so each new rock is a
 * fresh decision. Which option is best depends on how the player plays (tapping a lot, or leaving
 * the colony to run, or chasing events), which doctrine tests check with differently-playing bots.
 */
export interface DoctrineEffects {
  /** Multiplies the value of a tap. */
  tapMult: number;
  /** Multiplies all building output. */
  rateMult: number;
  /** Multiplies the output of single buildings, by id. */
  buildingMult: Record<string, number>;
  /** Multiplies the ore price of single buildings, by id (the key "all" applies to every building). */
  costMult: Record<string, number>;
  metalMult: number;
  /** Multiplies the time between ore events (below 1 means more events). */
  eventGapMult: number;
  veinMult: number;
  /** Multiplies the size of the rock. */
  rockMult: number;
  /** Scales how much each flat upgrade adds (2 = a +25% upgrade gives +50%). */
  upgradePower: number;
  /** Extra permanent bonus per launch (added to TUNING.launchBonus). */
  launchBonusAdd: number;
}

export interface DoctrineOption {
  id: string;
  name: string;
  desc: string;
  effects: Partial<DoctrineEffects>;
}

export interface DoctrineTier {
  name: string;
  /** Metal to pick any option in this tier. */
  cost: number;
  options: DoctrineOption[];
}

export const DOCTRINES: readonly DoctrineTier[] = [
  {
    name: "Method",
    cost: 400,
    options: [
      { id: "hands", name: "Hand mining", desc: "Taps pay 2x", effects: { tapMult: 2 } },
      { id: "auto", name: "Automation", desc: "All buildings make 20% more", effects: { rateMult: 1.2 } },
      { id: "prospect", name: "Prospecting", desc: "Events come twice as often; veins pay triple", effects: { eventGapMult: 0.5, veinMult: 3 } },
    ],
  },
  {
    name: "Expansion",
    cost: 2_500,
    options: [
      { id: "crews", name: "Bulk orders", desc: "Every building costs 45% less", effects: { costMult: { all: 0.55 } } },
      { id: "industry", name: "Heavy industry", desc: "Habitats and Deep Drills make 25% more", effects: { buildingMult: { habitat: 1.25, drill: 1.25 } } },
      { id: "alloys", name: "Alloys", desc: "Metal x3, and upgrades work 50% better", effects: { metalMult: 3, upgradePower: 1.5 } },
    ],
  },
  {
    name: "Endgame",
    cost: 12_000,
    options: [
      { id: "overclock", name: "Overclock", desc: "Output +40%, but costs +25%", effects: { rateMult: 1.4, costMult: { all: 1.25 } } },
      { id: "survey", name: "Deep survey", desc: "The rock holds 20% less ore", effects: { rockMult: 0.8 } },
      { id: "relay", name: "Orbital relay", desc: "Launches give a double permanent bonus", effects: { launchBonusAdd: 1 } },
    ],
  },
];

const NEUTRAL: DoctrineEffects = { tapMult: 1, rateMult: 1, buildingMult: {}, costMult: {}, metalMult: 1, eventGapMult: 1, veinMult: 1, rockMult: 1, upgradePower: 1, launchBonusAdd: 0 };

/** The combined effect of the options chosen in `s.doctrine` (-1 = no choice in that tier). */
export function doctrineEffects(s: { doctrine: number[] }): DoctrineEffects {
  const out: DoctrineEffects = { ...NEUTRAL, buildingMult: {}, costMult: {} };
  DOCTRINES.forEach((tier, t) => {
    const e = tier.options[s.doctrine[t] ?? -1]?.effects;
    if (!e) return;
    out.tapMult *= e.tapMult ?? 1;
    out.rateMult *= e.rateMult ?? 1;
    out.metalMult *= e.metalMult ?? 1;
    out.eventGapMult *= e.eventGapMult ?? 1;
    out.veinMult *= e.veinMult ?? 1;
    out.rockMult *= e.rockMult ?? 1;
    out.upgradePower *= e.upgradePower ?? 1;
    out.launchBonusAdd += e.launchBonusAdd ?? 0;
    for (const [k, v] of Object.entries(e.buildingMult ?? {})) out.buildingMult[k] = (out.buildingMult[k] ?? 1) * v;
    for (const [k, v] of Object.entries(e.costMult ?? {})) out.costMult[k] = (out.costMult[k] ?? 1) * v;
  });
  return out;
}

export type EventKind = "vein" | "meteors" | "seam";

/** A live ore event. A vein is a spot on the rock to tap; the others change the numbers while they last. */
export interface ColonyEvent {
  kind: EventKind;
  /** Seconds left. */
  left: number;
  /** Where a vein sits on the rock, as an angle in radians (unused by the other kinds). */
  angle: number;
  /** The machine line a rich seam wants crew on, as an index into `BUILDINGS` (unused by the other kinds). */
  line?: number;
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
  /** Chosen option per doctrine tier, or -1. Cleared at every launch. */
  doctrine: number[];
  /** Crew assigned to each machine line, in `BUILDINGS` order. Cleared at every launch. */
  crew: number[];
  /** How many of that line's crew were assigned recently and are not working yet. Not saved. */
  fresh: number[];
  /** Seconds until that line's fresh crew starts working (0 = none waiting). Not saved. */
  retool: number[];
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
    doctrine: DOCTRINES.map(() => -1),
    crew: BUILDINGS.map(() => 0),
    fresh: BUILDINGS.map(() => 0),
    retool: BUILDINGS.map(() => 0),
  };
}

export function rockCapacity(s: ColonyState): number {
  return TUNING.rockSize * TUNING.rockGrowth ** s.launches * doctrineEffects(s).rockMult;
}

export function rockLeft(s: ColonyState): number {
  return Math.max(0, rockCapacity(s) - s.mined);
}

export function launchMultiplier(launches: number, bonusAdd = 0): number {
  return 1 + (TUNING.launchBonus + bonusAdd) * launches;
}

/** The permanent launch multiplier of a colony, counting an Orbital relay if it was chosen. */
export function colonyLaunchMultiplier(s: ColonyState): number {
  return launchMultiplier(s.launches, doctrineEffects(s).launchBonusAdd);
}

/** Machines owned on the current rock, all lines. */
export function machinesOwned(s: ColonyState): number {
  return s.counts.reduce((a, n) => a + n, 0);
}

/** How many crew the colony has: a start, one per 15 machines (up to 6), one per launch, never more than 8. */
export function crewTotal(s: ColonyState): number {
  const c = TUNING.crew;
  const fromMachines = Math.min(c.machineCap, Math.floor(machinesOwned(s) / c.perMachines));
  return Math.min(c.hardCap, c.start + fromMachines + s.launches);
}

export function crewAssigned(s: ColonyState): number {
  return s.crew.reduce((a, n) => a + n, 0);
}

export function crewFree(s: ColonyState): number {
  return Math.max(0, crewTotal(s) - crewAssigned(s));
}

/** Crew on a line that is working now (assigned crew still retooling does not count). */
export function crewWorking(s: ColonyState, index: number): number {
  return Math.max(0, (s.crew[index] ?? 0) - (s.fresh[index] ?? 0));
}

/** What a line's working crew multiply that line's ore by. */
export function crewMultiplier(s: ColonyState, index: number): number {
  const c = TUNING.crew;
  return 1 + (c.lines[index]?.ore ?? 0) * crewWorking(s, index) ** c.exponent;
}

/** Sum over all lines of one crew effect (`tap`, `metal` or `cost`) times the working crew on that line. */
function crewEffect(s: ColonyState, key: "tap" | "metal" | "cost"): number {
  const c = TUNING.crew;
  let sum = 0;
  for (let i = 0; i < BUILDINGS.length; i++) sum += (c.lines[i]?.[key] ?? 0) * crewWorking(s, i) ** c.exponent;
  return sum;
}

/** Drone crew: how much more a tap pays (1 = no change). */
export function crewTapMultiplier(s: ColonyState): number {
  return 1 + crewEffect(s, "tap");
}

/** Smelter crew: how much more metal comes in (1 = no change). */
export function crewMetalMultiplier(s: ColonyState): number {
  return 1 + crewEffect(s, "metal");
}

/** Habitat crew: what every machine's price is multiplied by (1 = no change, never below the floor). */
export function crewCostMultiplier(s: ColonyState): number {
  return Math.max(TUNING.crew.costFloor, 1 - crewEffect(s, "cost"));
}

/** A live rich seam pays only while crew is working its line: then all ore and metal are multiplied by this (1 = no change). */
export function seamBoost(s: ColonyState): number {
  const ev = s.event;
  return ev?.kind === "seam" && ev.line !== undefined && crewWorking(s, ev.line) > 0 ? TUNING.events.seamMult : 1;
}

/**
 * Moves one crew member onto (`+1`) or off (`-1`) a line. Putting crew on needs a free one and starts the retool wait;
 * taking crew off frees them at once. Returns true if anything changed.
 */
export function assignCrew(s: ColonyState, index: number, delta: 1 | -1): boolean {
  if (index < 0 || index >= BUILDINGS.length) return false;
  if (delta === 1) {
    if (crewFree(s) <= 0) return false;
    s.crew[index] = (s.crew[index] ?? 0) + 1;
    s.fresh[index] = (s.fresh[index] ?? 0) + 1;
    s.retool[index] = TUNING.crew.retool;
    return true;
  }
  if ((s.crew[index] ?? 0) <= 0) return false;
  s.crew[index]!--;
  s.fresh[index] = Math.min(s.fresh[index] ?? 0, s.crew[index]!);
  if (s.fresh[index] === 0) s.retool[index] = 0;
  return true;
}

/** After a load or a change of machines: never more crew assigned than the pool holds (takes from the last lines first). */
export function trimCrew(s: ColonyState): void {
  let over = crewAssigned(s) - crewTotal(s);
  for (let i = BUILDINGS.length - 1; i >= 0 && over > 0; i--) {
    const take = Math.min(over, s.crew[i] ?? 0);
    s.crew[i] = (s.crew[i] ?? 0) - take;
    s.fresh[i] = Math.min(s.fresh[i] ?? 0, s.crew[i]!);
    over -= take;
  }
}

/** Ore per second one building of this kind makes (before the launch bonus), counting upgrades, doctrine and the line's crew (not a seam). */
export function buildingOutput(s: ColonyState, index: number): number {
  const b = BUILDINGS[index]!;
  const d = doctrineEffects(s);
  return b.rate * upgradeMultiplier(s, b.id) * (d.buildingMult[b.id] ?? 1) * d.rateMult * crewMultiplier(s, index);
}

/** Product of the multipliers of the bought upgrades that apply to `building` (or to taps if undefined). */
export function upgradeMultiplier(s: ColonyState, building?: string): number {
  let m = 1;
  UPGRADES.forEach((u, i) => {
    if (!(s.upgrades[i]! > 0)) return;
    if (building !== undefined ? "building" in u.target && u.target.building === building : "tap" in u.target) m *= 1 + (u.mult - 1) * doctrineEffects(s).upgradePower;
  });
  return m;
}

/** Ore per second from buildings (a rich seam doubles it while crew is working its line). */
export function ratePerSecond(s: ColonyState): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) r += (s.counts[i] ?? 0) * buildingOutput(s, i);
  return r * colonyLaunchMultiplier(s) * seamBoost(s);
}

/** Metal per second: smelters, habitats and drills each make a little; Smelter crew and a staffed rich seam count. */
export function metalPerSecond(s: ColonyState): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) r += (s.counts[i] ?? 0) * (TUNING.metalPerSecond[BUILDINGS[i]!.id] ?? 0);
  return r * doctrineEffects(s).metalMult * crewMetalMultiplier(s) * seamBoost(s);
}

export function tapValue(s: ColonyState): number {
  const base = (TUNING.tapBase * colonyLaunchMultiplier(s) + ratePerSecond(s) * TUNING.tapRateSeconds) * upgradeMultiplier(s) * doctrineEffects(s).tapMult * crewTapMultiplier(s);
  return base * (s.event?.kind === "meteors" ? TUNING.events.meteorTapMult : 1);
}

export function upgradeBought(s: ColonyState, index: number): boolean {
  return (s.upgrades[index] ?? 0) > 0;
}

export function canAffordUpgrade(s: ColonyState, index: number): boolean {
  return !upgradeBought(s, index) && s.metal >= UPGRADES[index]!.cost;
}

/** True if the tier is still open (nothing picked in it yet) and the metal covers it. */
export function canChooseDoctrine(s: ColonyState, tier: number, option: number): boolean {
  const t = DOCTRINES[tier];
  return !!t && !!t.options[option] && (s.doctrine[tier] ?? -1) < 0 && s.metal >= t.cost;
}

/** Picks an option in a tier, paying its metal. The other options in that tier are closed until the next launch. */
export function chooseDoctrine(s: ColonyState, tier: number, option: number): boolean {
  if (!canChooseDoctrine(s, tier, option)) return false;
  s.metal -= DOCTRINES[tier]!.cost;
  s.doctrine[tier] = option;
  return true;
}

/** Buys an upgrade with metal. Returns true on success. */
export function buyUpgrade(s: ColonyState, index: number): boolean {
  if (!canAffordUpgrade(s, index)) return false;
  s.metal -= UPGRADES[index]!.cost;
  s.upgrades[index] = 1;
  return true;
}

export function buildingCost(index: number, owned: number, costMult = 1): number {
  const b = BUILDINGS[index]!;
  return Math.ceil(b.baseCost * b.growth ** owned * costMult);
}

export function costOf(s: ColonyState, index: number): number {
  const d = doctrineEffects(s);
  const id = BUILDINGS[index]!.id;
  return buildingCost(index, s.counts[index] ?? 0, (d.costMult[id] ?? 1) * (d.costMult.all ?? 1) * crewCostMultiplier(s));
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

/**
 * Runs buildings for `seconds`. Returns the ore gained. Same code for live and offline time.
 * Runs in pieces so crew that finishes retooling starts working at the right moment.
 */
export function advance(s: ColonyState, seconds: number): number {
  if (!(seconds > 0)) return 0;
  let left = seconds;
  let gained = 0;
  while (left > 0) {
    let dt = left;
    for (const r of s.retool) if (r > 0 && r < dt) dt = r;
    const made = metalPerSecond(s) * dt;
    s.metal += made;
    s.metalTotal += made;
    gained += mine(s, ratePerSecond(s) * dt);
    left -= dt;
    for (let i = 0; i < s.retool.length; i++) {
      const r = s.retool[i] ?? 0;
      if (r <= 0) continue;
      if (r - dt <= 1e-9) {
        s.retool[i] = 0;
        s.fresh[i] = 0;
      } else s.retool[i] = r - dt;
    }
  }
  return gained;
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
  const gapMult = doctrineEffects(s).eventGapMult;
  if (s.event) {
    s.event.left -= dt;
    if (s.event.left <= 0) {
      s.event = null;
      s.nextEvent = (ev.gap[0] + rng.next() * (ev.gap[1] - ev.gap[0])) * gapMult;
    }
    return null;
  }
  s.nextEvent -= dt;
  if (s.nextEvent > 0) return null;
  const total = ev.weights.vein + ev.weights.meteors + ev.weights.seam;
  let roll = rng.next() * total;
  let kind: EventKind = (roll -= ev.weights.vein) < 0 ? "vein" : (roll -= ev.weights.meteors) < 0 ? "meteors" : "seam";
  // A rich seam needs a line to boost: one the colony owns, picked evenly. With no machines yet it is a vein instead.
  const owned = BUILDINGS.map((_, i) => i).filter((i) => (s.counts[i] ?? 0) > 0);
  if (kind === "seam" && owned.length === 0) kind = "vein";
  const line = kind === "seam" ? owned[Math.floor(rng.next() * owned.length)]! : undefined;
  s.event = { kind, left: ev.life[kind], angle: -Math.PI * 0.15 - rng.next() * Math.PI * 0.7, ...(line !== undefined ? { line } : {}) };
  return s.event;
}

/** Ore a vein would pay right now. */
export function veinValue(s: ColonyState): number {
  const base = Math.max(ratePerSecond(s) * TUNING.events.veinSeconds, tapValue(s) * TUNING.events.veinMinTaps);
  return base * doctrineEffects(s).veinMult;
}

/** Taps a vein: pays ore, ends the event. Returns the ore gained (0 if there is no vein). */
export function collectVein(s: ColonyState): number {
  if (s.event?.kind !== "vein") return 0;
  const got = mine(s, veinValue(s));
  s.event = null;
  s.veins++;
  s.nextEvent = TUNING.events.gap[0] * doctrineEffects(s).eventGapMult;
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
  // Metal and upgrades are permanent, like the launch bonus. Doctrines are not: each rock gets a fresh choice. A running event ends with the rock.
  s.event = null;
  s.doctrine = DOCTRINES.map(() => -1);
  // Crew goes back to the pool (it is one bigger: a launch is a crew each); lines start unstaffed on the new rock.
  s.crew = BUILDINGS.map(() => 0);
  s.fresh = BUILDINGS.map(() => 0);
  s.retool = BUILDINGS.map(() => 0);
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
