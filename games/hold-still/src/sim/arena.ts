import { Rng } from "@bg/core";

/**
 * Hold Still sim. No rendering, fixed step, deterministic from a seed.
 *
 * A tiny survivor-like. You steer with one thumb and weapons fire by themselves, BUT ONLY WHILE YOU STAND STILL.
 * Moving keeps you alive; stopping kills things. Every few seconds you must choose between the two, which is the hook.
 * Gems from kills level you up (pick 1 of 3 upgrades). Survive DURATION seconds to win. Coins earned each run buy
 * permanent upgrades (see meta.ts).
 */
export const W = 1280;
export const H = 720;
export const DURATION = 120;
/** When the finale boss arrives, in seconds. It does not have to be killed to win, but it drops a pile of gems. */
export const BOSS_AT = 90;
export const BOSS_HP = 25;
export const BOSS_GEMS = 8;
export const STEP = 1 / 60;

export interface Stats {
  maxHp: number;
  /** Shots per second while standing still. */
  fireRate: number;
  damage: number;
  /** Extra bullets per volley (fan). */
  extraShots: number;
  pierce: number;
  speed: number;
  magnet: number;
  /** Nova ring: 0 = none. Level 1 fires every 9 s, each level shortens it. Works while moving. */
  nova: number;
}

export type UpgradeId = "damage" | "rate" | "shots" | "pierce" | "speed" | "magnet" | "heart" | "nova";

export interface Upgrade {
  id: UpgradeId;
  name: string;
  text: string;
  max: number;
}

export const UPGRADES: readonly Upgrade[] = [
  { id: "damage", name: "Sharper shots", text: "+40% damage", max: 6 },
  { id: "rate", name: "Quick hands", text: "+25% fire rate", max: 6 },
  { id: "shots", name: "Fan of shots", text: "+1 bullet per volley", max: 4 },
  { id: "pierce", name: "Piercing", text: "Shots go through 1 more enemy", max: 3 },
  { id: "speed", name: "Light feet", text: "+12% move speed", max: 5 },
  { id: "magnet", name: "Magnet", text: "Gems fly to you from further away", max: 4 },
  { id: "heart", name: "Heart", text: "+1 max health and heal 1", max: 4 },
  { id: "nova", name: "Nova", text: "A blast around you every few seconds, even while moving", max: 5 },
];

/** Every enemy kind the sim can emit. The scene's look table is keyed by this (see enemies.ts), so a new kind must be styled. */
export const ENEMY_KINDS = ["bat", "brute", "dasher", "boss"] as const;
export type EnemyKind = (typeof ENEMY_KINDS)[number];

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  speed: number;
  r: number;
  /** Seconds this enemy flashes after a hit. */
  hit: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  pierce: number;
  damage: number;
  /** Enemy ids already hit, so a piercing shot damages each once. */
  hitIds: number[];
}

export interface Gem {
  x: number;
  y: number;
}

export interface Player {
  x: number;
  y: number;
  hp: number;
  invuln: number;
  /** Seconds since the player last moved; fires only when it is above STILL_DELAY. */
  still: number;
  cooldown: number;
  novaTimer: number;
}

export type Event = "shoot" | "kill" | "hurt" | "gem" | "levelup" | "nova" | "win" | "dead" | "boss";

export interface State {
  t: number;
  rng: Rng;
  player: Player;
  stats: Stats;
  taken: Partial<Record<UpgradeId, number>>;
  enemies: Enemy[];
  shots: Shot[];
  gems: Gem[];
  xp: number;
  level: number;
  /** Non-empty while the player must choose an upgrade; the sim is paused until `choose`. */
  choices: UpgradeId[];
  kills: number;
  spawnTimer: number;
  nextId: number;
  over: boolean;
  won: boolean;
  events: Event[];
  /** Where enemies died this step, for the scene to burst particles. The scene clears it. */
  deaths: Array<{ x: number; y: number; kind: Enemy["kind"] }>;
  bossSpawned: boolean;
  /** Nova ring animation: seconds since last blast, or -1. */
  novaFlash: number;
}

export const STILL_DELAY = 0.12;
export const PLAYER_R = 16;
export const BASE_STATS: Stats = { maxHp: 4, fireRate: 3, damage: 1, extraShots: 0, pierce: 0, speed: 230, magnet: 70, nova: 0 };

/** Meta bonuses (bought with coins between runs) applied to the starting stats. */
export interface MetaBonus {
  hp: number;
  damage: number;
  speed: number;
  magnet: number;
}

export function startStats(m: MetaBonus = { hp: 0, damage: 0, speed: 0, magnet: 0 }): Stats {
  return {
    ...BASE_STATS,
    maxHp: BASE_STATS.maxHp + m.hp,
    damage: BASE_STATS.damage * (1 + 0.1 * m.damage),
    speed: BASE_STATS.speed * (1 + 0.04 * m.speed),
    magnet: BASE_STATS.magnet + 12 * m.magnet,
  };
}

