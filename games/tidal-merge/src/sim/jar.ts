import { Rng } from "@bg/core";
import { PhysicsWorld } from "@bg/physics";
import { Box, Circle, Vec2, type Body } from "planck";

/**
 * Tidal Merge sim (physics plus merge, a Suika-style drop game with one twist). Units are metres, y down.
 *
 * Drop pieces into a jar. Two pieces of the same tier that touch merge into the next tier up.
 * THE TWIST: the floor is a tide. Every drop raises it a little and every merge lowers it, so stacking
 * safely is not an option: you have to keep merging to keep the tide down. The run ends when pieces
 * stay above the line for a couple of seconds.
 */
export const JAR_W = 8;
export const JAR_H = 12;
/** Pieces above this y (metres from the top) for LOSE_TIME seconds end the run. */
export const LINE_Y = 2.2;
export const LOSE_TIME = 2.2;
export const DROP_Y = 0.9;
export const DROP_COOLDOWN = 0.45;
export const STEP = 1 / 60;

/** Radius in metres per tier. The top tier pair vanishes for a big bonus. */
export const RADII = [0.34, 0.48, 0.62, 0.78, 0.96, 1.16, 1.38, 1.6, 1.84, 2.1] as const;
export const TIERS = RADII.length;
export const NAMES = ["Pebble", "Shell", "Bead", "Pearl", "Coral", "Urchin", "Crab", "Turtle", "Whale", "Sun"] as const;

export const TIDE_PER_DROP = 0.16;
export const TIDE_PER_MERGE = 0.55;
export const TIDE_MAX = 6;
const TIDE_SPEED = 2.2;

export interface Piece {
  id: number;
  tier: number;
  body: Body;
  /** Sim time this piece was created, so it is not counted "above the line" while still falling. */
  born: number;
}

export type Event = "drop" | "merge" | "big" | "over";

export interface MergeEvent {
  x: number;
  y: number;
  tier: number;
}

export interface Jar {
  phys: PhysicsWorld;
  rng: Rng;
  floor: Body;
  pieces: Map<number, Piece>;
  nextId: number;
  /** Tier waiting to be dropped, and the one after it. */
  current: number;
  next: number;
  score: number;
  merges: number;
  drops: number;
  /** Merges in the last second, for the combo bonus. */
  combo: number;
  comboTimer: number;
  tideTarget: number;
  tide: number;
  cooldown: number;
  overTimer: number;
  over: boolean;
  /** Merge locations since the last time the scene drained them (for particles). */
  merged: MergeEvent[];
  events: Event[];
  queued: Array<[number, number]>;
}

function dealTier(rng: Rng): number {
  const r = rng.next();
  return r < 0.4 ? 0 : r < 0.7 ? 1 : r < 0.9 ? 2 : 3;
}

export function floorY(tide: number): number {
  return JAR_H - tide;
}

export function newJar(seed: number): Jar {
  const phys = new PhysicsWorld({ allowSleep: true });
  const w = phys.world;
  // Static side walls, tall enough that nothing escapes.
  const walls = w.createBody({ type: "static", position: Vec2(0, 0) });
  walls.createFixture({ shape: new Box(0.5, 40, Vec2(-0.5, JAR_H - 20), 0), friction: 0.2 });
  walls.createFixture({ shape: new Box(0.5, 40, Vec2(JAR_W + 0.5, JAR_H - 20), 0), friction: 0.2 });
  // The tide: a kinematic floor that is moved up and down.
  const floor = w.createBody({ type: "kinematic", position: Vec2(JAR_W / 2, JAR_H + 0.5) });
  floor.createFixture({ shape: new Box(JAR_W / 2 + 1, 0.5), friction: 0.6 });
  const rng = new Rng(seed);
  const jar: Jar = {
    phys,
    rng,
    floor,
    pieces: new Map(),
    nextId: 1,
    current: dealTier(rng),
    next: dealTier(rng),
    score: 0,
    merges: 0,
    drops: 0,
    combo: 0,
    comboTimer: 0,
    tideTarget: 0,
    tide: 0,
    cooldown: 0.3,
    overTimer: 0,
    over: false,
    merged: [],
    events: [],
    queued: [],
  };
  w.on("begin-contact", (c) => {
    const a = c.getFixtureA().getBody().getUserData() as Piece | null;
    const b = c.getFixtureB().getBody().getUserData() as Piece | null;
    if (a && b && a.tier === b.tier) jar.queued.push([a.id, b.id]);
  });
  return jar;
}

