import { Box, Circle, RevoluteJoint, type Body, type World } from "planck";

/**
 * One ragdoll knight: 10 bodies on motorised revolute joints.
 *
 * Units are metres in a y-down world (gravity +y), matching @bg/physics.
 * Poses are written in "forward" terms (positive = towards the opponent) and
 * converted with the fighter's facing, so one set of numbers drives both sides.
 *
 * The knight stays up through two mechanisms:
 *  - joint motors pull every joint towards the current pose's angle;
 *  - a balance controller applies torque to keep the torso upright, scaled by
 *    `balance` (0..1). Hits drain balance, which is what makes knights wobble
 *    and eventually fall.
 */

export const GROUND_Y = 11;
export const PLATFORM_LEFT = 4.6;
export const PLATFORM_RIGHT = 21;

export type PartKind = "head" | "torso" | "limb" | "foot" | "weapon";

export interface PartData {
  owner: number;
  kind: PartKind;
}

export type JointName = "neck" | "shoulder" | "elbow" | "backShoulder" | "hipF" | "kneeF" | "hipB" | "kneeB";
export type Phase = "none" | "windup" | "strike" | "recover";

type Pose = Record<JointName, number> & { lean: number };

/** Target joint angles (radians, forward-positive) for each state. */
const POSES: Record<"stand" | "windup" | "strike" | "recover" | "brace" | "down", Pose> = {
  stand: { neck: 0, shoulder: 0.9, elbow: 0.7, backShoulder: -0.3, hipF: 0.15, kneeF: -0.1, hipB: -0.15, kneeB: -0.1, lean: 0.05 },
  windup: { neck: 0, shoulder: 2.9, elbow: 0.9, backShoulder: -0.6, hipF: 0.25, kneeF: -0.2, hipB: -0.2, kneeB: -0.2, lean: -0.15 },
  strike: { neck: 0, shoulder: 0.3, elbow: 0.1, backShoulder: 0.4, hipF: 0.3, kneeF: -0.2, hipB: -0.3, kneeB: -0.1, lean: 0.3 },
  recover: { neck: 0, shoulder: 0.8, elbow: 0.6, backShoulder: -0.2, hipF: 0.15, kneeF: -0.1, hipB: -0.15, kneeB: -0.1, lean: 0.05 },
  brace: { neck: 0, shoulder: 1.6, elbow: 1.3, backShoulder: 0.6, hipF: 0.55, kneeF: -0.9, hipB: -0.45, kneeB: -0.7, lean: -0.08 },
  down: { neck: 0, shoulder: 0.5, elbow: 0.3, backShoulder: 0, hipF: 0, kneeF: 0, hipB: 0, kneeB: 0, lean: 0 },
};

/** Forward-convention limits for each joint. */
const LIMITS: Record<JointName, [number, number]> = {
  neck: [-0.45, 0.45],
  shoulder: [-1.0, 3.2],
  elbow: [-0.2, 2.5],
  backShoulder: [-1.6, 1.6],
  hipF: [-1.2, 1.4],
  kneeF: [-2.2, 0.05],
  hipB: [-1.2, 1.4],
  kneeB: [-2.2, 0.05],
};

/** Motor torque per joint (N·m). Strike uses STRIKE_TORQUE on the arm. */
const STRENGTH: Record<JointName, number> = {
  neck: 5,
  shoulder: 20,
  elbow: 12,
  backShoulder: 6,
  hipF: 40,
  kneeF: 40,
  hipB: 40,
  kneeB: 40,
};

export const TUNING = {
  jointGain: 12,
  jointMaxSpeed: 14,
  strikeTorque: 55,
  uprightKp: 45,
  uprightKd: 7,
  /** Share of upright control kept even at zero balance. */
  uprightFloor: 0.12,
  balanceRegen: 0.14,
  braceRegenMultiplier: 2.5,
  windupS: 0.16,
  strikeS: 0.2,
  recoverS: 0.24,
  hopIntervalS: 0.62,
  hopImpulse: { forward: 1.1, up: 2.3 },
  /** Torso distance at which knights stop hopping closer. */
  engageDistance: 1.25,
};

const PHASE_ORDER: Phase[] = ["windup", "strike", "recover", "none"];