export function newRun(seed: number, meta?: MetaBonus): State {
  const stats = startStats(meta);
  return {
    t: 0,
    rng: new Rng(seed),
    player: { x: W / 2, y: H / 2, hp: stats.maxHp, invuln: 0, still: 0, cooldown: 0.3, novaTimer: 4 },
    stats,
    taken: {},
    enemies: [],
    shots: [],
    gems: [],
    xp: 0,
    level: 1,
    choices: [],
    kills: 0,
    spawnTimer: 0.8,
    nextId: 1,
    over: false,
    won: false,
    events: [],
    deaths: [],
    bossSpawned: false,
    novaFlash: -1,
  };
}

export const xpNeeded = (level: number): number => 3 + level * 1.5;
export const spawnInterval = (t: number): number => Math.max(0.22, 1.0 - t * 0.0085);
/** Enemies stronger and quicker later in the run. */
export const hpScale = (t: number): number => 1 + t / 60;
export const novaEvery = (level: number): number => Math.max(3.5, 10 - level * 1.3);
export const novaRadius = (level: number): number => 110 + level * 18;

function spawn(s: State): void {
  const side = s.rng.int(0, 3);
  const m = 30;
  const x = side === 0 ? -m : side === 1 ? W + m : s.rng.range(0, W);
  const y = side === 2 ? -m : side === 3 ? H + m : s.rng.range(0, H);
  const roll = s.rng.next();
  const late = Math.min(1, s.t / DURATION);
  const kind: Enemy["kind"] = roll < 0.12 + 0.2 * late ? "brute" : roll < 0.32 + 0.2 * late ? "dasher" : "bat";
  const base = kind === "brute" ? { hp: 6, speed: 52, r: 24 } : kind === "dasher" ? { hp: 1.5, speed: 150, r: 13 } : { hp: 2, speed: 85, r: 15 };
  s.enemies.push({ id: s.nextId++, kind, x, y, hp: base.hp * hpScale(s.t), speed: base.speed * (1 + 0.25 * late), r: base.r, hit: 0 });
}

/** Three distinct upgrades the player has not maxed out (fewer if few are left). */
export function rollChoices(s: State): UpgradeId[] {
  const pool = UPGRADES.filter((u) => (s.taken[u.id] ?? 0) < u.max).map((u) => u.id);
  const out: UpgradeId[] = [];
  while (out.length < 3 && pool.length > 0) out.push(pool.splice(s.rng.int(0, pool.length - 1), 1)[0]!);
  return out;
}

export function choose(s: State, id: UpgradeId): boolean {
  if (!s.choices.includes(id)) return false;
  s.taken[id] = (s.taken[id] ?? 0) + 1;
  const st = s.stats;
  switch (id) {
    case "damage": st.damage *= 1.4; break;
    case "rate": st.fireRate *= 1.25; break;
    case "shots": st.extraShots += 1; break;
    case "pierce": st.pierce += 1; break;
    case "speed": st.speed *= 1.12; break;
    case "magnet": st.magnet += 45; break;
    case "heart": st.maxHp += 1; s.player.hp = Math.min(st.maxHp, s.player.hp + 1); break;
    case "nova": st.nova += 1; break;
  }
  s.choices = [];
  return true;
}

const dist2 = (ax: number, ay: number, bx: number, by: number): number => (ax - bx) ** 2 + (ay - by) ** 2;

