import { Rng, hashSeed } from "@bg/core";

/**
 * Ring Keep simulation. Pure and deterministic: no PixiJS, no Math.random.
 * Step it with `FixedStep` at 60 Hz. Units are design pixels, angles radians,
 * centre of the keep at (0, 0), +y down (screen space).
 */

export type TowerKind = "cannon" | "frost" | "bolt" | "mortar" | "pulse";
export type EnemyKind = "grunt" | "runner" | "brute" | "armored" | "splitter";
export type Phase = "build" | "wave" | "won" | "lost";

/** Tuning. Everything that affects balance or feel lives here. */
export const TUNING = {
  slots: 6,
  keepRadius: 44,
  ringRadius: 112,
  spawnRadius: 380,
  keepHp: 20,
  startGold: 60,
  /** Gold for clearing a wave: base + perWave * waveNumber (1-based). */
  waveBonusBase: 20,
  waveBonusPerWave: 5,
  /** Reward ad: gold granted, once per map. */
  rewardGold: 100,
  /** Largest ring turn per 60 Hz step, so a wild drag can't teleport it. */
  maxTurnPerStep: 0.3,
  /** Keyboard and bot spin speed, radians per second. */
  keySpin: 3.6,
  /** Random spread of an enemy's path around its lane, radians. */
  laneJitter: 0.07,
  slowFactor: 0.45,
  /** Enemy hit points grow by this fraction per wave (wave 1 = base). */
  hpPerWave: 0.26,
  effectLife: 0.22,
  towers: {
    cannon: { cost: 50, damage: 30, reload: 1.1, range: 230, arc: 0.6, splash: 40, slow: 0, chain: 0 },
    frost: { cost: 40, damage: 6, reload: 0.35, range: 210, arc: 0.75, splash: 0, slow: 1.3, chain: 0 },
    bolt: { cost: 70, damage: 16, reload: 0.75, range: 250, arc: 0.5, splash: 0, slow: 0, chain: 3 },
    /** Mortar: long range, a narrow arc and a big blast on a slow reload. Strong against clumps and armour. */
    mortar: { cost: 80, damage: 55, reload: 2.4, range: 340, arc: 0.4, splash: 70, slow: 0, chain: 0 },
    /** Pulse: hits every enemy in its arc and short range at once. Strong against swarms, weak against armour. */
    pulse: { cost: 60, damage: 11, reload: 0.9, range: 165, arc: 1.0, splash: 0, slow: 0, chain: 0 },
  },
  /** Bolt jumps to the next enemy within this distance. */
  chainRange: 80,
  /** Upgrades: up to maxLevel; each level adds damagePerLevel of base damage. */
  upgrade: { maxLevel: 3, costFactor: 0.75, damagePerLevel: 0.5 },
  enemies: {
    grunt: { hp: 32, speed: 36, armor: 0, damage: 1, bounty: 6, radius: 11 },
    runner: { hp: 15, speed: 68, armor: 0, damage: 1, bounty: 4, radius: 8 },
    brute: { hp: 120, speed: 22, armor: 5, damage: 3, bounty: 15, radius: 16 },
    /** Armored: high armour shrugs off weak hits (bolt and pulse barely scratch it). */
    armored: { hp: 50, speed: 28, armor: 6, damage: 2, bounty: 12, radius: 13 },
    /** Splitter: breaks into two runners when it dies, so it must be killed away from the keep. */
    splitter: { hp: 40, speed: 30, armor: 0, damage: 1, bounty: 8, radius: 13 },
  },
  /** What a splitter leaves behind: this many runners, each with this fraction of a runner's hit points. */
  split: { count: 2, hpFraction: 0.5 },
} as const;

export const TOWER_KINDS: readonly TowerKind[] = ["cannon", "frost", "bolt", "mortar", "pulse"];

/** A run of enemies down one lane in a wave. */
export interface Group {
  kind: EnemyKind;
  count: number;
  /** Index into the map's lanes. */
  lane: number;
  /** Seconds from the wave start to the first enemy. */
  at: number;
  /** Seconds between enemies. */
  gap: number;
}

export interface MapDef {
  id: string;
  name: string;
  /** Lane directions in degrees (0 = right, 90 = down). Enemies walk straight in. */
  lanes: number[];
  waves: Group[][];
  /**
   * Endless maps have no fixed waves: this makes wave `i` from its index alone (so a wave replays
   * exactly), and the map is never won, only survived. `waves` is then empty.
   */
  generate?: (waveIndex: number) => Group[];
  /** Enemy hit points grow by this fraction per wave on this map (defaults to TUNING.hpPerWave). */
  hpPerWave?: number;
}

