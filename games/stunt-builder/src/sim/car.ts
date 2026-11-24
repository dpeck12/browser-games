import { Box, Circle, WheelJoint, type Body, type World } from "planck";

/**
 * A junk car built from three part slots. Units are metres, y-down.
 *
 * Wheels hang on WheelJoints (spring suspension along the chassis' vertical
 * axis) with motors on both wheels. The driver's head is a real fixture on
 * the chassis: if it touches the ground, the run ends.
 */
export type Slot = "wheels" | "chassis" | "extra";

export interface Loadout {
  wheels: "standard" | "big";
  chassis: "standard" | "long";
  extra: "none" | "booster";
}

export const STOCK: Loadout = { wheels: "standard", chassis: "standard", extra: "none" };

export interface PartInfo {
  label: string;
  /** Scrap needed to unlock. */
  cost: number;
  blurb: string;
}

export const PARTS: { [S in Slot]: Record<Loadout[S], PartInfo> } = {
  wheels: {
    standard: { label: "Bin-lid wheels", cost: 0, blurb: "They're round. Mostly." },
    big: { label: "Tractor tyres", cost: 40, blurb: "Roll over bumps, grip on climbs." },
  },
  chassis: {
    standard: { label: "Shopping trolley", cost: 0, blurb: "Short and tippy." },
    long: { label: "Old door", cost: 60, blurb: "Longer wheelbase, harder to flip." },
  },
  extra: {
    none: { label: "Nothing", cost: 0, blurb: "Pure, honest junk." },
    booster: { label: "Leaf-blower booster", cost: 100, blurb: "Hold gas for a 3-second shove." },
  },
};

export const CAR = {
  wheelRadius: { standard: 0.42, big: 0.6 },
  wheelFriction: { standard: 1.0, big: 1.25 },
  halfLength: { standard: 1.05, long: 1.45 },
  halfHeight: 0.22,
  chassisDensity: 1.6,
  wheelDensity: 1.0,
  /** Wheel angular speed at full gas (rad/s); positive rolls right in a y-down world. */
  maxWheelSpeed: 30,
  engineTorque: 14,
  brakeTorque: 30,
  suspensionHz: 4.2,
  suspensionDamping: 0.65,
  /** Torque on the chassis from gas/brake while airborne, for tilting mid-jump. */
  airTilt: 5,
  boosterFuelS: 3,
  /** Booster force as a multiple of the car's weight. */
  boosterForce: 0.9,
};

export interface CarInput {
  gas: boolean;
  brake: boolean;
}

export class Car {
  readonly chassis: Body;
  readonly rear: Body;
  readonly front: Body;
  readonly springs: [WheelJoint, WheelJoint];
  readonly wheelRadius: number;
  readonly halfLength: number;
  boosterFuel: number;
  /** True this step if the booster fired (for effects). */
  boosting = false;

  constructor(
    private readonly world: World,
    readonly loadout: Loadout,
    x: number,
    groundY: number,
  ) {
    const r = CAR.wheelRadius[loadout.wheels];
    const hl = CAR.halfLength[loadout.chassis];
    this.wheelRadius = r;
    this.halfLength = hl;
    const axleY = groundY - r;
    const chassisY = axleY - 0.35;

    this.chassis = world.createBody({ type: "dynamic", position: { x, y: chassisY }, angularDamping: 0.4 });
    this.chassis.createFixture({ shape: new Box(hl, CAR.halfHeight), density: CAR.chassisDensity, friction: 0.5, userData: "chassis" });
    // Cabin and driver at the back half of the chassis.
    this.chassis.createFixture({
      shape: new Box(0.35, 0.28, { x: -hl * 0.35, y: -CAR.halfHeight - 0.28 }),
      density: 0.3,
      friction: 0.5,
      userData: "chassis",
    });
    this.chassis.createFixture({
      shape: new Circle({ x: -hl * 0.35, y: -CAR.halfHeight - 0.56 - 0.2 }, 0.2),
      density: 0.2,
      friction: 0.3,
      userData: "head",
    });

    const wheel = (wx: number) => {
      const w = world.createBody({ type: "dynamic", position: { x: wx, y: axleY }, angularDamping: 0.1 });
      w.createFixture({ shape: new Circle(r), density: CAR.wheelDensity, friction: CAR.wheelFriction[loadout.wheels], userData: "wheel" });
      return w;
    };
    const inset = hl * 0.82;
    this.rear = wheel(x - inset);
    this.front = wheel(x + inset);
    const spring = (w: Body) =>
      world.createJoint(
        new WheelJoint(
          {
            enableMotor: true,
            maxMotorTorque: 0,
            motorSpeed: 0,
            frequencyHz: CAR.suspensionHz,
            dampingRatio: CAR.suspensionDamping,
          },
          this.chassis,
          w,
          w.getPosition(),
          { x: 0, y: 1 },
        ),
      )!;
    this.springs = [spring(this.rear), spring(this.front)];
    this.boosterFuel = loadout.extra === "booster" ? CAR.boosterFuelS : 0;
  }

  get position(): { x: number; y: number } {
    return this.chassis.getPosition();
  }

  get speed(): number {
    return this.chassis.getLinearVelocity().x;
  }

  /** Total mass of chassis and wheels. */
  get mass(): number {
    return this.chassis.getMass() + this.rear.getMass() + this.front.getMass();
  }

  control(input: CarInput, grounded: boolean, dt: number): void {
    for (const s of this.springs) {
      if (input.gas) {
        s.setMotorSpeed(CAR.maxWheelSpeed);
        // Traction control: on the ground, power fades as the nose rises past
        // ~25°, so holding gas up a slope wheelies instead of flipping over.
        const noseUp = -Math.atan2(Math.sin(this.chassis.getAngle()), Math.cos(this.chassis.getAngle()));
        const assist = grounded && noseUp > 0.45 ? Math.max(0.15, 1 - (noseUp - 0.45) * 2.5) : 1;
        s.setMaxMotorTorque(CAR.engineTorque * assist);
      } else if (input.brake) {
        s.setMotorSpeed(-CAR.maxWheelSpeed * 0.5);
        s.setMaxMotorTorque(CAR.brakeTorque);
      } else {
        // Coasting: a little rolling resistance.
        s.setMotorSpeed(0);
        s.setMaxMotorTorque(0.6);
      }
    }

    if (!grounded) {
      // Gas pitches the nose up, brake pitches it down (negative = anticlockwise in y-down).
      // Never push further than ~35° each way, so holding gas over a crest can't backflip the car.
      const noseUp = -Math.atan2(Math.sin(this.chassis.getAngle()), Math.cos(this.chassis.getAngle()));
      if (input.gas && noseUp < 0.6) this.chassis.applyTorque(-CAR.airTilt);
      else if (input.brake && noseUp > -0.6) this.chassis.applyTorque(CAR.airTilt);
    }

    this.boosting = false;
    if (input.gas && this.boosterFuel > 0) {
      const a = this.chassis.getAngle();
      const f = CAR.boosterForce * this.mass * 10;
      this.chassis.applyForceToCenter({ x: Math.cos(a) * f, y: Math.sin(a) * f }, true);
      this.boosterFuel = Math.max(0, this.boosterFuel - dt);
      this.boosting = true;
    }
  }

  destroy(): void {
    for (const b of [this.chassis, this.rear, this.front]) this.world.destroyBody(b);
  }
}
