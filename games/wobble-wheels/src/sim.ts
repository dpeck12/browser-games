import * as CANNON from "cannon-es";
import { heightAt, type Level } from "./levels";

/** Fixed physics step, seconds. The same step runs in the game and in the bot test. */
export const STEP = 1 / 60;

/** Terrain strip is 4 m wide (5 height columns, 1 m apart), centred on z = 0. */
const WIDTH_OFFSET = -2;
const ENGINE_FORCE = 900;
/** Top speed in m/s. Stops the buggy taking off too fast to land on the next hill. */
const MAX_SPEED = 14;
const AIR_TORQUE = 1500;
/** Air self-righting: spring stiffness and damping, used only when the finger is up. */
const LEVEL_K = 200;
const LEVEL_D = 30;
/** Slows spin in the air, so a wild landing rotation dies down. */
const ANGULAR_DAMPING = 0.4;
/** Seconds upside down before the run counts as a crash. */
const CRASH_AFTER = 0.6;

export interface Input {
  /** Finger held down. On the ground it drives forward; in the air it spins the nose up. */
  held: boolean;
}

export class WobbleSim {
  readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  readonly chassis: CANNON.Body;
  readonly vehicle: CANNON.RaycastVehicle;
  time = 0;
  /** Net rotation in radians (positive = nose up), unwrapped so flips can be counted. */
  rotation = 0;
  flips = 0;
  crashes = 0;
  finished = false;
  private lastAngle = 0;
  private upsideDownFor = 0;
  private crashLatched = false;

  constructor(readonly level: Level) {
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    this.world.defaultContactMaterial.friction = 0.6;

    this.addTerrain();
    this.addWalls();

    this.chassis = new CANNON.Body({
      mass: 150,
      shape: new CANNON.Box(new CANNON.Vec3(1.0, 0.3, 0.6)),
      position: new CANNON.Vec3(0, heightAt(level, 0) + 1.5, 0),
    });
    // Side view: the buggy moves in x and y and spins around z only.
    this.chassis.linearFactor.set(1, 1, 0);
    this.chassis.angularFactor.set(0, 0, 1);
    this.chassis.angularDamping = ANGULAR_DAMPING;
    this.world.addBody(this.chassis);

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassis,
      indexForwardAxis: 0,
      indexRightAxis: 2,
      indexUpAxis: 1,
    });
    const wheel = {
      radius: 0.35,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      axleLocal: new CANNON.Vec3(0, 0, 1),
      suspensionStiffness: 30,
      suspensionRestLength: 0.3,
      frictionSlip: 5,
      dampingRelaxation: 2.3,
      dampingCompression: 4.4,
      maxSuspensionForce: 100000,
      rollInfluence: 0.01,
      maxSuspensionTravel: 0.3,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };
    const mounts: [number, number][] = [
      [-0.7, 0.55],
      [0.7, 0.55],
      [-0.7, -0.55],
      [0.7, -0.55],
    ];
    for (const [x, z] of mounts) {
      this.vehicle.addWheel({ ...wheel, chassisConnectionPointLocal: new CANNON.Vec3(x, -0.1, z) });
    }
    this.vehicle.addToWorld(this.world);
  }

  /** Advance one fixed step. Call with the same Input every frame of the run. */
  step(input: Input): void {
    if (this.finished || this.crashed) return;

    const grounded = this.vehicle.wheelInfos.some((w) => w.isInContact);
    // Rear-wheel drive: wheels 2 and 3 (the back pair).
    const belowTop = this.chassis.velocity.x < MAX_SPEED;
    const drive = input.held && grounded && belowTop ? ENGINE_FORCE : 0;
    this.vehicle.applyEngineForce(drive, 2);
    this.vehicle.applyEngineForce(drive, 3);
    if (!grounded) {
      if (input.held) {
        this.chassis.applyTorque(new CANNON.Vec3(0, 0, AIR_TORQUE));
      } else {
        // Self-righting: with the finger up, the buggy eases back to level for landing.
        const spin = this.chassis.angularVelocity.z;
        this.chassis.applyTorque(new CANNON.Vec3(0, 0, -LEVEL_K * this.angle - LEVEL_D * spin));
      }
    }

    this.world.step(STEP);
    this.time += STEP;
    this.trackRotation();
    this.trackCrash();
    if (this.chassis.position.x >= this.level.length) this.finished = true;
  }

  /** True once the buggy has sat upside down long enough to count as a crash. The run then stops. */
  get crashed(): boolean {
    return this.crashLatched;
  }

  get x(): number {
    return this.chassis.position.x;
  }

  get y(): number {
    return this.chassis.position.y;
  }

  get angle(): number {
    return 2 * Math.atan2(this.chassis.quaternion.z, this.chassis.quaternion.w);
  }

  private trackRotation(): void {
    const a = this.angle;
    let delta = a - this.lastAngle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    this.rotation += delta;
    this.lastAngle = a;
    const full = Math.floor(Math.abs(this.rotation) / (2 * Math.PI));
    this.flips = full;
  }

  private trackCrash(): void {
    // Upside down means the body's up direction points below the horizontal.
    const up = this.chassis.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    if (up.y < -0.2) {
      this.upsideDownFor += STEP;
      if (!this.crashLatched && this.upsideDownFor >= CRASH_AFTER) {
        this.crashLatched = true;
        this.crashes++;
      }
    } else {
      this.upsideDownFor = 0;
    }
  }

  /**
   * Terrain as a chain of thin, rotated boxes, one per metre. Cannon's
   * Heightfield did not collide with a dropped box in a standalone test, so
   * boxes are used instead. The renderer draws the same sampled line.
   */
  private addTerrain(): void {
    const level = this.level;
    const segments = Math.ceil(level.length);
    for (let i = 0; i < segments; i++) {
      const x0 = i;
      const x1 = i + 1;
      const y0 = heightAt(level, x0);
      const y1 = heightAt(level, x1);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      // Centre of the box sits half a thickness below the surface line.
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const cx = mx + 0.5 * Math.sin(angle);
      const cy = my - 0.5 * Math.cos(angle);
      const body = new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(len / 2 + 0.02, 0.5, 2)),
        position: new CANNON.Vec3(cx, cy, WIDTH_OFFSET + 2),
      });
      body.quaternion.setFromEuler(0, 0, angle);
      this.world.addBody(body);
    }
  }

  private addWalls(): void {
    // Invisible end stops just past the strip, so the buggy cannot drive off the sides.
    const wall = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(0.5, 20, 5)) });
    wall.position.set(-1, 20, 0);
    this.world.addBody(wall);
  }
}
