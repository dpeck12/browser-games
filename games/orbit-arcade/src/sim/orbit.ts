import { Rng } from "@bg/core";

/**
 * Ringhop simulation: pure, deterministic, no PixiJS.
 *
 * Everything is on rails. The ship and every hazard live on one of three
 * rings and are described by a ring index and an angle (radians,
 * counter-clockwise positive). The ship's radius eases between rings when it
 * hops, so it can be hit by something on a ring it is crossing.
 */
export const TUNING = {
  /** Ring radii in design pixels, inner to outer. */
  ringRadii: [125, 200, 275] as const,
  /** Ship angular speed, rad/s (counter-clockwise). */
  shipSpeed: 1.5,
  /** Radial speed while hopping between rings, px/s. */
  hopSpeed: 1100,
  /** Seconds a press must last to count as "drop in" rather than "hop out". */
  holdToDrop: 0.25,
  shipRadius: 11,
  debrisRadius: 16,
  cometRadius: 13,
  dustRadius: 13,

  /** Seconds a hazard is shown as a harmless warning before it becomes live. */
  telegraph: 0.75,
  /** Seconds a hazard fades out (harmless) at the end of its life. */
  fadeOut: 0.4,
  debrisSpeed: [0.25, 0.85] as const,
  /** Chance a piece of debris moves against the ship (head-on). */
  debrisHeadOn: 0.7,
  debrisLife: [6, 10] as const,
  /** Comets always move head-on, fast, and are gone after this many radians. */
  cometSpeed: [2.1, 2.9] as const,
  cometTravel: Math.PI * 1.7,
  /** Run time (s) at which comets start to appear, and their share at full difficulty. */
  cometFrom: 12,
  cometShareMax: 0.45,

  /** First hazard: after this many seconds, slow, on a ring the ship isn't on. */
  firstSpawnAt: 1.8,
  /** Seconds between spawns at the start and at full difficulty. */
  spawnGapStart: 1.75,
  spawnGapEnd: 0.9,
  /** Run time (s) at which difficulty is at its maximum. */
  rampTime: 90,
  maxHazardsStart: 3,
  maxHazardsEnd: 6,
  /** Never spawn closer than this (rad) to the ship on the ship's own ring. */
  spawnClearance: 1.2,
  /**
   * Fairness: never spawn where both other rings already have a hazard within
   * this angle (rad), so a spawn alone can't wall off all three rings.
   */
  wallWindow: 0.6,

  dustGap: 2.4,
  dustLife: 7,
  maxDust: 3,

  /** Score: points per second survived and per stardust. */
  pointsPerSecond: 10,
  pointsPerDust: 50,

  /** Invulnerable seconds after "continue". */
  reviveShield: 2,

  /** Satellite: a big, slow blocker you have to hop around. */
  satelliteRadius: 21,
  satelliteSpeed: [0.12, 0.28] as const,
  satelliteLife: [9, 13] as const,
  /**
   * Laser gate: a radial barrier across two rings, leaving the third ring open.
   * It stands still, so the only way through is to be on the open ring.
   */
  gateHalfWidth: 9,
  gateLife: 4.5,
  /** Ship starts this far (rad) before a new gate or hole at the earliest/latest, so it always has time to react. */
  gateAhead: [1.6, 3.0] as const,
  /** Keep this far (rad) either side of a gate clear on its open ring. */
  gateClear: 1.6,
  /** Like wallWindow, but for the wider satellite. */
  satelliteWallWindow: 0.9,
  /** Drift check: how far ahead (s) and how close (rad) three hazards on three rings count as a wall. */
  driftLook: 6,
  driftWindow: 0.45,
  /** A black hole spawns only if no other hazard is within this angle (rad), on any ring. */
  holeClear: 1.3,
  /**
   * Black hole: stands still and is deadly only at its centre. Within `holePullArc` of it (on any ring)
   * the ship moves at `holeSlow` of its normal speed, so hazards behind catch up. The player still
   * chooses the ring; nothing moves the ship for them.
   */
  holeRadius: 11,
  holeLife: 8,
  holePullArc: 0.8,
  holeSlow: 0.55,
  holeAhead: [2.2, 3.6] as const,
  /** Share of new hazards (each, once unlocked) that are satellites, gates and black holes. */
  satelliteShare: 0.12,
  gateShare: 0.13,
  holeShare: 0.08,
} as const;

