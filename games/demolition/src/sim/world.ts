import { Box, World, WeldJoint, type Body, type Contact } from "planck";

/**
 * Topple Crew simulation. Units are metres, y-down (gravity +y).
 * A level is blocks welded where they touch; charges throw a radial impulse
 * and welds snap when the force through them passes their material's limit.
 */
export const GROUND_Y = 12.4;
export const DT = 1 / 60;

export type Material = "wood" | "brick" | "steel";

export const MATERIALS: Record<Material, { density: number; friction: number; weldLimit: number }> = {
  wood: { density: 0.6, friction: 0.6, weldLimit: 40 },
  brick: { density: 1.8, friction: 0.8, weldLimit: 110 },
  steel: { density: 3, friction: 0.5, weldLimit: Infinity },
};

export interface BlockSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  m: Material;
}

export interface LevelSpec {
  id: string;
  name: string;
  blocks: BlockSpec[];
  /** Ground zone the debris should land in. */
  target: { x0: number; x1: number };
  /** The cottage that must not be hit. */
  cottage: { x: number; w: number; h: number };
  charges: number;
  /** Share of blocks (by count) that must end up in the target zone to clear the level. */
  goal: number;
}

export const CHARGE = {
  radius: 2.2,
  /** Impulse per kg at the centre (m/s); falls off linearly to the radius edge. */
  power: 9,
  /** Cottage counts as damaged if a block hits it faster than this (m/s). */
  cottageHitSpeed: 1.5,
};

export interface Result {
  onTarget: number;
  total: number;
  cleared: boolean;
  cottageSafe: boolean;
  chargesUsed: number;
  stars: 0 | 1 | 2 | 3;
}

export class Demolition {
  readonly world = new World({ gravity: { x: 0, y: 10 } });
  readonly blocks: Array<{ body: Body; spec: BlockSpec }> = [];
  readonly cottage: Body;
  welds: WeldJoint[] = [];
  cottageHit = false;
  time = 0;
  detonated = false;
  /** Explosions for effects, cleared each step. */
  blasts: Array<{ x: number; y: number }> = [];

  constructor(readonly level: LevelSpec) {
    const ground = this.world.createBody();
    ground.createFixture({ shape: new Box(60, 1, { x: 12.8, y: GROUND_Y + 1 }), friction: 0.9, userData: "ground" });

    for (const spec of level.blocks) {
      const mat = MATERIALS[spec.m];
      const body = this.world.createBody({ type: "dynamic", position: { x: spec.x, y: spec.y }, allowSleep: true });
      body.createFixture({ shape: new Box(spec.w / 2, spec.h / 2), density: mat.density, friction: mat.friction, userData: "block" });
      this.blocks.push({ body, spec });
    }
    // Weld blocks whose edges touch.
    for (let i = 0; i < this.blocks.length; i++) {
      for (let j = i + 1; j < this.blocks.length; j++) {
        const a = this.blocks[i]!.spec;
        const b = this.blocks[j]!.spec;
        const anchor = touching(a, b);
        if (anchor) this.welds.push(this.world.createJoint(new WeldJoint({}, this.blocks[i]!.body, this.blocks[j]!.body, anchor))!);
      }
    }

    const c = level.cottage;
    this.cottage = this.world.createBody({ type: "dynamic", position: { x: c.x, y: GROUND_Y - c.h / 2 } });
    this.cottage.createFixture({ shape: new Box(c.w / 2, c.h / 2), density: 2, friction: 0.9, userData: "cottage" });
    this.world.on("begin-contact", (ct) => this.onContact(ct));
  }

  /** Set off charges at these points (world metres). */
  detonate(charges: Array<{ x: number; y: number }>): void {
    this.detonated = true;
    for (const ch of charges) {
      this.blasts.push(ch);
      for (const { body } of this.blocks) {
        const p = body.getWorldCenter();
        const dx = p.x - ch.x;
        const dy = p.y - ch.y;
        const d = Math.hypot(dx, dy);
        if (d > CHARGE.radius) continue;
        const k = (1 - d / CHARGE.radius) * CHARGE.power * body.getMass();
        const n = d > 1e-3 ? { x: dx / d, y: dy / d } : { x: 0, y: -1 };
        body.applyLinearImpulse({ x: n.x * k, y: n.y * k }, p, true);
      }
    }
  }

