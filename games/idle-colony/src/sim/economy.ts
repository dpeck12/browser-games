/**
 * Pebble Colony economy. Pure and deterministic: no PixiJS, no clocks. Every
 * function takes the state and a span of seconds, so offline earnings run the
 * exact same code as live play (`advance(state, offlineSeconds)`).
 *
 * The colony is a grid of tiles on the rock. Machines sit on tiles; what a machine makes depends on WHERE it
 * stands: its neighbours (`adj`), power lines from Habitats along its row and column (`line`), and ore veins
 * under it (`veinMult`). See docs/design-docs/idle-colony.md, section 1.3.
 */

export interface BuildingDef {
  id: string;
  name: string;
  /** Cost of the first one, in ore. */
  baseCost: number;
  /** Each one on the grid makes the next of its kind cost this many times more. */
  growth: number;
  /** Ore per second each one mines on a plain tile with no neighbours (before the launch bonus). */
  rate: number;
  /**
   * What one 4-neighbour of each kind adds to (or takes from) this machine's output, as a fraction, in `BUILDINGS` order
   * (0.3 = +30%).
   */
  adj: readonly number[];
  /** Power line: every machine of ANOTHER kind in this machine's row and column gets this fraction more (any distance). */
  line: number;
}

/** Tuning. Everything that affects pacing lives here; pacing tests guard it. */
export const TUNING = {
  /** Ore per tap before the share of production below. */
  tapBase: 1,
  /** Each tap also gives this many seconds' worth of current production. */
  tapRateSeconds: 0.06,
  buildings: [
    { id: "drone", name: "Drone", baseCost: 10, growth: 1.5, rate: 0.4, adj: [0, 0, 0.4, 0], line: 0 },
    { id: "smelter", name: "Smelter", baseCost: 120, growth: 1.55, rate: 3.2, adj: [0.4, 0, 0, 0], line: 0 },
    { id: "habitat", name: "Habitat", baseCost: 1_200, growth: 1.6, rate: 20, adj: [0, 0, 0, 0.4], line: 0.2 },
    { id: "drill", name: "Deep Drill", baseCost: 14_000, growth: 1.6, rate: 224, adj: [0, 0.4, 0, -0.3], line: 0 },
  ] satisfies BuildingDef[],
  grid: {
    /** Board size (columns, rows) by launches done; the last entry is used from then on. */
    sizes: [[5, 4], [6, 4], [6, 5], [7, 5], [8, 5], [8, 6]] as readonly (readonly [number, number])[],
    /** Share of tiles that are ore veins. */
    veinShare: 0.2,
    /** A machine standing on a vein makes this many times as much. */
    veinMult: 2,
    /** A machine never falls below this fraction of its plain output because of bad neighbours. */
    floor: 0.25,
    /** Selling returns this share of the price of the last machine of that kind. */
    refund: 0.5,
    /** Moving a machine costs this share of its kind's current price. */
    moveFee: 0.2,
    /** Seconds the last action can be undone for. */
    undoWindow: 8,
  },
  /**
   * Marks: ore buys a better Mark of a whole machine kind (Drone Mk2, Deep Drill Mk3...), so income keeps growing on a board of
   * fixed size. Mark m (0 is the first) makes every machine of the kind `mult ** m` times as much; going from m to m+1 costs
   * `baseCost * firstCost * growth ** m` of that kind. Marks reset at launch with the machines.
   */
  marks: {
    max: 14,
    /** Each launch lifts the top Mark of every kind by this many. */
    perLaunch: 3,
    mult: 2,
    firstCost: 30,
    growth: 2.2,
  },
  /** Ore in the first rock. Once it is all mined the colony can launch. */
  rockSize: 5_500_000_000,
  /** Each new rock is this many times bigger than the last. */
  rockGrowth: 100,
  /** Permanent production bonus per launch (+100% each). */
  launchBonus: 1,
  /** Offline earnings stop after this long away. */
  offlineCapSeconds: 8 * 60 * 60,
  /**
   * Metal, the second resource: each machine of these kinds also makes metal every second (scaled by its place on the grid
   * like its ore). Ore buys machines; metal buys upgrades. Only the later machines make it, so metal starts with the first Smelter.
   */
  metalPerSecond: { drone: 0, smelter: 0.1, habitat: 0.8, drill: 8 } as Record<string, number>,
  /** Ore events: a random one every so often during live play (never offline). */
  events: {
    /** Seconds between events, min and max. The first comes a little sooner. */
    gap: [55, 110] as const,
    firstGap: 40,
    /** How long each lasts, in seconds. */
    life: { glint: 10, meteors: 12 },
    /** Relative chance of each. */
    weights: { glint: 5, meteors: 3 },
    /** A glint pays this many seconds of production (at least `glintMinTaps` taps' worth). */
    glintSeconds: 30,
    glintMinTaps: 15,
    /** Meteor shower: taps pay this many times as much. */
    meteorTapMult: 4,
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
  glintMult: number;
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
      { id: "hands", name: "Hand mining", desc: "Taps pay 4x", effects: { tapMult: 4 } },
      { id: "auto", name: "Automation", desc: "All buildings make 20% more", effects: { rateMult: 1.2 } },
      { id: "prospect", name: "Prospecting", desc: "Events come twice as often; glints pay triple", effects: { eventGapMult: 0.5, glintMult: 3 } },
    ],
  },
  {
    name: "Expansion",
    cost: 2_500,
    options: [
      { id: "crews", name: "Bulk orders", desc: "Every building costs 25% less", effects: { costMult: { all: 0.75 } } },
      { id: "industry", name: "Heavy industry", desc: "Habitats and Deep Drills make 50% more", effects: { buildingMult: { habitat: 1.5, drill: 1.5 } } },
      { id: "alloys", name: "Alloys", desc: "Metal x3, and upgrades work twice as well", effects: { metalMult: 3, upgradePower: 2 } },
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

const NEUTRAL: DoctrineEffects = { tapMult: 1, rateMult: 1, buildingMult: {}, costMult: {}, metalMult: 1, eventGapMult: 1, glintMult: 1, rockMult: 1, upgradePower: 1, launchBonusAdd: 0 };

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
    out.glintMult *= e.glintMult ?? 1;
    out.rockMult *= e.rockMult ?? 1;
    out.upgradePower *= e.upgradePower ?? 1;
    out.launchBonusAdd += e.launchBonusAdd ?? 0;
    for (const [k, v] of Object.entries(e.buildingMult ?? {})) out.buildingMult[k] = (out.buildingMult[k] ?? 1) * v;
    for (const [k, v] of Object.entries(e.costMult ?? {})) out.costMult[k] = (out.costMult[k] ?? 1) * v;
  });
  return out;
}

