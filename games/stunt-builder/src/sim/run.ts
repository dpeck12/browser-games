import { Chain, World, type Contact } from "planck";
import { Car, type CarInput, type Loadout } from "./car";
import { BASE_Y, terrainPoints, type Course } from "./terrain";

export type RunStatus = "driving" | "crashed" | "flipped" | "stuck" | "finished";

export const RULES = {
  /** Chassis tilt (rad) counted as upside down, and for how long. */
  flipAngle: 2.2,
  flipTimeS: 1.2,
  /** Below this speed (m/s) for this long counts as stuck. */
  stuckSpeed: 0.25,
  stuckTimeS: 4,
};

/**
 * One attempt at a course: terrain, the car, and how the run ends.
 * Rendering-free so tests and level checks can drive it headlessly.
 */
export class Run {
  readonly world = new World({ gravity: { x: 0, y: 10 } });
  readonly points: Array<{ x: number; y: number }>;
  readonly car: Car;
  status: RunStatus = "driving";
  time = 0;
  /** Furthest distance reached (m). */
  best = 0;
  private headHitGround = false;
  private wheelContacts = 0;
  private flipTime = 0;
  private stuckTime = 0;

  constructor(
    readonly course: Course,
    loadout: Loadout,
  ) {
    this.points = terrainPoints(course);
    const ground = this.world.createBody();
    ground.createFixture({ shape: new Chain(this.points, false), friction: 0.9, userData: "ground" });
    this.car = new Car(this.world, loadout, 4, BASE_Y);
    this.world.on("begin-contact", (c) => this.onContact(c, +1));
    this.world.on("end-contact", (c) => this.onContact(c, -1));
  }

  get distance(): number {
    return Math.max(0, Math.min(this.course.length, this.car.position.x));
  }

  /** At least one wheel touching the ground. */
  get grounded(): boolean {
    return this.wheelContacts > 0;
  }

  step(dt: number, input: CarInput): void {
    if (this.status !== "driving") {
      // Keep simulating so the crash plays out, with no driver input.
      this.car.control({ gas: false, brake: false }, this.grounded, dt);
      this.world.step(dt, 8, 3);
      return;
    }
    this.car.control(input, this.grounded, dt);
    this.world.step(dt, 8, 3);
    this.time += dt;
    this.best = Math.max(this.best, this.distance);

    if (this.car.position.x >= this.course.length) {
      this.status = "finished";
    } else if (this.headHitGround) {
      this.status = "crashed";
    } else {
      const tilt = Math.abs(normalizeAngle(this.car.chassis.getAngle()));
      this.flipTime = tilt > RULES.flipAngle ? this.flipTime + dt : 0;
      this.stuckTime = Math.abs(this.car.speed) < RULES.stuckSpeed && !input.brake ? this.stuckTime + dt : 0;
      if (this.flipTime >= RULES.flipTimeS) this.status = "flipped";
      else if (this.stuckTime >= RULES.stuckTimeS) this.status = "stuck";
    }
  }

  private onContact(c: Contact, delta: 1 | -1): void {
    const a = c.getFixtureA().getUserData();
    const b = c.getFixtureB().getUserData();
    if (a !== "ground" && b !== "ground") return;
    const other = a === "ground" ? b : a;
    if (other === "wheel") this.wheelContacts = Math.max(0, this.wheelContacts + delta);
    if (other === "head" && delta === 1) this.headHitGround = true;
  }
}

export function normalizeAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Scrap earned for a run: a payout for finishing plus 1 per 10 m. */
export function scrapFor(run: Run, courseIndex: number): number {
  const distanceScrap = Math.floor(run.best / 10);
  return run.status === "finished" ? 30 + courseIndex * 20 + distanceScrap : distanceScrap;
}