function addPiece(j: Jar, tier: number, x: number, y: number, vy = 0): Piece {
  const body = j.phys.world.createBody({ type: "dynamic", position: Vec2(x, y), linearVelocity: Vec2(0, vy) });
  body.createFixture({ shape: new Circle(RADII[tier]!), density: 1, friction: 0.3, restitution: 0.12 });
  const piece: Piece = { id: j.nextId++, tier, body, born: j.phys.time };
  body.setUserData(piece);
  j.pieces.set(piece.id, piece);
  return piece;
}

/** Where a piece of the current tier may be dropped: its centre stays inside the jar. */
export function clampDropX(j: Jar, x: number): number {
  const r = RADII[j.current]!;
  return Math.min(JAR_W - r, Math.max(r, x));
}

export function canDrop(j: Jar): boolean {
  return !j.over && j.cooldown <= 0;
}

/** Drop the current piece at x (metres). Returns false if it is not time yet. */
export function drop(j: Jar, x: number): boolean {
  if (!canDrop(j)) return false;
  addPiece(j, j.current, clampDropX(j, x), DROP_Y, 1);
  j.current = j.next;
  j.next = dealTier(j.rng);
  j.cooldown = DROP_COOLDOWN;
  j.drops++;
  j.tideTarget = Math.min(TIDE_MAX, j.tideTarget + TIDE_PER_DROP);
  j.events.push("drop");
  return true;
}

/** Points for creating a piece of this tier by a merge: it grows fast, so late merges matter. */
export const mergePoints = (tier: number): number => (tier + 1) * (tier + 2);

function processMerges(j: Jar): void {
  const used = new Set<number>();
  for (const [ia, ib] of j.queued) {
    const a = j.pieces.get(ia);
    const b = j.pieces.get(ib);
    if (!a || !b || used.has(ia) || used.has(ib) || a.tier !== b.tier) continue;
    used.add(ia);
    used.add(ib);
    const pa = a.body.getPosition();
    const pb = b.body.getPosition();
    const x = (pa.x + pb.x) / 2;
    const y = (pa.y + pb.y) / 2;
    j.phys.world.destroyBody(a.body);
    j.phys.world.destroyBody(b.body);
    j.pieces.delete(ia);
    j.pieces.delete(ib);
    j.merges++;
    j.combo = j.comboTimer > 0 ? j.combo + 1 : 1;
    j.comboTimer = 1.1;
    if (a.tier === TIERS - 1) {
      // Two suns: both vanish, big bonus, the tide drains.
      j.score += 500 * j.combo;
      j.tideTarget = 0;
      j.events.push("big");
      j.merged.push({ x, y, tier: TIERS - 1 });
    } else {
      const tier = a.tier + 1;
      const piece = addPiece(j, tier, x, y);
      piece.body.setLinearVelocity(Vec2((pa.x - pb.x) * 0.5, -0.5));
      j.score += mergePoints(tier) * j.combo;
      j.merged.push({ x, y, tier });
      j.events.push("merge");
    }
    j.tideTarget = Math.max(0, j.tideTarget - TIDE_PER_MERGE);
  }
  j.queued.length = 0;
}

/** Advance one fixed step. */
export function step(j: Jar): void {
  if (j.over) return;
  j.cooldown = Math.max(0, j.cooldown - STEP);
  j.comboTimer = Math.max(0, j.comboTimer - STEP);
  if (j.comboTimer === 0) j.combo = 0;

  // Move the tide toward its target with a velocity, so planck pushes pieces up with it instead of teleporting through them.
  const err = j.tideTarget - j.tide;
  const v = Math.max(-TIDE_SPEED, Math.min(TIDE_SPEED, err / STEP));
  j.floor.setLinearVelocity(Vec2(0, -v));
  j.phys.step(STEP);
  j.tide += v * STEP;

  processMerges(j);

  // Lose line: a settled piece whose top is above the line.
  let above = false;
  for (const p of j.pieces.values()) {
    if (j.phys.time - p.born < 1.4) continue;
    if (p.body.getPosition().y - RADII[p.tier]! < LINE_Y) above = true;
  }
  j.overTimer = above ? j.overTimer + STEP : Math.max(0, j.overTimer - STEP * 2);
  if (j.overTimer >= LOSE_TIME) {
    j.over = true;
    j.events.push("over");
  }
}

/** Highest point (smallest y) of any settled piece, for the scene's warning glow. */
export function topY(j: Jar): number {
  let top = JAR_H;
  for (const p of j.pieces.values()) top = Math.min(top, p.body.getPosition().y - RADII[p.tier]!);
  return top;
}