/** The groups of wave `i`: authored, or generated on an endless map. */
export const groupsFor = (map: MapDef, waveIndex: number): Group[] => (map.generate ? map.generate(waveIndex) : map.waves[waveIndex] ?? []);

/** Waves to clear to win, or null on an endless map. */
export const totalWaves = (map: MapDef): number | null => (map.generate ? null : map.waves.length);

export interface Enemy {
  id: number;
  kind: EnemyKind;
  angle: number;
  /** Distance from the keep centre. */
  r: number;
  hp: number;
  maxHp: number;
  /** Seconds of slow left. */
  slow: number;
}

export interface Effect {
  kind: TowerKind | "pop" | "leak";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  age: number;
  /** For "pop" and "leak": which enemy it was, so the view can colour the feedback. */
  enemy?: EnemyKind;
  /** For "pop": the bounty paid. */
  gold?: number;
}

export interface Spawn {
  at: number;
  kind: EnemyKind;
  angle: number;
}

export interface BattleState {
  phase: Phase;
  /** Index of the current wave, or of the next one while building. */
  wave: number;
  gold: number;
  keep: number;
  /** Ring rotation in radians. Slot i faces ring + i * 60 degrees. */
  ring: number;
  towers: (TowerKind | null)[];
  /** Upgrade level per slot (1 = base). Only meaningful where a tower stands. */
  levels: number[];
  cooldowns: number[];
  enemies: Enemy[];
  queue: Spawn[];
  waveTime: number;
  nextId: number;
  effects: Effect[];
  goldSpent: number;
  rewardUsed: boolean;
}

export function initialState(): BattleState {
  const towers: (TowerKind | null)[] = new Array(TUNING.slots).fill(null);
  towers[0] = "cannon";
  return {
    phase: "build",
    wave: 0,
    gold: TUNING.startGold,
    keep: TUNING.keepHp,
    ring: 0,
    towers,
    levels: new Array(TUNING.slots).fill(1),
    cooldowns: new Array(TUNING.slots).fill(0),
    enemies: [],
    queue: [],
    waveTime: 0,
    nextId: 1,
    effects: [],
    goldSpent: 0,
    rewardUsed: false,
  };
}

export const slotAngle = (s: BattleState, slot: number): number => s.ring + (slot * Math.PI * 2) / TUNING.slots;

export function slotPos(s: BattleState, slot: number): { x: number; y: number } {
  const a = slotAngle(s, slot);
  return { x: Math.cos(a) * TUNING.ringRadius, y: Math.sin(a) * TUNING.ringRadius };
}

export function enemyPos(e: Enemy): { x: number; y: number } {
  return { x: Math.cos(e.angle) * e.r, y: Math.sin(e.angle) * e.r };
}

/** Signed smallest difference a - b, in (-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export const waveBonus = (waveIndex: number): number =>
  TUNING.waveBonusBase + TUNING.waveBonusPerWave * (waveIndex + 1);

export function canBuild(s: BattleState, slot: number, kind: TowerKind): boolean {
  return s.phase === "build" && s.towers[slot] === null && s.gold >= TUNING.towers[kind].cost;
}

export function build(s: BattleState, slot: number, kind: TowerKind): boolean {
  if (!canBuild(s, slot, kind)) return false;
  const cost = TUNING.towers[kind].cost;
  s.towers[slot] = kind;
  s.levels[slot] = 1;
  s.gold -= cost;
  s.goldSpent += cost;
  return true;
}

/** Gold to go from the slot's current level to the next. */
export function upgradeCost(s: BattleState, slot: number): number {
  const kind = s.towers[slot];
  if (!kind) return Infinity;
  return Math.round(TUNING.towers[kind].cost * TUNING.upgrade.costFactor * s.levels[slot]!);
}

export function canUpgrade(s: BattleState, slot: number): boolean {
  return (
    s.phase === "build" &&
    s.towers[slot] !== null &&
    s.levels[slot]! < TUNING.upgrade.maxLevel &&
    s.gold >= upgradeCost(s, slot)
  );
}

/** Build-phase label for a slot: "Lv 2 · next 45g", "Lv 3 · max", or "" if no tower stands there. */
export function towerLevelLabel(s: BattleState, slot: number): string {
  if (!s.towers[slot]) return "";
  const level = s.levels[slot]!;
  if (level >= TUNING.upgrade.maxLevel) return `Lv ${level} · max`;
  return `Lv ${level} · next ${upgradeCost(s, slot)}g`;
}

