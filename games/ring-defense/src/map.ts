import type { Group, MapDef } from "./sim/battle";

const g = (kind: Group["kind"], count: number, lane: number, at: number, gap: number): Group => ({
  kind,
  count,
  lane,
  at,
  gap,
});

/**
 * The prototype's one map. Lanes in degrees, 0 = right, 90 = down. Waves add
 * a direction or an enemy type at a time so the screen stays readable.
 */
export const MAP: MapDef = {
  id: "crossroads",
  name: "Crossroads",
  lanes: [0, 180, 270, 60, 130, 225],
  waves: [
    // 1: one lane, straight at the starting cannon.
    [g("grunt", 6, 0, 0.5, 1.9)],
    // 2: a second side: the player has to spin.
    [g("grunt", 5, 0, 0.5, 1.8), g("grunt", 4, 1, 6, 1.8)],
    // 3: runners arrive.
    [g("grunt", 6, 2, 0.5, 1.5), g("runner", 6, 0, 5, 0.8)],
    // 4: first brute.
    [g("brute", 2, 1, 0.5, 5), g("grunt", 8, 3, 3, 1.2)],
    // 5: three sides at once, and the first armored enemies.
    [g("runner", 8, 2, 0.5, 0.7), g("grunt", 8, 4, 2, 1.1), g("armored", 2, 0, 8, 2.5)],
    // 6: brutes behind a grunt screen, and the first splitters.
    [g("grunt", 8, 5, 0.5, 1.1), g("brute", 2, 5, 6, 3), g("splitter", 3, 3, 9, 1.6)],
    // 7: pincer.
    [g("runner", 12, 0, 0.5, 0.5), g("runner", 12, 1, 0.5, 0.5), g("brute", 3, 2, 8, 3)],
    // 8: everything, four lanes.
    [g("grunt", 10, 3, 0.5, 0.9), g("brute", 3, 4, 3, 2.8), g("runner", 10, 5, 7, 0.5), g("armored", 2, 1, 12, 2)],
    // 9: brute march.
    [g("brute", 5, 0, 0.5, 2.2), g("brute", 4, 2, 6, 2.5), g("splitter", 3, 1, 10, 1.2)],
    // 10: the siege.
    [
      g("grunt", 12, 2, 0.5, 0.7),
      g("runner", 12, 4, 4, 0.45),
      g("brute", 5, 0, 6, 2),
      g("brute", 3, 3, 12, 2.4),
      g("armored", 3, 5, 16, 1.6),
      g("splitter", 3, 1, 18, 1.4),
    ],
  ],
};

/** Waves in the quick run: the first five, up to the "three sides at once" wave. */
export const QUICK_WAVES = 5;

/**
 * The shorter first run: the same map and seeds, only the first QUICK_WAVES
 * waves, so a win takes about a third of the time. Same `id`, so waves replay
 * exactly as in the full run.
 */
export const MAP_QUICK: MapDef = { ...MAP, name: "Crossroads (quick)", waves: MAP.waves.slice(0, QUICK_WAVES) };

export const mapFor = (quick: boolean): MapDef => (quick ? MAP_QUICK : MAP);

/**
 * The second map. Five lanes at awkward angles, and many waves come from two opposite sides at
 * once (lane 0 against lane 2, lane 1 against lane 3), so the ring cannot just sit between them:
 * the player has to choose which side to cover and when to swing across.
 */