function nearest(s: State, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bd = range * range;
  for (const e of s.enemies) {
    const d = dist2(e.x, e.y, s.player.x, s.player.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

function spawnBoss(s: State): void {
  // Enters from the side farthest from the player. No random draws, so the rest of the run is the same with or without it.
  const m = 60;
  const x = s.player.x < W / 2 ? W + m : -m;
  const y = H / 2;
  s.enemies.push({ id: s.nextId++, kind: "boss", x, y, hp: BOSS_HP, speed: 32, r: 38, hit: 0 });
  s.bossSpawned = true;
  s.events.push("boss");
}

function killEnemy(s: State, e: Enemy): void {
  s.kills++;
  s.deaths.push({ x: e.x, y: e.y, kind: e.kind });
  if (e.kind === "boss") for (let i = 0; i < BOSS_GEMS; i++) s.gems.push({ x: e.x + Math.cos(i * 2.4) * 8 * Math.sqrt(i + 1) * 1.4, y: e.y + Math.sin(i * 2.4) * 8 * Math.sqrt(i + 1) * 1.4 });
  else s.gems.push({ x: e.x, y: e.y });
  s.events.push("kill");
}

/**
 * Advance one fixed step. (mx, my) is the move direction, each in [-1, 1] (length is clamped to 1).
 * Does nothing while a level-up choice is pending or the run is over.
 */
export function step(s: State, mx: number, my: number): void {
  if (s.over || s.choices.length > 0) return;
  const dt = STEP;
  s.t += dt;
  const p = s.player;
  const st = s.stats;

  // Move.
  const len = Math.hypot(mx, my);
  const moving = len > 0.05;
  if (moving) {
    const k = Math.min(1, len) / len;
    p.x = Math.min(W - PLAYER_R, Math.max(PLAYER_R, p.x + mx * k * st.speed * dt));
    p.y = Math.min(H - PLAYER_R, Math.max(PLAYER_R, p.y + my * k * st.speed * dt));
    p.still = 0;
  } else p.still += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  s.novaFlash = s.novaFlash >= 0 && s.novaFlash < 0.4 ? s.novaFlash + dt : -1;

  // Fire, only when still.
  p.cooldown -= dt;
  if (p.still >= STILL_DELAY && p.cooldown <= 0) {
    const target = nearest(s, 430);
    if (target) {
      p.cooldown = 1 / st.fireRate;
      const a = Math.atan2(target.y - p.y, target.x - p.x);
      const n = 1 + st.extraShots;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.16;
        s.shots.push({ x: p.x, y: p.y, vx: Math.cos(a + off) * 640, vy: Math.sin(a + off) * 640, life: 0.9, pierce: st.pierce, damage: st.damage, hitIds: [] });
      }
      s.events.push("shoot");
    }
  }

  // Nova: works while moving.
  if (st.nova > 0) {
    p.novaTimer -= dt;
    if (p.novaTimer <= 0) {
      p.novaTimer = novaEvery(st.nova);
      s.novaFlash = 0;
      s.events.push("nova");
      const r2 = novaRadius(st.nova) ** 2;
      for (const e of s.enemies) {
        if (dist2(e.x, e.y, p.x, p.y) <= r2) {
          e.hp -= 2 * st.damage;
          e.hit = 0.12;
        }
      }
    }
  }

  // Shots.
  for (const sh of s.shots) {
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    sh.life -= dt;
    for (const e of s.enemies) {
      if (e.hp <= 0 || sh.life <= 0 || sh.hitIds.includes(e.id)) continue;
      if (dist2(e.x, e.y, sh.x, sh.y) <= (e.r + 5) ** 2) {
        e.hp -= sh.damage;
        e.hit = 0.1;
        sh.hitIds.push(e.id);
        if (sh.pierce-- <= 0) sh.life = 0;
      }
    }
  }
  s.shots = s.shots.filter((sh) => sh.life > 0);

  // Enemies move toward the player; contact hurts.
  for (const e of s.enemies) {
    e.hit = Math.max(0, e.hit - dt);
    const d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    e.x += ((p.x - e.x) / d) * e.speed * dt;
    e.y += ((p.y - e.y) / d) * e.speed * dt;
    if (d < e.r + PLAYER_R - 4 && p.invuln <= 0 && e.hp > 0) {
      p.hp--;
      p.invuln = 0.9;
      s.events.push("hurt");
    }
  }
  for (const e of s.enemies) if (e.hp <= 0) killEnemy(s, e);
  s.enemies = s.enemies.filter((e) => e.hp > 0);

  // Gems.
  const pull = st.magnet ** 2;
  for (const g of s.gems) {
    const d2 = dist2(g.x, g.y, p.x, p.y);
    if (d2 < pull) {
      const d = Math.sqrt(d2) || 1;
      const sp = 480;
      g.x += ((p.x - g.x) / d) * sp * dt;
      g.y += ((p.y - g.y) / d) * sp * dt;
    }
  }
  const before = s.gems.length;
  s.gems = s.gems.filter((g) => dist2(g.x, g.y, p.x, p.y) > 22 ** 2);
  const got = before - s.gems.length;
  if (got > 0) {
    s.xp += got;
    s.events.push("gem");
  }
  // One pick at a time: the sim pauses for the pick, so XP left over (a big gem pile, e.g. the boss) is not lost,
  // it levels the player again on the first step after the choice. Checked every step, not only when a gem is
  // collected. With every upgrade maxed there is nothing to pick, so levels pass straight through.
  while (s.choices.length === 0 && s.xp >= xpNeeded(s.level)) {
    s.xp -= xpNeeded(s.level);
    s.level++;
    s.choices = rollChoices(s);
    if (s.choices.length > 0) s.events.push("levelup");
  }

  // Finale boss.
  if (!s.bossSpawned && s.t >= BOSS_AT) spawnBoss(s);

  // Spawning.
  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = spawnInterval(s.t);
    const burst = s.t > 60 && s.rng.chance(0.25) ? 2 : 1;
    for (let i = 0; i < burst; i++) spawn(s);
  }

  // End.
  if (p.hp <= 0) {
    s.over = true;
    s.events.push("dead");
  } else if (s.t >= DURATION) {
    s.over = true;
    s.won = true;
    s.events.push("win");
  }
}

/** Coins earned by a finished run: a little for time survived, a little per kill, a bonus for winning. */
export function runCoins(s: State): number {
  return Math.floor(s.t / 8) + Math.floor(s.kills / 6) + (s.won ? 15 : 0);
}