/**
 * When each new hazard joins a run, as run score thresholds (score = 10 per second
 * plus 50 per stardust). Harder worlds use lower numbers.
 */
export interface WorldRules {
  satelliteAt: number;
  gateAt: number;
  holeAt: number;
}

export const HOME_RULES: WorldRules = { satelliteAt: 400, gateAt: 700, holeAt: 1000 };

export const RING_COUNT = TUNING.ringRadii.length;

export type HazardKind = "debris" | "comet" | "satellite" | "gate" | "hole";

export interface Hazard {
  kind: HazardKind;
  ring: number;
  angle: number;
  /** Angular velocity, rad/s. */
  speed: number;
  /** Seconds since spawn (live once age >= telegraph). */
  age: number;
  /** Total life in seconds, including telegraph and fade. */
  life: number;
}

export interface Dust {
  ring: number;
  angle: number;
  age: number;
}

export type Status = "playing" | "crashed";

export interface OrbitState {
  seed: number;
  /** Which new hazards are unlocked at which score. */
  rules: WorldRules;
  rng: Rng;
  status: Status;
  /** Run time in seconds. */
  time: number;
  /** Ring the ship is on or heading to. */
  ring: number;
  /** Current radius (eases to the ring's radius). */
  radius: number;
  angle: number;
  hazards: Hazard[];
  dust: Dust[];
  dustCollected: number;
  hops: number;
  /** Seconds spent heading for or on each ring (inner, middle, outer). */
  ringTime: number[];
  nextSpawn: number;
  nextDust: number;
  spawned: number;
  shield: number;
  /** What hit the ship, when crashed. */
  cause: HazardKind | null;
}

/**
 * -1 drop in a ring, +1 hop out a ring, 0 nothing. -2 is only produced by
 * TapHold: a hold that followed an on-press hop out, so it nets one ring in.
 */
export type Command = -2 | -1 | 0 | 1;

export function initialState(seed: number, rules: WorldRules = HOME_RULES): OrbitState {
  return {
    seed,
    rules,
    rng: new Rng(seed),
    status: "playing",
    time: 0,
    ring: 0,
    radius: TUNING.ringRadii[0],
    angle: Math.PI / 2,
    hazards: [],
    dust: [],
    dustCollected: 0,
    hops: 0,
    ringTime: [0, 0, 0],
    nextSpawn: TUNING.firstSpawnAt,
    nextDust: 1.2,
    spawned: 0,
    shield: 0,
    cause: null,
  };
}

export function score(s: OrbitState): number {
  return Math.floor(s.time * TUNING.pointsPerSecond) + s.dustCollected * TUNING.pointsPerDust;
}

/** 0 at the start of a run, 1 at full difficulty. */
export function difficulty(time: number): number {
  return Math.min(1, Math.max(0, time / TUNING.rampTime));
}

export function isLive(h: Hazard): boolean {
  return h.age >= TUNING.telegraph && h.age <= h.life - TUNING.fadeOut;
}

export function hazardRadius(kind: HazardKind): number {
  switch (kind) {
    case "comet":
      return TUNING.cometRadius;
    case "satellite":
      return TUNING.satelliteRadius;
    case "hole":
      return TUNING.holeRadius;
    case "gate":
      return TUNING.gateHalfWidth;
    default:
      return TUNING.debrisRadius;
  }
}

/** The two rings a gate blocks: every ring except its open one (`h.ring`). */
export function gateBlockedRings(h: Hazard): number[] {
  return Array.from({ length: RING_COUNT }, (_, r) => r).filter((r) => r !== h.ring);
}

/** Speed multiplier for a ship at `angle` from one hazard: `holeSlow` inside a live black hole's well, else 1. */
export function slowFactor(angle: number, h: Hazard): number {
  if (h.kind !== "hole" || !isLive(h)) return 1;
  return Math.abs(angleDiff(angle, h.angle)) < TUNING.holePullArc ? TUNING.holeSlow : 1;
}

/** The ship's speed multiplier right now: the slowest of all gravity wells it is in. */
export function shipSpeedFactor(angle: number, hazards: readonly Hazard[]): number {
  let f = 1;
  for (const h of hazards) f = Math.min(f, slowFactor(angle, h));
  return f;
}