export class Fighter {
  readonly bodies: Record<"head" | "torso" | "upperArm" | "forearm" | "backArm" | "thighF" | "shinF" | "thighB" | "shinB", Body>;
  readonly joints: Record<JointName, RevoluteJoint>;
  balance = 1;
  phase: Phase = "none";
  phaseTime = 0;
  bracing = false;
  /** Set once this swing has hit, so one swing scores at most one hit. */
  swingLanded = false;
  hitsLanded = 0;
  /** Seconds the fighter has been tipped over; becomes a knock-down. */
  tippedTime = 0;
  down = false;
  private hopTimer: number;

  constructor(
    private readonly world: World,
    readonly index: number,
    /** +1 faces right, -1 faces left. */
    readonly dir: 1 | -1,
    hipX: number,
  ) {
    const G = GROUND_Y;
    const group = -(index + 1);
    const part = (kind: PartKind): PartData => ({ owner: index, kind });
    const fx = (density: number, kind: PartKind, friction = 0.4) => ({
      density,
      friction,
      filterGroupIndex: group,
      userData: part(kind),
    });
    const make = (x: number, y: number) =>
      world.createBody({ type: "dynamic", position: { x, y }, angularDamping: 0.6, linearDamping: 0.05 });

    const legF = hipX + 0.1 * dir;
    const legB = hipX - 0.1 * dir;
    const shoulderX = hipX + 0.05 * dir;
    const backShoulderX = hipX - 0.05 * dir;

    const shinF = make(legF, G - 0.26);
    shinF.createFixture({ shape: new Box(0.08, 0.26), ...fx(2.5, "foot", 1.4) });
    const shinB = make(legB, G - 0.26);
    shinB.createFixture({ shape: new Box(0.08, 0.26), ...fx(2.5, "foot", 1.4) });
    const thighF = make(legF, G - 0.78);
    thighF.createFixture({ shape: new Box(0.09, 0.26), ...fx(2.5, "limb") });
    const thighB = make(legB, G - 0.78);
    thighB.createFixture({ shape: new Box(0.09, 0.26), ...fx(2.5, "limb") });
    const torso = make(hipX, G - 1.42);
    torso.createFixture({ shape: new Box(0.2, 0.42), ...fx(3, "torso") });
    const head = make(hipX, G - 2.1);
    head.createFixture({ shape: new Circle(0.24), ...fx(2, "head") });
    const upperArm = make(shoulderX, G - 1.54);
    upperArm.createFixture({ shape: new Box(0.07, 0.2), ...fx(2, "limb") });
    const forearm = make(shoulderX, G - 1.17);
    forearm.createFixture({ shape: new Box(0.065, 0.17), ...fx(2, "limb") });
    // The pillow: a sensor continuing past the hand. It passes through things;
    // hits are detected by overlap during a strike and push with explicit
    // impulses. (As a solid body, resting pillows kept bumping each other and
    // the knights never got close enough to fight.)
    forearm.createFixture({ shape: new Box(0.11, 0.36, { x: 0, y: 0.53 }), ...fx(0.5, "weapon", 0.3), isSensor: true });
    const backArm = make(backShoulderX, G - 1.42);
    backArm.createFixture({ shape: new Box(0.065, 0.32), ...fx(2, "limb") });

    this.bodies = { head, torso, upperArm, forearm, backArm, thighF, shinF, thighB, shinB };

    const joint = (name: JointName, a: Body, b: Body, x: number, y: number) => {
      const [lo, hi] = this.actualRange(name);
      return world.createJoint(
        new RevoluteJoint(
          { enableLimit: true, lowerAngle: lo, upperAngle: hi, enableMotor: true, maxMotorTorque: STRENGTH[name], motorSpeed: 0 },
          a,
          b,
          { x, y },
        ),
      )!;
    };
    this.joints = {
      neck: joint("neck", torso, head, hipX, G - 1.86),
      shoulder: joint("shoulder", torso, upperArm, shoulderX, G - 1.74),
      elbow: joint("elbow", upperArm, forearm, shoulderX, G - 1.34),
      backShoulder: joint("backShoulder", torso, backArm, backShoulderX, G - 1.74),
      hipF: joint("hipF", torso, thighF, legF, G - 1.04),
      kneeF: joint("kneeF", thighF, shinF, legF, G - 0.52),
      hipB: joint("hipB", torso, thighB, legB, G - 1.04),
      kneeB: joint("kneeB", thighB, shinB, legB, G - 0.52),
    };
    // Stagger the first hop so the two knights don't move in lockstep.
    this.hopTimer = 0.3 + index * 0.17;
  }

  get position(): { x: number; y: number } {
    return this.bodies.torso.getPosition();
  }