// --- the grid ---------------------------------------------------------------

export interface GridDims {
  cols: number;
  rows: number;
}

/** Board size for a colony that has launched `launches` times. */
export function gridDims(launches: number): GridDims {
  const sizes = TUNING.grid.sizes;
  const [cols, rows] = sizes[Math.min(Math.max(0, Math.floor(launches)), sizes.length - 1)]!;
  return { cols, rows };
}

const veinCache = new Map<number, readonly number[]>();

/**
 * The ore-vein tiles of the rock a colony is on: a fixed layout per rock number (the same every time that rock is played),
 * so a player can learn it. Sorted tile indexes (row * cols + col).
 */
export function veinTiles(launches: number): readonly number[] {
  const n = Math.min(Math.max(0, Math.floor(launches)), TUNING.grid.sizes.length + 40);
  const hit = veinCache.get(n);
  if (hit) return hit;
  const { cols, rows } = gridDims(n);
  const total = cols * rows;
  const want = Math.round(total * TUNING.grid.veinShare);
  const tiles = Array.from({ length: total }, (_, i) => i);
  // Seeded Fisher-Yates (a small LCG), so the layout needs no Rng and is stable across builds.
  let seed = 12345 + n * 7919;
  const next = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  const out = tiles.slice(0, want).sort((a, b) => a - b);
  veinCache.set(n, out);
  return out;
}

/**
 * What the grid makes of each machine's place: a multiplier per tile from neighbours, power lines and veins (0 for an empty tile),
 * and their sum per machine kind.
 */
export interface Layout {
  mult: number[];
  sum: number[];
}

