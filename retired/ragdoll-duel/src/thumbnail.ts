import { Rng, Scene, type Game } from "@bg/core";
import { Container } from "pixi.js";
import { ARENA_WIDTH, ArenaView, PLAYER_LOOK, rivalLook } from "./render";
import { ACTIONS, RIVALS, createRivalAI, observe } from "./sim/ai";
import { Match } from "./sim/match";

/**
 * Dev only (?thumbnail): the square store thumbnail. Poki asks for a
 * full-bleed square of at least 628x628, one clear subject, motion, no text.
 *
 * Plays a real AI-vs-AI match until a head hit lands, lets the feathers fly
 * for a moment, then frames the two knights up close.
 */
export const THUMB_SIZE = 1080;
const ZOOM = 2.4;
const FEATHER_FRAMES = 9;

export class ThumbnailScene extends Scene {
  constructor(game: Game, seed = 3) {
    super(game);
    const view = new ArenaView(720);
    view.showPopups = false;
    view.setViewWidth(ARENA_WIDTH);

    const rng = new Rng(seed);
    const a = createRivalAI(RIVALS[2]!, rng.fork());
    const b = createRivalAI(RIVALS[0]!, rng.fork());
    const match = new Match();
    const dt = 1 / 60;
    let afterHit = -1;
    for (let i = 0; i < 60 * 60 && afterHit < FEATHER_FRAMES; i++) {
      match.step(dt, [ACTIONS[a.act(observe(match, 0))]!, ACTIONS[b.act(observe(match, 1))]!]);
      if (afterHit < 0 && match.events.some((e) => e.head && !e.blocked)) afterHit = 0;
      else if (afterHit >= 0) afterHit++;
      view.draw(match, [PLAYER_LOOK, rivalLook(0)], dt);
      if (match.result) match.resetRound();
    }

    // Centre on the two knights, a little above their middles.
    const [f0, f1] = match.fighters;
    const mid = view.toView((f0.position.x + f1.position.x) / 2, (f0.position.y + f1.position.y) / 2 - 0.3);
    const framing = new Container();
    framing.addChild(view.root);
    framing.scale.set(ZOOM);
    framing.position.set(THUMB_SIZE / 2 - mid.x * ZOOM, THUMB_SIZE / 2 - mid.y * ZOOM);
    this.root.addChild(framing);
  }

  update(): void {}
}

