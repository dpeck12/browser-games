import { Graphics, Text } from "pixi.js";
import type { Game } from "./game";
import { Scene } from "./scene";

export interface PlaceholderInfo {
  title: string;
  tagline: string;
  accent: string;
}

/**
 * Temporary title screen used while a game is in planning. Shows the working
 * title and a pulsing "tap to play"; the first tap calls `onPlay`, which is
 * where gameplayStart fires (Poki: on first player input, not on load).
 */
export class PlaceholderScene extends Scene {
  private time = 0;
  private readonly prompt: Text;
  private started = false;

  constructor(
    game: Game,
    info: PlaceholderInfo,
    private readonly onPlay: () => void,
  ) {
    super(game);
    const w = game.designWidth;
    const h = game.designHeight;

    const bg = new Graphics().rect(0, 0, w, h).fill("#16212b");
    const band = new Graphics().rect(0, h * 0.62, w, 6).fill(info.accent);

    const title = new Text({
      text: info.title,
      style: { fill: "#ffffff", fontFamily: "system-ui, sans-serif", fontSize: 88, fontWeight: "800" },
    });
    title.anchor.set(0.5);
    title.position.set(w / 2, h * 0.38);

    const tagline = new Text({
      text: info.tagline,
      style: { fill: "#b8c4cf", fontFamily: "system-ui, sans-serif", fontSize: 30, align: "center", wordWrap: true, wordWrapWidth: w * 0.75 },
    });
    tagline.anchor.set(0.5);
    tagline.position.set(w / 2, h * 0.52);

    this.prompt = new Text({
      text: "Tap to play",
      style: { fill: info.accent, fontFamily: "system-ui, sans-serif", fontSize: 40, fontWeight: "700" },
    });
    this.prompt.anchor.set(0.5);
    this.prompt.position.set(w / 2, h * 0.75);

    this.root.addChild(bg, band, title, tagline, this.prompt);
  }

  update(dt: number): void {
    this.time += dt;
    this.prompt.alpha = 0.6 + 0.4 * Math.sin(this.time * 4);
    if (!this.started && this.game.input.pressed) {
      this.started = true;
      this.prompt.text = "Prototype coming soon";
      this.onPlay();
    }
  }
}