/** Layout of a grid: neighbours, power lines and veins. Pure; `grid[i]` is a machine kind index or -1. */
export function computeLayout(grid: readonly number[], dims: GridDims, veins: readonly number[]): Layout {
  const { cols, rows } = dims;
  const isVein = new Set(veins);
  const mult = grid.map(() => 0);
  const sum = BUILDINGS.map(() => 0);
  for (let i = 0; i < grid.length; i++) {
    const k = grid[i]!;
    if (k < 0) continue;
    const r = Math.floor(i / cols);
    const c = i % cols;
    let bonus = 0;
    const adj = BUILDINGS[k]!.adj;
    if (r > 0 && grid[i - cols]! >= 0) bonus += adj[grid[i - cols]!] ?? 0;
    if (r < rows - 1 && grid[i + cols]! >= 0) bonus += adj[grid[i + cols]!] ?? 0;
    if (c > 0 && grid[i - 1]! >= 0) bonus += adj[grid[i - 1]!] ?? 0;
    if (c < cols - 1 && grid[i + 1]! >= 0) bonus += adj[grid[i + 1]!] ?? 0;
    for (let cc = 0; cc < cols; cc++) {
      const j = r * cols + cc;
      if (cc !== c && grid[j]! >= 0 && grid[j] !== k) bonus += BUILDINGS[grid[j]!]!.line;
    }
    for (let rr = 0; rr < rows; rr++) {
      const j = rr * cols + c;
      if (rr !== r && grid[j]! >= 0 && grid[j] !== k) bonus += BUILDINGS[grid[j]!]!.line;
    }
    const m = Math.max(TUNING.grid.floor, 1 + bonus) * (isVein.has(i) ? TUNING.grid.veinMult : 1);
    mult[i] = m;
    sum[k] = (sum[k] ?? 0) + m;
  }
  return { mult, sum };
}

/** The last thing the player did to the grid, so it can be undone for a few seconds. */
export interface UndoEntry {
  /** The grid before the action. */
  grid: number[];
  /** Ore the action added (a sale) or took (a purchase, negative). */
  oreDelta: number;
  /** Seconds left to undo it. */
  left: number;
}

export type EventKind = "glint" | "meteors";

/** A live ore event. A glint is a spot on the board to tap; a meteor shower changes the numbers while it lasts. */
export interface ColonyEvent {
  kind: EventKind;
  /** Seconds left. */
  left: number;
  /** Where a glint sits around the board, as an angle in radians (unused by meteors). */
  angle: number;
}

export interface ColonyState {
  /** Ore in hand. */
  ore: number;
  /** Ore mined from the current rock (it runs out at `rockCapacity`). */
  mined: number;
  /** Machines on the grid, per kind in `BUILDINGS` order. Kept in step with `grid` by every function here. */
  counts: number[];
  /** The board: one entry per tile (row * cols + col), the machine kind index on it or -1. Size from `gridDims(launches)`. */
  grid: number[];
  /** 1 for each machine kind that has stood on the board on this rock (goals use it, so selling the last one does not undo a goal). Not saved: older saves derive it from the board. */
  built: number[];
  /** Mark of each machine kind, in `BUILDINGS` order (0 = Mk1). Reset at launch. */
  mk: number[];
  /** Cached layout of `grid` (not saved). Call `refreshLayout` after changing `grid` by hand. */
  layout: Layout;
  /** The last grid action, undoable for a few seconds. Not saved. */
  undo: UndoEntry | null;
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
  /** Glints tapped, lifetime. */
  glints: number;
  /** The ore event happening now, or null. Not saved. */
  event: ColonyEvent | null;
  /** Seconds until the next event while none is on. Not saved. */
  nextEvent: number;
  /** Ids of achievements earned (see achievements.ts). */
  achievements: string[];
  /** Chosen option per doctrine tier, or -1. Cleared at every launch. */
  doctrine: number[];
}

export function emptyGrid(launches: number): number[] {
  const { cols, rows } = gridDims(launches);
  return Array.from({ length: cols * rows }, () => -1);
}