export const MAP_SWITCHBACK: MapDef = {
  id: "switchback",
  name: "Switchback",
  lanes: [10, 100, 190, 280, 145],
  waves: [
    // 1: one side.
    [g("grunt", 7, 0, 0.5, 1.8)],
    // 2: swing across after the first group.
    [g("grunt", 5, 2, 0.5, 1.8), g("grunt", 5, 0, 7, 1.8)],
    // 3: opposite sides together: grunts on one, runners on the other.
    [g("grunt", 6, 1, 0.5, 1.6), g("runner", 6, 3, 2, 0.9)],
    // 4: a brute from one side while grunts come from the other.
    [g("brute", 2, 2, 0.5, 5), g("grunt", 8, 0, 4, 1.2)],
    // 5: a runner stream and two grunt lines.
    [g("runner", 10, 4, 0.5, 0.7), g("grunt", 8, 1, 2, 1.1), g("armored", 3, 3, 6, 2.2)],
    // 6: brutes from opposite sides.
    [g("brute", 2, 0, 0.5, 3), g("brute", 3, 2, 2, 3), g("splitter", 2, 4, 8, 1.4)],
    // 7: two runner streams from opposite sides.
    [g("runner", 16, 1, 0.5, 0.45), g("runner", 16, 3, 0.5, 0.45), g("armored", 5, 4, 9, 1.6)],
    // 8: three lanes in turn, a brute between.
    [g("grunt", 8, 0, 0.5, 0.9), g("grunt", 8, 2, 5, 0.9), g("brute", 3, 1, 4, 3), g("splitter", 1, 4, 11, 1.2)],
    // 9: brute march from both sides.
    [g("brute", 4, 0, 0.5, 2.4), g("brute", 4, 2, 1, 2.4), g("runner", 8, 3, 9, 0.5)],
    // 10: everything.
    [g("grunt", 12, 1, 0.5, 0.7), g("runner", 11, 4, 3, 0.45), g("brute", 3, 0, 5, 2.4), g("brute", 3, 2, 6, 2.4), g("grunt", 8, 3, 14, 0.7)],
    // 11: the long swing.
    [g("brute", 5, 3, 0.5, 2), g("runner", 10, 0, 4, 0.4), g("grunt", 10, 2, 10, 0.6), g("brute", 5, 4, 14, 2)],
    // 12: the siege, from every side.
    [
      g("grunt", 12, 0, 0.5, 0.6),
      g("grunt", 12, 2, 1, 0.6),
      g("runner", 12, 1, 5, 0.4),
      g("brute", 4, 3, 7, 2),
      g("brute", 5, 4, 12, 2),
      g("runner", 8, 0, 16, 0.4),
    ],
  ],
};

/** Lanes the endless map uses: six, spread round the keep. */
const ENDLESS_LANES = [0, 60, 120, 180, 240, 300];