/** Spend gold to raise a tower one level, between waves only. */
export function upgrade(s: BattleState, slot: number): boolean {
  if (!canUpgrade(s, slot)) return false;
  const cost = upgradeCost(s, slot);
  s.levels[slot] = s.levels[slot]! + 1;
  s.gold -= cost;
  s.goldSpent += cost;
  return true;
}

/** Damage multiplier for a tower at this level. */
export const levelDamage = (level: number): number => 1 + (level - 1) * TUNING.upgrade.damagePerLevel;

/** Reward ad: extra gold, once per map, only between waves. */
export function grantReward(s: BattleState): boolean {
  if (s.rewardUsed || s.phase !== "build") return false;
  s.rewardUsed = true;
  s.gold += TUNING.rewardGold;
  return true;
}

/** The spawn list for a wave. Seeded from the map and wave, so it replays exactly. */
export function waveQueue(map: MapDef, waveIndex: number): Spawn[] {
  const rng = new Rng(hashSeed(`${map.id}:${waveIndex}`));
  const out: Spawn[] = [];
  for (const g of groupsFor(map, waveIndex)) {
    const base = ((map.lanes[g.lane] ?? 0) * Math.PI) / 180;
    for (let k = 0; k < g.count; k++) {
      out.push({ at: g.at + k * g.gap, kind: g.kind, angle: base + rng.range(-TUNING.laneJitter, TUNING.laneJitter) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Lanes used by a wave, for the build-phase warning arrows. */
export function waveLanes(map: MapDef, waveIndex: number): { angle: number; kind: EnemyKind; count: number }[] {
  return groupsFor(map, waveIndex).map((g) => ({
    angle: ((map.lanes[g.lane] ?? 0) * Math.PI) / 180,
    kind: g.kind,
    count: g.count,
  }));
}

export function startWave(map: MapDef, s: BattleState): boolean {
  if (s.phase !== "build") return false;
  s.phase = "wave";
  s.waveTime = 0;
  s.queue = waveQueue(map, s.wave);
  s.cooldowns.fill(0);
  return true;
}

/**
 * One fixed step. `turn` is the ring rotation wanted this step (radians,
 * clamped). The ring turns in every phase, so the player can pre-aim while
 * building; everything else only moves during a wave.
 */
export function stepBattle(map: MapDef, s: BattleState, turn: number, dt: number): void {
  if (s.phase === "won" || s.phase === "lost") return;
  s.ring += Math.max(-TUNING.maxTurnPerStep, Math.min(TUNING.maxTurnPerStep, turn));
  if (s.ring > Math.PI * 4 || s.ring < -Math.PI * 4) s.ring = angleDiff(s.ring, 0);

  for (const fx of s.effects) fx.age += dt;
  s.effects = s.effects.filter((fx) => fx.age < TUNING.effectLife);
  if (s.phase !== "wave") return;

  s.waveTime += dt;
  while (s.queue.length > 0 && s.queue[0]!.at <= s.waveTime) {
    const sp = s.queue.shift()!;
    const hp = Math.round(TUNING.enemies[sp.kind].hp * (1 + (map.hpPerWave ?? TUNING.hpPerWave) * s.wave));
    s.enemies.push({ id: s.nextId++, kind: sp.kind, angle: sp.angle, r: TUNING.spawnRadius, hp, maxHp: hp, slow: 0 });
  }

  // Move.
  for (const e of s.enemies) {
    const def = TUNING.enemies[e.kind];
    e.r -= def.speed * (e.slow > 0 ? TUNING.slowFactor : 1) * dt;
    e.slow = Math.max(0, e.slow - dt);
    if (e.r <= TUNING.keepRadius) {
      s.keep -= def.damage;
      e.hp = 0;
      const p = enemyPos(e);
      s.effects.push({ kind: "leak", x1: p.x, y1: p.y, x2: p.x, y2: p.y, age: 0, enemy: e.kind });
      e.r = -1; // marks a leak: no bounty
    }
  }

  // Fire.
  for (let i = 0; i < TUNING.slots; i++) {
    const kind = s.towers[i];
    if (!kind) continue;
    s.cooldowns[i] = Math.max(0, s.cooldowns[i]! - dt);
    if (s.cooldowns[i]! > 0) continue;
    const target = findTarget(s, i);
    if (!target) continue;
    fire(s, i, kind, target);
    s.cooldowns[i] = TUNING.towers[kind].reload;
  }

  // Remove the dead and the leaked. A splitter that is shot down (not one that leaks) leaves runners.
  const alive: Enemy[] = [];
  const born: Enemy[] = [];
  for (const e of s.enemies) {
    if (e.hp > 0) alive.push(e);
    else if (e.r >= 0) {
      const bounty = TUNING.enemies[e.kind].bounty;
      s.gold += bounty;
      const p = enemyPos(e);
      s.effects.push({ kind: "pop", x1: p.x, y1: p.y, x2: p.x, y2: p.y, age: 0, enemy: e.kind, gold: bounty });
      if (e.kind === "splitter") {
        const hp = Math.max(1, Math.round(TUNING.enemies.runner.hp * (1 + (map.hpPerWave ?? TUNING.hpPerWave) * s.wave) * TUNING.split.hpFraction));
        for (let k = 0; k < TUNING.split.count; k++) {
          // Small fixed spread either side of the parent, so the pair does not stack on one point.
          const spread = (k - (TUNING.split.count - 1) / 2) * 0.06;
          born.push({ id: s.nextId++, kind: "runner", angle: e.angle + spread, r: e.r, hp, maxHp: hp, slow: 0 });
        }
      }
    }
  }
  s.enemies = alive.concat(born);

  if (s.keep <= 0) {
    s.keep = 0;
    s.phase = "lost";
  } else if (s.queue.length === 0 && s.enemies.length === 0) {
    s.gold += waveBonus(s.wave);
    s.wave++;
    s.phase = !map.generate && s.wave >= map.waves.length ? "won" : "build";
  }
}

/** True if enemy e is inside the arc and range of the tower in `slot`. */
export function inArc(s: BattleState, slot: number, e: Enemy): boolean {
  const kind = s.towers[slot];
  if (!kind) return false;
  const def = TUNING.towers[kind];
  if (Math.abs(angleDiff(e.angle, slotAngle(s, slot))) > def.arc) return false;
  const t = slotPos(s, slot);
  const p = enemyPos(e);
  return Math.hypot(p.x - t.x, p.y - t.y) <= def.range;
}

/** The enemy in arc closest to the keep. */
function findTarget(s: BattleState, slot: number): Enemy | null {
  let best: Enemy | null = null;
  for (const e of s.enemies) {
    if (e.hp <= 0 || !inArc(s, slot, e)) continue;
    if (!best || e.r < best.r) best = e;
  }
  return best;
}

function hit(e: Enemy, damage: number): void {
  e.hp -= Math.max(1, damage - TUNING.enemies[e.kind].armor);
}

function fire(s: BattleState, slot: number, kind: TowerKind, target: Enemy): void {
  const def = TUNING.towers[kind];
  const damage = def.damage * levelDamage(s.levels[slot]!);
  const from = slotPos(s, slot);
  const tp = enemyPos(target);
  s.effects.push({ kind, x1: from.x, y1: from.y, x2: tp.x, y2: tp.y, age: 0 });
  if (kind === "cannon" || kind === "mortar") {
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const p = enemyPos(e);
      if (e === target || Math.hypot(p.x - tp.x, p.y - tp.y) <= def.splash) hit(e, damage);
    }
  } else if (kind === "pulse") {
    // Everything in the arc and range takes the hit.
    for (const e of s.enemies) if (e.hp > 0 && inArc(s, slot, e)) hit(e, damage);
  } else if (kind === "frost") {
    hit(target, damage);
    target.slow = def.slow;
  } else {
    hit(target, damage);
    const struck = new Set<Enemy>([target]);
    let last = target;
    for (let j = 1; j < def.chain; j++) {
      const lp = enemyPos(last);
      let next: Enemy | null = null;
      let nd: number = TUNING.chainRange;
      for (const e of s.enemies) {
        if (e.hp <= 0 || struck.has(e)) continue;
        const p = enemyPos(e);
        const d = Math.hypot(p.x - lp.x, p.y - lp.y);
        if (d <= nd) {
          nd = d;
          next = e;
        }
      }
      if (!next) break;
      const np = enemyPos(next);
      s.effects.push({ kind, x1: lp.x, y1: lp.y, x2: np.x, y2: np.y, age: 0 });
      hit(next, damage);
      struck.add(next);
      last = next;
    }
  }
}
