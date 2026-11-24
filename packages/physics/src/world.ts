import { World, type WorldDef } from "planck";
import { GRAVITY } from "./units";

export interface PhysicsOptions {
  gravity?: { x: number; y: number };
  velocityIterations?: number;
  positionIterations?: number;
  allowSleep?: boolean;
}

/**
 * Thin wrapper over a planck World with the repo's defaults.
 *
 * Call `step(dt)` from a FixedStep (see @bg/core) so the simulation is
 * frame-rate independent and identical between the browser and offline
 * AI training or level-validation runs.
 */
export class PhysicsWorld {
  readonly world: World;
  private readonly velocityIterations: number;
  private readonly positionIterations: number;
  /** Simulated seconds since creation. */
  time = 0;

  constructor(options: PhysicsOptions = {}) {
    const def: WorldDef = {
      gravity: options.gravity ?? GRAVITY,
      allowSleep: options.allowSleep ?? true,
    };
    this.world = new World(def);
    this.velocityIterations = options.velocityIterations ?? 8;
    this.positionIterations = options.positionIterations ?? 3;
  }

  step(dt: number): void {
    this.world.step(dt, this.velocityIterations, this.positionIterations);
    this.time += dt;
  }

  /** Number of bodies, for perf budgets on mobile (aim for well under ~200 active). */
  bodyCount(): number {
    let n = 0;
    for (let b = this.world.getBodyList(); b; b = b.getNext()) n++;
    return n;
  }

  /** Bodies currently awake, the main driver of CPU cost. */
  awakeCount(): number {
    let n = 0;
    for (let b = this.world.getBodyList(); b; b = b.getNext()) if (b.isAwake()) n++;
    return n;
  }
}