export function newColony(): ColonyState {
  const grid = emptyGrid(0);
  return {
    ore: 0,
    mined: 0,
    counts: BUILDINGS.map(() => 0),
    grid,
    built: BUILDINGS.map(() => 0),
    mk: BUILDINGS.map(() => 0),
    layout: computeLayout(grid, gridDims(0), veinTiles(0)),
    undo: null,
    launches: 0,
    totalMined: 0,
    taps: 0,
    metal: 0,
    metalTotal: 0,
    upgrades: UPGRADES.map(() => 0),
    glints: 0,
    event: null,
    nextEvent: TUNING.events.firstGap,
    achievements: [],
    doctrine: DOCTRINES.map(() => -1),
  };
}

/** Recounts the machines and rebuilds the cached layout. Every function here that changes `grid` calls it. */
export function refreshLayout(s: ColonyState): void {
  s.counts = BUILDINGS.map(() => 0);
  for (const k of s.grid) if (k >= 0) s.counts[k] = (s.counts[k] ?? 0) + 1;
  s.built = BUILDINGS.map((_, i) => ((s.built?.[i] ?? 0) > 0 || (s.counts[i] ?? 0) > 0 ? 1 : 0));
  s.layout = computeLayout(s.grid, gridDims(s.launches), veinTiles(s.launches));
}

export function dimsOf(s: ColonyState): GridDims {
  return gridDims(s.launches);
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

/** Machines owned on the current rock, all kinds. */
export function machinesOwned(s: ColonyState): number {
  return s.counts.reduce((a, n) => a + n, 0);
}

/** Tiles on the board. */
export function tileCount(s: ColonyState): number {
  return s.grid.length;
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

/** What a kind's Mark multiplies the output of every machine of the kind by. */
export function markFactor(s: ColonyState, index: number): number {
  return TUNING.marks.mult ** (s.mk[index] ?? 0);
}

/** Ore per second one machine of this kind makes on a plain tile (before the launch bonus and its place on the grid), counting Mark, upgrades and doctrine. */
export function buildingOutput(s: ColonyState, index: number): number {
  const b = BUILDINGS[index]!;
  const d = doctrineEffects(s);
  return b.rate * markFactor(s, index) * upgradeMultiplier(s, b.id) * (d.buildingMult[b.id] ?? 1) * d.rateMult;
}

/** Ore per second the colony makes with the machines on `layout` (the grid as it is now unless a what-if layout is given). */
export function rateWith(s: ColonyState, layout: Layout = s.layout): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) r += (layout.sum[i] ?? 0) * buildingOutput(s, i);
  return r * colonyLaunchMultiplier(s);
}

/** Ore per second from buildings, with every machine's place on the grid counted. */
export function ratePerSecond(s: ColonyState): number {
  return rateWith(s);
}

/** Metal per second: smelters, habitats and drills each make some, scaled by where they stand. */
export function metalPerSecond(s: ColonyState): number {
  let r = 0;
  for (let i = 0; i < BUILDINGS.length; i++) r += (s.layout.sum[i] ?? 0) * (TUNING.metalPerSecond[BUILDINGS[i]!.id] ?? 0);
  return r * doctrineEffects(s).metalMult;
}

/** What the machine on a tile makes now, in ore per second (0 for an empty tile). */
export function tileRate(s: ColonyState, tile: number): number {
  const k = s.grid[tile] ?? -1;
  return k < 0 ? 0 : (s.layout.mult[tile] ?? 0) * buildingOutput(s, k) * colonyLaunchMultiplier(s);
}

