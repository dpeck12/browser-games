import { Scene, type Game } from "@bg/core";
import { Container } from "pixi.js";
import { RunView } from "./render";
import { Run, normalizeAngle } from "./sim/run";
import { COURSES } from "./sim/terrain";

/**
 * Dev only (?thumbnail): the square store thumbnail (Poki: full-bleed square
 * >= 628 px, one clear subject, motion, no text). Drives a fully upgraded car
 * with a simple bot until its first proper jump with the booster lit, then
 * frames it close.
 */
export const THUMB_SIZE = 1080;
const ZOOM = 1.9;

export class ThumbnailScene extends Scene {
  constructor(game: Game) {
    super(game);
    const run = new Run(COURSES[1]!, { wheels: "big", chassis: "long", extra: "booster" });
    let airTime = 0;
    for (let i = 0; i < 60 * 60 && run.status === "driving"; i++) {
      const tilt = normalizeAngle(run.car.chassis.getAngle());
      const input = run.grounded ? { gas: tilt > -0.75, brake: false } : { gas: tilt > 0.1, brake: tilt < -0.35 };
      // Save booster fuel for the jump itself.
      if (run.grounded && run.car.boosterFuel > 0 && run.car.position.x < 40) input.gas = tilt > -0.75;
      run.step(1 / 60, input);
      airTime = run.grounded ? 0 : airTime + 1 / 60;
      if (airTime > 0.35 && run.car.boosting && Math.abs(tilt) < 0.35) break;
    }

    const view = new RunView(720);
    view.setViewWidth(1280);
    view.resetCamera(run);
    view.draw(run, 0);
    const framing = new Container();
    framing.addChild(view.root);
    framing.scale.set(ZOOM);
    // The camera keeps the car at 30% across, 60% down of the 1280x720 view.
    framing.position.set(THUMB_SIZE * 0.48 - 1280 * 0.3 * ZOOM, THUMB_SIZE * 0.55 - 720 * 0.6 * ZOOM);
    this.root.addChild(framing);
  }

  update(): void {}
}
