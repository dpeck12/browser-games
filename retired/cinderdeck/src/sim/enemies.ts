/** Enemy data, fixed patterns, the 12-fight path and the Heat modifiers. Pure data. */

export type Intent =
  | { k: "atk"; dmg: number; hits?: number }
  | { k: "blk"; n: number }
  /** Gain strength (extra damage on every hit from now on) and block. */
  | { k: "buff"; str: number; block?: number }
  /** Add `n` Ash cards to the player's discard, and hit for `dmg` if given. */
  | { k: "junk"; n: number; dmg?: number }
  /** Give every living enemy `n` block. */
  | { k: "shield"; n: number };

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  zone: 1 | 2 | 3;
  kind: "normal" | "elite" | "boss" | "tutor";
  pattern: readonly Intent[];
  /** Extra patterns that replace the pattern once hp is at or below the threshold. */
  phases?: readonly { below: number; pattern: readonly Intent[] }[];
}

export const ENEMY_LIST: readonly EnemyDef[] = [
  // Zone 1: Cellar.
  { id: "cellar-rat", name: "Cellar Rat", hp: 14, zone: 1, kind: "tutor", pattern: [{ k: "atk", dmg: 5 }] },
  { id: "cinder-rat", name: "Cinder Rat", hp: 17, zone: 1, kind: "normal", pattern: [{ k: "atk", dmg: 7 }] },
  { id: "pit-bat", name: "Pit Bat", hp: 18, zone: 1, kind: "normal", pattern: [{ k: "atk", dmg: 4, hits: 2 }, { k: "blk", n: 4 }] },
  { id: "moss-mold", name: "Moss Mold", hp: 26, zone: 1, kind: "normal", pattern: [{ k: "atk", dmg: 8 }, { k: "blk", n: 6 }] },
  { id: "gnawer", name: "Gnawer", hp: 20, zone: 1, kind: "normal", pattern: [{ k: "atk", dmg: 9 }, { k: "blk", n: 4 }, { k: "atk", dmg: 5 }] },
  { id: "slag-brute", name: "Slag Brute", hp: 46, zone: 1, kind: "elite", pattern: [{ k: "atk", dmg: 10 }, { k: "buff", str: 2, block: 8 }, { k: "atk", dmg: 13 }] },
  // Zone 2: Foundry.
  { id: "slag-imp", name: "Slag Imp", hp: 18, zone: 2, kind: "normal", pattern: [{ k: "atk", dmg: 3, hits: 2 }, { k: "atk", dmg: 4, hits: 2 }] },
  { id: "rust-guard", name: "Rust Guard", hp: 26, zone: 2, kind: "normal", pattern: [{ k: "blk", n: 8 }, { k: "atk", dmg: 10 }] },
  { id: "forge-hound", name: "Forge Hound", hp: 24, zone: 2, kind: "normal", pattern: [{ k: "atk", dmg: 8 }, { k: "atk", dmg: 10 }, { k: "blk", n: 6 }] },
  { id: "ember-cultist", name: "Ember Cultist", hp: 21, zone: 2, kind: "normal", pattern: [{ k: "buff", str: 2 }, { k: "atk", dmg: 6 }, { k: "atk", dmg: 6 }] },
  { id: "clockwork-knight", name: "Clockwork Knight", hp: 56, zone: 2, kind: "elite", pattern: [{ k: "shield", n: 8 }, { k: "atk", dmg: 11 }, { k: "atk", dmg: 6, hits: 2 }] },
  // Zone 3: Belfry.
  { id: "ash-wisp", name: "Ash Wisp", hp: 20, zone: 3, kind: "normal", pattern: [{ k: "junk", n: 1, dmg: 3 }, { k: "atk", dmg: 7 }] },
  { id: "bell-ringer", name: "Bell Ringer", hp: 29, zone: 3, kind: "normal", pattern: [{ k: "atk", dmg: 5, hits: 2 }, { k: "junk", n: 2 }, { k: "blk", n: 8 }] },
  { id: "gargoyle", name: "Gargoyle", hp: 34, zone: 3, kind: "normal", pattern: [{ k: "blk", n: 10 }, { k: "atk", dmg: 14 }] },
  { id: "cinder-priest", name: "Cinder Priest", hp: 27, zone: 3, kind: "normal", pattern: [{ k: "shield", n: 6 }, { k: "atk", dmg: 7 }] },
  {
    id: "ashen-warden",
    name: "The Ashen Warden",
    hp: 90,
    zone: 3,
    kind: "boss",
    pattern: [{ k: "atk", dmg: 10 }, { k: "blk", n: 10 }, { k: "atk", dmg: 6, hits: 2 }],
    phases: [
      { below: 45, pattern: [{ k: "atk", dmg: 14 }, { k: "atk", dmg: 7, hits: 2 }] },
      { below: 18, pattern: [{ k: "atk", dmg: 19 }] },
    ],
  },
];