  step(): void {
    this.blasts = [];
    this.world.step(DT, 8, 3);
    this.time += DT;
    // Snap welds carrying more force than the weaker material allows. Only
    // after a blast: standing weight alone would otherwise break tall towers.
    if (!this.detonated) return;
    this.welds = this.welds.filter((j) => {
      const limit = Math.min(limitOf(j.getBodyA()), limitOf(j.getBodyB()));
      const f = j.getReactionForce(1 / DT);
      if (Math.hypot(f.x, f.y) > limit * (j.getBodyA().getMass() + j.getBodyB().getMass())) {
        this.world.destroyJoint(j);
        return false;
      }
      return true;
    });
  }

  /** Everything has stopped moving (or enough time has passed). */
  get settled(): boolean {
    if (this.time > 8) return true;
    return this.blocks.every(({ body }) => {
      const v = body.getLinearVelocity();
      return Math.hypot(v.x, v.y) < 0.05 && Math.abs(body.getAngularVelocity()) < 0.05;
    });
  }

  result(chargesUsed: number): Result {
    const { x0, x1 } = this.level.target;
    const onTarget = this.blocks.filter(({ body }) => {
      const p = body.getPosition();
      return p.x >= x0 && p.x <= x1 && p.y > GROUND_Y - 2.2;
    }).length;
    const total = this.blocks.length;
    const cleared = onTarget / total >= this.level.goal;
    const cottageSafe = !this.cottageHit && Math.abs(this.cottage.getAngle()) < 0.2;
    const stars = !cleared ? 0 : 1 + (cottageSafe ? 1 : 0) + (chargesUsed < this.level.charges ? 1 : 0);
    return { onTarget, total, cleared, cottageSafe, chargesUsed, stars: stars as Result["stars"] };
  }

  private onContact(c: Contact): void {
    const a = c.getFixtureA();
    const b = c.getFixtureB();
    const isCottage = a.getUserData() === "cottage" ? b : b.getUserData() === "cottage" ? a : null;
    if (!isCottage || isCottage.getUserData() !== "block") return;
    const v = isCottage.getBody().getLinearVelocity();
    if (Math.hypot(v.x, v.y) > CHARGE.cottageHitSpeed) this.cottageHit = true;
  }
}

function limitOf(b: Body): number {
  for (let f = b.getFixtureList(); f; f = f.getNext()) {
    // Density identifies the material.
    const d = f.getDensity();
    for (const m of Object.values(MATERIALS)) if (Math.abs(m.density - d) < 1e-6) return m.weldLimit;
  }
  return Infinity;
}

/** Contact point if two axis-aligned blocks share an edge (within 2 cm), else null. */
function touching(a: BlockSpec, b: BlockSpec): { x: number; y: number } | null {
  const eps = 0.02;
  const ax0 = a.x - a.w / 2, ax1 = a.x + a.w / 2, ay0 = a.y - a.h / 2, ay1 = a.y + a.h / 2;
  const bx0 = b.x - b.w / 2, bx1 = b.x + b.w / 2, by0 = b.y - b.h / 2, by1 = b.y + b.h / 2;
  const overlapX = Math.min(ax1, bx1) - Math.max(ax0, bx0);
  const overlapY = Math.min(ay1, by1) - Math.max(ay0, by0);
  if (overlapX > eps && (Math.abs(ay1 - by0) < eps || Math.abs(by1 - ay0) < eps)) {
    return { x: (Math.max(ax0, bx0) + Math.min(ax1, bx1)) / 2, y: Math.abs(ay1 - by0) < eps ? ay1 : ay0 };
  }
  if (overlapY > eps && (Math.abs(ax1 - bx0) < eps || Math.abs(bx1 - ax0) < eps)) {
    return { x: Math.abs(ax1 - bx0) < eps ? ax1 : ax0, y: (Math.max(ay0, by0) + Math.min(ay1, by1)) / 2 };
  }
  return null;
}

/** Run a full attempt headlessly: detonate after a short settle, then simulate until still. */
export function simulate(level: LevelSpec, charges: Array<{ x: number; y: number }>): Result {
  const d = new Demolition(level);
  for (let i = 0; i < 20; i++) d.step();
  d.detonate(charges);
  d.time = 0;
  while (!d.settled) d.step();
  return d.result(charges.length);
}
