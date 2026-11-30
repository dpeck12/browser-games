import { Box, World, type Body } from "planck";
import { Fighter, GROUND_Y, PLATFORM_LEFT, PLATFORM_RIGHT, type PartData } from "./fighter";

export type Action = "idle" | "swing" | "brace";

export interface HitEvent {
  attacker: number;
  x: number;
  y: number;
  /** Head hits are bigger. */
  head: boolean;
  /** The victim was bracing. */
  blocked: boolean;
}

export type RoundEnd = "knockdown" | "ringout" | "timeout";

export interface RoundResult {
  winner: 0 | 1;
  how: RoundEnd;
}

export const MATCH = {
  roundsToWin: 2,
  roundTimeS: 30,
  /** Seconds of physics after a round is decided, so the fall plays out. */
  aftermathS: 1.6,
  /** Torso tilt (rad) that counts as falling over, and for how long. */
  tipAngle: 1.05,
  tipTimeS: 0.5,
  hitImpulse: 3.6,
  headHitImpulse: 4.6,
  hitBalanceLoss: 0.42,
  headBalanceLoss: 0.65,
  /** Minimum pillow speed (m/s) for a strike to count. */
  minHitSpeed: 2.5,
};

const START_X: [number, number] = [10.6, 15.0];

/**
 * One duel: arena, two fighters, hit detection, knock-downs, ring-outs and
 * rounds. No rendering here, so it can run in tests and headless training.
 */
export class Match {
  world!: World;
  fighters!: [Fighter, Fighter];
  platform!: Body;
  /** Rounds won per fighter. */
  readonly score: [number, number] = [0, 0];
  round = 1;
  roundTime = 0;
  /** Set when the current round is decided. */
  result: RoundResult | null = null;
  aftermath = 0;
  /** Hits from the last step, for effects. Cleared each step. */
  events: HitEvent[] = [];

  constructor() {
    this.resetRound();
  }

  get winner(): 0 | 1 | null {
    if (this.score[0] >= MATCH.roundsToWin) return 0;
    if (this.score[1] >= MATCH.roundsToWin) return 1;
    return null;
  }

  /** True once the aftermath of a decided round has played out. */
  get roundFinished(): boolean {
    return this.result !== null && this.aftermath >= MATCH.aftermathS;
  }

  resetRound(): void {
    this.world = new World({ gravity: { x: 0, y: 10 } });
    this.platform = this.world.createBody({ position: { x: (PLATFORM_LEFT + PLATFORM_RIGHT) / 2, y: GROUND_Y + 0.5 } });
    this.platform.createFixture({
      shape: new Box((PLATFORM_RIGHT - PLATFORM_LEFT) / 2, 0.5),
      friction: 0.9,
      userData: { owner: -1, kind: "limb" } satisfies PartData,
    });
    this.fighters = [new Fighter(this.world, 0, 1, START_X[0]), new Fighter(this.world, 1, -1, START_X[1])];
    this.roundTime = 0;
    this.result = null;
    this.aftermath = 0;
    this.events = [];
  }

  /** Advance one fixed step. `actions` are ignored once the round is decided. */
  step(dt: number, actions: [Action, Action]): void {
    this.events = [];
    const [a, b] = this.fighters;
    const live = this.result === null;

    if (live) {
      actions.forEach((act, i) => {
        const f = this.fighters[i]!;
        if (act === "swing") f.swing();
        f.setBracing(act === "brace");
      });
    }
    a.control(dt, b.position.x, live);
    b.control(dt, a.position.x, live);

    this.world.step(dt, 8, 3);
    if (live) {
      this.detectHit(a, b);
      this.detectHit(b, a);
      this.roundTime += dt;
      this.checkRoundEnd(dt);
    } else {
      this.aftermath += dt;
    }
  }

  /** Start the next round (call when `roundFinished` and no match winner yet). */
  nextRound(): void {
    this.round++;
    this.resetRound();
  }

  /**
   * During a strike, the first fast-moving overlap between the attacker's
   * pillow and any part of the victim counts as one hit.
   */
  private detectHit(attacker: Fighter, victim: Fighter): void {
    if (attacker.phase !== "strike" || attacker.swingLanded) return;
    const arm = attacker.bodies.forearm;
    for (let edge = arm.getContactList(); edge; edge = edge.next) {
      const c = edge.contact;
      if (!c.isTouching()) continue;
      const da = c.getFixtureA().getUserData() as PartData | undefined;
      const db = c.getFixtureB().getUserData() as PartData | undefined;
      const weaponIsA = da?.kind === "weapon" && da.owner === attacker.index;
      const weaponIsB = db?.kind === "weapon" && db.owner === attacker.index;
      if (!weaponIsA && !weaponIsB) continue;
      const other = weaponIsA ? db : da;
      if (!other || other.owner !== victim.index) continue;

      const target = (weaponIsA ? c.getFixtureB() : c.getFixtureA()).getBody();
      const tp = target.getPosition();
      const speed = arm.getLinearVelocityFromWorldPoint(tp);
      if (Math.hypot(speed.x, speed.y) < MATCH.minHitSpeed) continue;

      attacker.swingLanded = true;
      attacker.hitsLanded++;
      this.applyHit(attacker, victim, target, other.kind === "head", { x: tp.x, y: tp.y });
      return;
    }
  }

  private applyHit(attacker: Fighter, victim: Fighter, target: Body, head: boolean, point: { x: number; y: number }): void {
    const blocked = victim.bracing;
    const k = (head ? MATCH.headHitImpulse : MATCH.hitImpulse) * (blocked ? 0.4 : 1);
    const m = target.getMass() + victim.bodies.torso.getMass();
    target.applyLinearImpulse({ x: attacker.dir * k * m * 0.5, y: -k * m * 0.18 }, point, true);
    victim.bodies.torso.applyLinearImpulse({ x: attacker.dir * k * 0.35, y: 0 }, victim.bodies.torso.getWorldCenter(), true);
    victim.absorbHit(head ? MATCH.headBalanceLoss : MATCH.hitBalanceLoss);
    this.events.push({ attacker: attacker.index, x: point.x, y: point.y, head, blocked });
  }

  private checkRoundEnd(dt: number): void {
    for (const f of this.fighters) {
      const out = f.position.y > GROUND_Y + 1.2;
      const tipped = Math.abs(f.tilt) > MATCH.tipAngle || f.bodies.head.getPosition().y > GROUND_Y - 0.7;
      f.tippedTime = tipped ? f.tippedTime + dt : 0;
      if (out || f.tippedTime >= MATCH.tipTimeS) {
        f.down = true;
        this.decide(f.index === 0 ? 1 : 0, out ? "ringout" : "knockdown");
        return;
      }
    }
    if (this.roundTime >= MATCH.roundTimeS) {
      const [a, b] = this.fighters;
      const winner = a.hitsLanded !== b.hitsLanded ? (a.hitsLanded > b.hitsLanded ? 0 : 1) : a.balance >= b.balance ? 0 : 1;
      this.decide(winner, "timeout");
    }
  }

  private decide(winner: 0 | 1, how: RoundEnd): void {
    this.result = { winner, how };
    this.score[winner]++;
  }
}