export const ENEMIES: Readonly<Record<string, EnemyDef>> = Object.fromEntries(ENEMY_LIST.map((e) => [e.id, e]));

export function enemyDef(id: string): EnemyDef {
  const e = ENEMIES[id];
  if (!e) throw new Error(`unknown enemy ${id}`);
  return e;
}

export type ZoneNumber = 1 | 2 | 3;

export const FIGHT_COUNT = 12;
export const ZONE_NAMES: Readonly<Record<ZoneNumber, string>> = { 1: "Cellar", 2: "Foundry", 3: "Belfry" };

export function zoneOf(fightNo: number): ZoneNumber {
  return fightNo <= 4 ? 1 : fightNo <= 8 ? 2 : 3;
}

/** Fights that are followed by a rest. */
export const REST_AFTER: readonly number[] = [4, 8];

export type FightKind = "scripted" | "normal" | "elite" | "boss";

export function fightKind(fightNo: number): FightKind {
  if (fightNo === 1) return "scripted";
  if (fightNo === 4 || fightNo === 8) return "elite";
  if (fightNo === 12) return "boss";
  return "normal";
}

/** Groups of enemy ids for the normal fights, as number of enemies by fight. */
const GROUP_SIZE: Readonly<Record<number, readonly [number, number]>> = {
  2: [1, 2],
  3: [1, 2],
  5: [2, 2],
  6: [2, 3],
  7: [2, 3],
  9: [3, 3],
  10: [2, 3],
  11: [3, 3],
};

/** The enemy ids for a fight. `pick(n)` returns a random integer in [0, n), supplied by the caller so this stays pure. */
export function groupFor(fightNo: number, pick: (n: number) => number): string[] {
  const kind = fightKind(fightNo);
  if (kind === "scripted") return ["cellar-rat"];
  if (kind === "boss") return ["ashen-warden"];
  const zone = zoneOf(fightNo);
  if (kind === "elite") return zone === 1 ? ["slag-brute"] : ["clockwork-knight", ENEMY_LIST.filter((e) => e.zone === 2 && e.kind === "normal")[pick(4)]!.id];
  const pool = ENEMY_LIST.filter((e) => e.zone === zone && e.kind === "normal");
  const [lo, hi] = GROUP_SIZE[fightNo] ?? [1, 2];
  const n = lo + pick(hi - lo + 1);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(pool[pick(pool.length)]!.id);
  return ids;
}

export interface HeatRules {
  hpScale: number;
  eliteExtraIntent: boolean;
  startHp: number;
  skipHeal: number;
  bossThirdPhase: boolean;
}

export const MAX_HEAT = 5;
export const BASE_HP = 60;

/** Heat 0 to 5. Each level stacks on the ones before it. */
export function heatRules(heat: number): HeatRules {
  return {
    hpScale: heat >= 1 ? 1.1 : 1,
    eliteExtraIntent: heat >= 2,
    startHp: heat >= 3 ? 54 : BASE_HP,
    skipHeal: heat >= 4 ? 0 : 6,
    bossThirdPhase: heat >= 5,
  };
}

export const HEAT_TEXT: readonly string[] = [
  "No changes",
  "Enemies have 10% more HP",
  "Elites take an extra action",
  "You start with 54 HP",
  "Skipping a reward no longer heals",
  "The Warden gains a third phase",
];

export const ASH_PER_FIGHT = 3;
export const ASH_PER_ELITE = 6;
export const ASH_PER_BOSS = 15;
export const ASH_WIN_BONUS = 20;