/** A small seeded generator, so a given wave of the endless mode is the same every time it is played. */
function lcg(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Threat each enemy adds, so a wave's "budget" can be split into counts: its hit points over 16, so the total HP of a wave follows the budget however the mix falls (#146). */
const POINTS: Record<Group["kind"], number> = { grunt: 2, runner: 0.94, brute: 7.5, armored: 3.1, splitter: 2.5 };

/**
 * Wave `i` (0-based) of the endless mode, made from its index alone. The budget grows every wave, new
 * enemy types and more groups join as it does, and gaps between enemies shrink, so each wave is
 * a little more than the one before and the mix keeps changing. The first waves match the early
 * waves of the other maps: one group, slow grunts.
 */
export function endlessWave(i: number, seed = 0): Group[] {
  const rand = lcg(0x9e3779b1 ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(seed, 0x27d4eb2f));
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
  const budget = 14 + i * 10;
  const groups = Math.min(5, 1 + Math.floor((i + 1) / 2.5));
  const out: Group[] = [];
  const used: number[] = [];
  for (let k = 0; k < groups; k++) {
    // Enemy mix: runners from wave 2, brutes from wave 4, brutes more common as it goes on.
    const kinds: Group["kind"][] = ["grunt"];
    if (i >= 1) kinds.push("runner", "grunt");
    if (i >= 3) kinds.push("brute", "splitter");
    if (i >= 5) kinds.push("armored");
    if (i >= 8) kinds.push("brute", "runner", "armored", "splitter");
    const kind = pick(kinds);
    // Prefer a lane no group in this wave uses yet.
    let lane = Math.floor(rand() * ENDLESS_LANES.length);
    for (let t = 0; t < 4 && used.includes(lane); t++) lane = Math.floor(rand() * ENDLESS_LANES.length);
    used.push(lane);
    const count = Math.max(2, Math.round(budget / groups / POINTS[kind]));
    const gap = kind === "grunt" ? Math.max(0.45, 1.5 - i * 0.04) : kind === "runner" ? Math.max(0.3, 0.8 - i * 0.02) : kind === "splitter" ? Math.max(0.8, 1.6 - i * 0.03) : Math.max(1.4, 3 - i * 0.06);
    const at = k === 0 ? 0.5 : 2 + rand() * 12;
    out.push(g(kind, count, lane, Math.round(at * 10) / 10, Math.round(gap * 100) / 100));
  }
  return out;
}

/** The endless mode: no last wave, a persistent best wave. */
export const MAP_ENDLESS: MapDef = {
  id: "endless",
  name: "Endless",
  lanes: ENDLESS_LANES,
  waves: [],
  generate: endlessWave,
  // A little gentler than the authored maps' growth, since there is no last wave to reach.
  hpPerWave: 0.14,
};

/**
 * A run's own version of a map, so repeat runs are not identical. Seed 0 is the authored map. Any other
 * seed keeps wave 1 and 2 and the last wave where they are, then: shuffles which lane each group uses
 * (lane 0 stays put, so wave 1 still comes at the starting cannon), and swaps some neighbouring pairs of
 * middle waves. Waves keep their contents, so the difficulty curve and the enemies' introduction stay
 * close to the authored order; only where things come from, and sometimes in which order, changes.
 * An endless map instead draws its waves from the seed.
 */
export function variantOf(map: MapDef, seed: number): MapDef {
  if (seed === 0) return map;
  if (map.generate) return { ...map, generate: (i) => endlessWave(i, seed) };
  const rand = lcg(seed ^ 0x51ed270b);
  const n = map.lanes.length;
  // Lane permutation: 0 stays, the rest are shuffled (Fisher-Yates).
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 1; i--) {
    const j = 1 + Math.floor(rand() * i);
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  const waves = map.waves.map((w) => w.map((grp) => ({ ...grp, lane: perm[grp.lane] ?? grp.lane })));
  // Swap neighbouring middle waves (2,3), (4,5), ... never touching waves 0 and 1 or the last.
  for (let i = 2; i + 1 < waves.length - 1; i += 2) {
    if (rand() < 0.5) [waves[i], waves[i + 1]] = [waves[i + 1]!, waves[i]!];
  }
  return { ...map, waves };
}

/**
 * Variant seeds that the look-ahead bot beats with at least 5 keep left (`maps.test.ts` re-proves every
 * one), so a random run is never an unwinnable shuffle. Seed 0 (the authored map) is always allowed.
 * The endless map needs no list: it has no last wave to be unfair about.
 */
export const SAFE_SEEDS: Record<string, readonly number[]> = {
  crossroads: [1, 6, 7, 9, 10, 11, 13, 14, 15],
  switchback: [3, 4, 5, 7, 9, 11, 16, 17, 18, 21, 26, 38],
};

/** A variant seed for a new run on `mapId`, from a number in [0, 1). */
export function pickSeed(mapId: string, random: number): number {
  const list = SAFE_SEEDS[mapId];
  if (!list) return 1 + Math.floor(random * 1_000_000);
  return list[Math.min(list.length - 1, Math.floor(random * list.length))]!;
}

/** Every playable map, in menu order. */
export const MAPS: readonly MapDef[] = [MAP, MAP_SWITCHBACK, MAP_ENDLESS];

/**
 * The map for a run: `quick` only applies to Crossroads (its 5-wave start). An unknown id falls
 * back to Crossroads, so a save from a future version cannot crash the game.
 */
export function mapOf(id: string | undefined, quick = false, seed = 0): MapDef {
  const base = id === "switchback" ? MAP_SWITCHBACK : id === "endless" ? MAP_ENDLESS : mapFor(quick);
  return variantOf(base, seed);
}

/** Key for records: the map id, with "-quick" for the short Crossroads run. */
export function recordKey(map: MapDef, quick: boolean): string {
  return quick && map.id === "crossroads" ? "crossroads-quick" : map.id;
}

/** Best waves needed on Crossroads before the other maps open: a win of the full map. */
export function otherMapsOpen(p: { winsByMap: Record<string, number>; bestWave: number }): boolean {
  return (p.winsByMap["crossroads"] ?? 0) > 0 || p.bestWave >= MAP.waves.length;
}
