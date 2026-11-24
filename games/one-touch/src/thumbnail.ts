import { Scene, type Game } from "@bg/core";
import { Container } from "pixi.js";
import { WorldView } from "./render";
import type { FlightState } from "./sim/flight";
import type { Level } from "./sim/types";

/**
 * Dev only (?thumbnail): a square close-up for the Poki store thumbnail.
 * Poki asks for a full-bleed square of at least 628x628, one clear
 * foreground object, a sense of motion, and no text.
 *
 * Drawn with the real renderer: the kite climbing out of an up-gust into a
 * wall gap, a spinning bar ahead.
 */
export const THUMB_SIZE = 1080;
const ZOOM = 2.6;
const KITE_X = 2000;
const KITE_Y = 330;

const level: Level = {
  id: "thumbnail",
  name: "",
  speed: 300,
  length: 1_000_000,
  hazards: [
    { kind: "gust", x: KITE_X - 230, w: 200, top: 0, bottom: 680, force: -900 },
    { kind: "wall", x: KITE_X + 34, w: 70, gapY: 318, gapH: 205 },
    { kind: "bar", x: KITE_X + 205, y: 236, halfLength: 62, speed: 1, phase: 0.35 },
  ],
};

export class ThumbnailScene extends Scene {
  constructor(game: Game) {
    super(game);
    const view = new WorldView(700, 720);
    view.setLevel(level);

    // Fly the kite in along a rising curve so the tail trails behind it.
    const frames = 26;
    for (let i = 0; i <= frames; i++) {
      const back = (frames - i) * 7;
      const s: FlightState = {
        x: KITE_X - back,
        y: KITE_Y + back * back * 0.0045,
        vy: -230,
        t: 0,
        status: "flying",
      };
      view.draw(level, s, 0.4, false, 0, 2.2);
    }

    const framing = new Container();
    framing.addChild(view.root);
    framing.scale.set(ZOOM);
    // Kite at about 42% across and the middle vertically.
    framing.position.set(THUMB_SIZE * 0.42 - 300 * ZOOM, THUMB_SIZE / 2 - KITE_Y * ZOOM);
    this.root.addChild(framing);
  }

  update(): void {}
}