export function tapValue(s: ColonyState): number {
  const base = (TUNING.tapBase * colonyLaunchMultiplier(s) + ratePerSecond(s) * TUNING.tapRateSeconds) * upgradeMultiplier(s) * doctrineEffects(s).tapMult;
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

function costMultFor(s: ColonyState, index: number): number {
  const d = doctrineEffects(s);
  return (d.costMult[BUILDINGS[index]!.id] ?? 1) * (d.costMult.all ?? 1);
}

/** Ore price of the next machine of this kind (it rises with each one of the kind on the grid). */
export function costOf(s: ColonyState, index: number): number {
  return buildingCost(index, s.counts[index] ?? 0, costMultFor(s, index));
}

/** The top Mark a colony that has launched `launches` times can reach. */
export function markMax(launches: number): number {
  return TUNING.marks.max + TUNING.marks.perLaunch * launches;
}

/** Ore price of the next Mark of a machine kind (null at the top Mark). */
export function markCost(s: ColonyState, index: number): number | null {
  const m = s.mk[index] ?? 0;
  if (!BUILDINGS[index] || m >= markMax(s.launches)) return null;
  return Math.ceil(BUILDINGS[index]!.baseCost * TUNING.marks.firstCost * TUNING.marks.growth ** m * costMultFor(s, index));
}

/** Buys the next Mark of a kind: every machine of the kind makes more. Returns true on success. */
export function buyMark(s: ColonyState, index: number): boolean {
  const cost = markCost(s, index);
  if (cost === null || s.ore < cost) return false;
  s.ore -= cost;
  s.mk[index] = (s.mk[index] ?? 0) + 1;
  return true;
}

/** Ore a sale of the machine on a tile returns: a share of the price of the last machine of its kind bought. */
export function refundAt(s: ColonyState, tile: number): number {
  const k = s.grid[tile] ?? -1;
  const n = s.counts[k] ?? 0;
  return k < 0 || n <= 0 ? 0 : Math.floor(buildingCost(k, n - 1, costMultFor(s, k)) * TUNING.grid.refund);
}

/** Ore a move of the machine on a tile costs. */
export function moveCostAt(s: ColonyState, tile: number): number {
  const k = s.grid[tile] ?? -1;
  const n = s.counts[k] ?? 0;
  return k < 0 || n <= 0 ? 0 : Math.ceil(buildingCost(k, n - 1, costMultFor(s, k)) * TUNING.grid.moveFee);
}

export function canAfford(s: ColonyState, index: number): boolean {
  return s.ore >= costOf(s, index);
}

/**
 * Ore a placement takes: the price of the new machine, less what the machine it replaces would sell for.
 * Null when it is not allowed (no such tile or kind, or the same kind is already there).
 */
export function placeCost(s: ColonyState, kind: number, tile: number): number | null {
  if (!BUILDINGS[kind] || !Number.isInteger(tile) || tile < 0 || tile >= s.grid.length) return null;
  const there = s.grid[tile]!;
  if (there === kind) return null;
  return costOf(s, kind) - (there >= 0 ? refundAt(s, tile) : 0);
}

export function canPlace(s: ColonyState, kind: number, tile: number): boolean {
  const c = placeCost(s, kind, tile);
  return c !== null && s.ore >= c;
}

function remember(s: ColonyState, grid: number[], oreDelta: number): void {
  s.undo = { grid, oreDelta, left: TUNING.grid.undoWindow };
}

/** Puts a new machine on a tile, replacing and selling the one there. Returns true on success. */
export function place(s: ColonyState, kind: number, tile: number): boolean {
  const cost = placeCost(s, kind, tile);
  if (cost === null || s.ore < cost) return false;
  const before = s.grid.slice();
  s.ore -= cost;
  s.grid[tile] = kind;
  refreshLayout(s);
  remember(s, before, -cost);
  return true;
}

/** Index of the first empty tile in reading order, or -1 when the board is full. */
export function firstEmptyTile(s: ColonyState): number {
  return s.grid.indexOf(-1);
}

/** Buys one machine on the first empty tile. Returns true on success (false if short of ore or the board is full). */
export function buy(s: ColonyState, kind: number): boolean {
  const tile = firstEmptyTile(s);
  return tile >= 0 && place(s, kind, tile);
}

/** Sells the machine on a tile for a share of its price. Returns the ore returned (0 if the tile is empty). */
export function sellAt(s: ColonyState, tile: number): number {
  const k = s.grid[tile] ?? -1;
  if (k < 0) return 0;
  const refund = refundAt(s, tile);
  const before = s.grid.slice();
  s.grid[tile] = -1;
  s.ore += refund;
  refreshLayout(s);
  remember(s, before, refund);
  return refund;
}

/** Moves a machine to an empty tile for a fee. Returns true on success. */
export function moveMachine(s: ColonyState, from: number, to: number): boolean {
  const k = s.grid[from] ?? -1;
  if (k < 0 || from === to || (s.grid[to] ?? 0) !== -1) return false;
  const fee = moveCostAt(s, from);
  if (s.ore < fee) return false;
  const before = s.grid.slice();
  s.ore -= fee;
  s.grid[to] = k;
  s.grid[from] = -1;
  refreshLayout(s);
  remember(s, before, -fee);
  return true;
}

/** True while the last grid action can be undone (within `undoWindow` seconds, and the ore it needs is still there). */
export function canUndo(s: ColonyState): boolean {
  return !!s.undo && s.undo.left > 0 && s.ore - s.undo.oreDelta >= 0;
}

/** Undoes the last grid action, giving back the ore it cost or taking back what a sale paid. */
export function undo(s: ColonyState): boolean {
  if (!canUndo(s)) return false;
  const u = s.undo!;
  s.ore -= u.oreDelta;
  s.grid = u.grid.slice();
  s.undo = null;
  refreshLayout(s);
  return true;
}

/** What placing a machine would change, for the tile highlights: its cost, the change in ore per second, and the multiplier its tile would give it. */
export function previewPlace(s: ColonyState, kind: number, tile: number): { cost: number; gain: number; mult: number } | null {
  const cost = placeCost(s, kind, tile);
  if (cost === null) return null;
  const grid = s.grid.slice();
  grid[tile] = kind;
  const after = computeLayout(grid, dimsOf(s), veinTiles(s.launches));
  return { cost, gain: rateWith(s, after) - ratePerSecond(s), mult: after.mult[tile] ?? 0 };
}

/** What the next Mark of a kind would change: its cost and the change in ore per second. */
export function previewMark(s: ColonyState, index: number): { cost: number; gain: number } | null {
  const cost = markCost(s, index);
  if (cost === null) return null;
  const next = { ...s, mk: s.mk.map((m, i) => (i === index ? m + 1 : m)) };
  return { cost, gain: rateWith(next) - ratePerSecond(s) };
}

/** Adds mined ore, limited by what is left in the rock. Returns the amount added. */
export function mine(s: ColonyState, amount: number): number {
  const got = Math.min(Math.max(0, amount), rockLeft(s));
  s.ore += got;
  s.mined += got;
  s.totalMined += got;
  return got;
}

/** One tap. Returns the ore gained (0 once the rock is mined out). */
export function tap(s: ColonyState): number {
  s.taps++;
  return mine(s, tapValue(s));
}

/** Runs the machines for `seconds`. Returns the ore gained. Same code for live and offline time. */
export function advance(s: ColonyState, seconds: number): number {
  if (!(seconds > 0)) return 0;
  const made = metalPerSecond(s) * seconds;
  s.metal += made;
  s.metalTotal += made;
  if (s.undo) s.undo.left -= seconds;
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
  const total = ev.weights.glint + ev.weights.meteors;
  const kind: EventKind = rng.next() * total < ev.weights.glint ? "glint" : "meteors";
  s.event = { kind, left: ev.life[kind], angle: -Math.PI * 0.15 - rng.next() * Math.PI * 0.7 };
  return s.event;
}

/** Ore a glint would pay right now. */
export function glintValue(s: ColonyState): number {
  const base = Math.max(ratePerSecond(s) * TUNING.events.glintSeconds, tapValue(s) * TUNING.events.glintMinTaps);
  return base * doctrineEffects(s).glintMult;
}

/** Taps a glint: pays ore, ends the event. Returns the ore gained (0 if there is no glint). */
export function collectGlint(s: ColonyState): number {
  if (s.event?.kind !== "glint") return 0;
  const got = mine(s, glintValue(s));
  s.event = null;
  s.glints++;
  s.nextEvent = TUNING.events.gap[0] * doctrineEffects(s).eventGapMult;
  return got;
}

export function canLaunch(s: ColonyState): boolean {
  return rockLeft(s) <= 0;
}

/** Launch to a bigger rock: machines and ore reset, the board grows, the launch bonus stays. */
export function launch(s: ColonyState): boolean {
  if (!canLaunch(s)) return false;
  s.launches++;
  s.ore = 0;
  s.mined = 0;
  s.grid = emptyGrid(s.launches);
  s.mk = BUILDINGS.map(() => 0);
  s.built = BUILDINGS.map(() => 0);
  s.undo = null;
  refreshLayout(s);
  // Metal and upgrades are permanent, like the launch bonus. Doctrines are not: each rock gets a fresh choice. A running event ends with the rock.
  s.event = null;
  s.doctrine = DOCTRINES.map(() => -1);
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