/** Signed smallest difference a - b, in (-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** True if a ship at (radius, angle) touches a live hazard. */
export function touches(radius: number, angle: number, h: Hazard): boolean {
  if (!isLive(h)) return false;
  if (h.kind === "gate") {
    // A beam across the blocked rings only; the open ring (and the gaps between rings) are clear.
    const reach = TUNING.shipRadius + TUNING.gateHalfWidth;
    return gateBlockedRings(h).some((r) => {
      const ringR = TUNING.ringRadii[r]!;
      const dr = radius - ringR;
      const arc = angleDiff(angle, h.angle) * ringR;
      return Math.abs(dr) < reach && Math.abs(arc) < reach;
    });
  }
  const ringR = TUNING.ringRadii[h.ring]!;
  const reach = TUNING.shipRadius + hazardRadius(h.kind);
  const dr = radius - ringR;
  if (Math.abs(dr) >= reach) return false;
  const arc = angleDiff(angle, h.angle) * ringR;
  return dr * dr + arc * arc < reach * reach;
}

export function stepOrbit(s: OrbitState, cmd: Command, dt: number): void {
  if (s.status !== "playing") return;
  s.time += dt;
  s.ringTime[s.ring]! += dt;
  s.shield = Math.max(0, s.shield - dt);

  // Ship.
  const target = Math.max(0, Math.min(RING_COUNT - 1, s.ring + cmd));
  if (target !== s.ring) {
    s.ring = target;
    s.hops++;
  }
  const goal = TUNING.ringRadii[s.ring]!;
  const move = TUNING.hopSpeed * dt;
  s.radius = Math.abs(goal - s.radius) <= move ? goal : s.radius + Math.sign(goal - s.radius) * move;
  s.angle = wrap(s.angle + TUNING.shipSpeed * shipSpeedFactor(s.angle, s.hazards) * dt);

  // Hazards.
  for (const h of s.hazards) {
    h.age += dt;
    if (h.age >= TUNING.telegraph) h.angle = wrap(h.angle + h.speed * dt);
  }
  s.hazards = s.hazards.filter((h) => h.age < h.life);

  // Stardust.
  for (const d of s.dust) d.age += dt;
  s.dust = s.dust.filter((d) => {
    if (d.age >= TUNING.dustLife) return false;
    const ringR = TUNING.ringRadii[d.ring]!;
    const reach = TUNING.shipRadius + TUNING.dustRadius;
    const dr = s.radius - ringR;
    const arc = angleDiff(s.angle, d.angle) * ringR;
    if (dr * dr + arc * arc < reach * reach) {
      s.dustCollected++;
      return false;
    }
    return true;
  });

  // Spawning.
  if (s.time >= s.nextSpawn) {
    spawnHazard(s);
    const k = difficulty(s.time);
    const gap = lerp(TUNING.spawnGapStart, TUNING.spawnGapEnd, k);
    s.nextSpawn = s.time + gap * s.rng.range(0.8, 1.2);
  }
  if (s.time >= s.nextDust) {
    if (s.dust.length < TUNING.maxDust) {
      s.dust.push({ ring: s.rng.int(0, RING_COUNT - 1), angle: wrap(s.angle + s.rng.range(1.5, 4.5)), age: 0 });
    }
    s.nextDust = s.time + TUNING.dustGap * s.rng.range(0.8, 1.2);
  }

  // Collision.
  if (s.shield <= 0) {
    for (const h of s.hazards) {
      if (touches(s.radius, s.angle, h)) {
        s.status = "crashed";
        s.cause = h.kind;
        return;
      }
    }
  }
}