  /** Torso tilt from upright in forward terms (positive = leaning towards the opponent). */
  get tilt(): number {
    return this.bodies.torso.getAngle() * this.dir;
  }

  get canSwing(): boolean {
    return this.phase === "none" && !this.down;
  }

  /** Start a swing if possible. */
  swing(): void {
    if (!this.canSwing) return;
    this.phase = "windup";
    this.phaseTime = 0;
    this.swingLanded = false;
    this.bracing = false;
  }

  setBracing(on: boolean): void {
    this.bracing = on && this.phase === "none" && !this.down;
  }

  /** Apply controllers for one fixed step. `opponentX` steers hopping. */
  control(dt: number, opponentX: number, allowHop: boolean): void {
    this.advancePhase(dt);

    const poseName = this.down ? "down" : this.phase !== "none" ? this.phase : this.bracing ? "brace" : "stand";
    const pose = POSES[poseName];
    const strengthScale = this.down ? 0.15 : 0.35 + 0.65 * this.balance;

    for (const name of Object.keys(this.joints) as JointName[]) {
      const j = this.joints[name];
      const target = this.toActual(name, pose[name]);
      const speed = clamp(TUNING.jointGain * (target - j.getJointAngle()), -TUNING.jointMaxSpeed, TUNING.jointMaxSpeed);
      j.setMotorSpeed(speed);
      const isArm = name === "shoulder" || name === "elbow";
      const torque = isArm && this.phase === "strike" ? TUNING.strikeTorque : STRENGTH[name];
      j.setMaxMotorTorque(torque * strengthScale);
    }

    if (!this.down) {
      // Keep the torso upright (towards the pose's lean), weaker when off balance.
      const torso = this.bodies.torso;
      const err = torso.getAngle() - this.dir * pose.lean;
      const k = TUNING.uprightFloor + (1 - TUNING.uprightFloor) * this.balance;
      torso.applyTorque(-(TUNING.uprightKp * err + TUNING.uprightKd * torso.getAngularVelocity()) * k);

      const regen = TUNING.balanceRegen * (this.bracing ? TUNING.braceRegenMultiplier : 1);
      this.balance = Math.min(1, this.balance + regen * dt);
    }

    // Hop towards the opponent when out of range and steady on the ground.
    this.hopTimer -= dt;
    const gap = Math.abs(opponentX - this.position.x);
    if (allowHop && !this.down && !this.bracing && this.phase === "none" && gap > TUNING.engageDistance && this.hopTimer <= 0 && this.grounded()) {
      const toward = Math.sign(opponentX - this.position.x) || this.dir;
      for (const b of Object.values(this.bodies)) {
        const m = b.getMass();
        b.applyLinearImpulse({ x: toward * TUNING.hopImpulse.forward * m, y: -TUNING.hopImpulse.up * m }, b.getWorldCenter(), true);
      }
      this.hopTimer = TUNING.hopIntervalS;
    }
  }

  /** Feet near the ground and not flying. */
  grounded(): boolean {
    const footY = Math.max(this.bodies.shinF.getPosition().y, this.bodies.shinB.getPosition().y);
    return footY > GROUND_Y - 0.4 && Math.abs(this.bodies.torso.getLinearVelocity().y) < 1.5;
  }

  /** Take a hit: lose balance (less when bracing). */
  absorbHit(severity: number): number {
    const loss = severity * (this.bracing ? 0.35 : 1);
    this.balance = Math.max(0, this.balance - loss);
    return loss;
  }

  destroy(): void {
    for (const b of Object.values(this.bodies)) this.world.destroyBody(b);
  }

  private advancePhase(dt: number): void {
    if (this.phase === "none") return;
    this.phaseTime += dt;
    const duration =
      this.phase === "windup" ? TUNING.windupS : this.phase === "strike" ? TUNING.strikeS : TUNING.recoverS;
    if (this.phaseTime >= duration) {
      this.phase = PHASE_ORDER[PHASE_ORDER.indexOf(this.phase) + 1]!;
      this.phaseTime = 0;
    }
  }

  /** Forward-convention angle → this fighter's actual joint angle. Limbs hang down, so forward is -dir. */
  private toActual(name: JointName, forward: number): number {
    return name === "neck" ? this.dir * forward : -this.dir * forward;
  }

  private actualRange(name: JointName): [number, number] {
    const [a, b] = LIMITS[name];
    const x = this.toActual(name, a);
    const y = this.toActual(name, b);
    return [Math.min(x, y), Math.max(x, y)];
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