function spawnHazard(s: OrbitState): void {
  const k = difficulty(s.time);
  const max = Math.round(lerp(TUNING.maxHazardsStart, TUNING.maxHazardsEnd, k));
  if (s.hazards.length >= max) return;
  const rng = s.rng;

  if (s.spawned === 0) {
    // First hazard: slow, head-on, on a ring the ship isn't on, well ahead.
    const ring = (s.ring + 1 + rng.int(0, RING_COUNT - 2)) % RING_COUNT;
    s.hazards.push(makeHazard("debris", ring, wrap(s.angle + Math.PI), -TUNING.debrisSpeed[0], 10));
    s.spawned++;
    return;
  }

  const special = pickSpecial(s);
  if (special) {
    spawnSpecial(s, special);
    return;
  }

  const cometShare = s.time < TUNING.cometFrom ? 0 : TUNING.cometShareMax * Math.min(1, (s.time - TUNING.cometFrom) / (TUNING.rampTime - TUNING.cometFrom) + 0.3);
  const kind: HazardKind = rng.chance(cometShare) ? "comet" : "debris";

  for (let attempt = 0; attempt < 6; attempt++) {
    const ring = rng.int(0, RING_COUNT - 1);
    const angle = wrap(s.angle + rng.range(TUNING.spawnClearance, Math.PI * 2 - TUNING.spawnClearance));
    if (wallsOff(s, ring, angle)) continue;
    let h: Hazard;
    if (kind === "comet") {
      const speed = -rng.range(TUNING.cometSpeed[0], TUNING.cometSpeed[1]);
      const life = TUNING.telegraph + TUNING.cometTravel / -speed + TUNING.fadeOut;
      h = makeHazard("comet", ring, angle, speed, life);
    } else {
      const dir = rng.chance(TUNING.debrisHeadOn) ? -1 : 1;
      const speed = dir * rng.range(TUNING.debrisSpeed[0], TUNING.debrisSpeed[1]);
      h = makeHazard("debris", ring, angle, speed, rng.range(TUNING.debrisLife[0], TUNING.debrisLife[1]));
    }
    // A slow satellite is an anchor that drifting debris can pile onto, so with one on screen also
    // check that this spawn will not drift into a wall with it. (Runs without satellites are unchanged.)
    if (s.hazards.some((x) => x.kind === "satellite") && driftWall(s, h)) continue;
    s.hazards.push(h);
    s.spawned++;
    return;
  }
}

/**
 * Rolls for a satellite, gate or black hole. Draws from the Rng only once
 * something is unlocked, so a run's early spawns are the same as before these
 * hazards existed. At most one gate and one hole are on screen at a time.
 */
function pickSpecial(s: OrbitState): "satellite" | "gate" | "hole" | null {
  const sc = score(s);
  const r = s.rules;
  const gateOn = sc >= r.gateAt && !s.hazards.some((h) => h.kind === "gate");
  const holeOn = sc >= r.holeAt && !s.hazards.some((h) => h.kind === "hole");
  const satOn = sc >= r.satelliteAt;
  if (!gateOn && !holeOn && !satOn) return null;
  const roll = s.rng.next();
  let edge = 0;
  if (satOn && roll < (edge += TUNING.satelliteShare)) return "satellite";
  if (gateOn && roll < (edge += TUNING.gateShare)) return "gate";
  if (holeOn && roll < (edge += TUNING.holeShare)) return "hole";
  return null;
}

function spawnSpecial(s: OrbitState, kind: "satellite" | "gate" | "hole"): void {
  const rng = s.rng;
  for (let attempt = 0; attempt < 6; attempt++) {
    const ring = rng.int(0, RING_COUNT - 1);
    if (kind === "satellite") {
      const angle = wrap(s.angle + rng.range(TUNING.spawnClearance, Math.PI * 2 - TUNING.spawnClearance));
      // Big and slow: only where nothing else is close on any ring, so it never helps build a wall.
      if (crowded(s, angle, TUNING.satelliteWallWindow)) continue;
      const speed = (rng.chance(0.5) ? -1 : 1) * rng.range(TUNING.satelliteSpeed[0], TUNING.satelliteSpeed[1]);
      const sat = makeHazard("satellite", ring, angle, speed, rng.range(TUNING.satelliteLife[0], TUNING.satelliteLife[1]));
      if (driftWall(s, sat)) continue;
      s.hazards.push(sat);
    } else if (kind === "gate") {
      // `ring` is the open ring. Ahead of the ship, so it can reach the opening in time.
      const angle = wrap(s.angle + rng.range(TUNING.gateAhead[0], TUNING.gateAhead[1]));
      // The opening must be clear: nothing on that ring near the gate, or the only way through is blocked.
      if (s.hazards.some((h) => h.ring === ring && Math.abs(angleDiff(h.angle, angle)) < TUNING.gateClear)) continue;
      s.hazards.push(makeHazard("gate", ring, angle, 0, TUNING.telegraph + TUNING.gateLife + TUNING.fadeOut));
    } else {
      const angle = wrap(s.angle + rng.range(TUNING.holeAhead[0], TUNING.holeAhead[1]));
      if (crowded(s, angle, TUNING.holeClear)) continue;
      s.hazards.push(makeHazard("hole", ring, angle, 0, TUNING.telegraph + TUNING.holeLife + TUNING.fadeOut));
    }
    s.spawned++;
    return;
  }
}

/**
 * True if adding `cand` would let the hazards drift into a wall (all three rings covered within
 * `driftWindow` rad of one angle) at any of the next few seconds, judged on straight-line drift.
 */
function driftWall(s: OrbitState, cand: Hazard): boolean {
  const all = [...s.hazards, cand];
  for (let t = 0.5; t <= TUNING.driftLook; t += 0.5) {
    const at = (h: Hazard): number | null => {
      const age = h.age + t;
      if (age >= h.life - TUNING.fadeOut) return null; // gone, or harmless, by then
      // Warning-phase hazards stand still until live.
      const moving = Math.max(0, age - Math.max(h.age, TUNING.telegraph));
      return wrap(h.angle + h.speed * moving);
    };
    for (const a of all) {
      const aa = at(a);
      if (aa === null || a.kind === "gate") continue;
      const rings = new Set<number>([a.ring]);
      for (const b of all) {
        if (b === a || b.kind === "gate") continue;
        const bb = at(b);
        if (bb !== null && Math.abs(angleDiff(bb, aa)) < TUNING.driftWindow) rings.add(b.ring);
      }
      if (rings.size >= RING_COUNT) return true;
    }
  }
  return false;
}

/** True if any live or warning hazard, on any ring, is within `window` rad of `angle`. */
function crowded(s: OrbitState, angle: number, window: number): boolean {
  return s.hazards.some((h) => Math.abs(angleDiff(h.angle, angle)) < window);
}

/** True if a hazard at (ring, angle) would join hazards on every other ring near that angle. */
function wallsOff(s: OrbitState, ring: number, angle: number, window: number = TUNING.wallWindow): boolean {
  // Never fill a laser gate's opening.
  if (s.hazards.some((h) => h.kind === "gate" && h.ring === ring && Math.abs(angleDiff(h.angle, angle)) < TUNING.gateClear)) return true;
  for (let r = 0; r < RING_COUNT; r++) {
    if (r === ring) continue;
    const near = s.hazards.some((h) => h.ring === r && Math.abs(angleDiff(h.angle, angle)) < window);
    if (!near) return false;
  }
  return true;
}

function makeHazard(kind: HazardKind, ring: number, angle: number, speed: number, life: number): Hazard {
  return { kind, ring, angle, speed, age: 0, life };
}

/** "Continue once": clear hazards near the ship and give a short shield. */
export function revive(s: OrbitState): void {
  s.hazards = s.hazards.filter((h) => Math.abs(angleDiff(h.angle, s.angle)) > 1.2);
  s.shield = TUNING.reviveShield;
  s.status = "playing";
  s.cause = null;
}

function wrap(a: number): number {
  const t = Math.PI * 2;
  return ((a % t) + t) % t;
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

/**
 * Turns raw press/hold input into ring commands. A press hops out at once (no
 * waiting for release, which saves ~100 ms of latency). If the press turns into
 * a hold past `holdToDrop`, it drops in instead: one ring in from where the
 * press started, so the on-press hop is undone as part of the drop (-2), or -1
 * if the press could not hop out because the ship was already on the outer ring.
 */
export class TapHold {
  private dropped = false;
  private hoppedOnPress = false;

  /**
   * Call once per frame with the press state, how long it has been held, and
   * the ship's current ring (before this frame's command).
   */
  update(pressed: boolean, held: boolean, _released: boolean, holdTime: number, ring = 0): Command {
    if (pressed) {
      this.dropped = false;
      this.hoppedOnPress = ring < RING_COUNT - 1;
      if (this.hoppedOnPress) return 1;
    }
    if (held && !this.dropped && holdTime >= TUNING.holdToDrop) {
      this.dropped = true;
      return this.hoppedOnPress ? -2 : -1;
    }
    return 0;
  }

  /** Forget the current press (e.g. it was used to close a menu). */
  cancel(): void {
    this.dropped = true;
  }
}
