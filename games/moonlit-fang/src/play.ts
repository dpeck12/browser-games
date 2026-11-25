import { Scene, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { command, initialRun, step, TUNING, columnAt, type RunState } from "./sim/run";
import { Button, style } from "./ui";

/**
 * title     title screen with Play
 * ready     the fang waits on a rooftop; the first tap starts the run
 * playing   running; a tap hops to the next roof above, a hold drops to the next roof below
 * over      score screen with Retry and Menu
 * paused    pause overlay; tap to resume
 */
type Mode = "title" | "ready" | "playing" | "over" | "paused";

/** Dev only: returns -1 (hop), 1 (drop) or 0 (nothing) for this frame. */
export type Autopilot = (s: RunState) => -1 | 0 | 1;

const COL_W = 56;
const PLAYER_X = 240;
const LANE_Y = [300, 430, 560];
const ROOF = "#2a1f4a";
const ROOF_EDGE = "#6b5aa8";
const BAT = "#ff6b9a";
const MOON = "#fff3b0";
const FANG = "#ffe36b";

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private sdkReady = false;
  private state: RunState = initialRun(1);
  private best: number;
  private newBest = false;
  /** One-button state: the current press already did its action (a drop, the run-starting tap, or a resume). */
  private dropped = false;
  private readonly world = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly scoreText = new Text({ text: "0", style: style(64, { stroke: { color: "#000000", width: 6 } }) });
  private readonly bestText = new Text({ text: "", style: style(24, { fill: "#cfd8ff" }) });
  private readonly moonText = new Text({ text: "", style: style(24, { fill: "#fff3b0" }) });
  private readonly hint = new Text({ text: "", style: style(28, { fill: "#ffffff", align: "center" }) });
  private readonly title = new Text({ text: "", style: style(64, { fill: "#ffe36b", stroke: { color: "#1b1040", width: 8 } }) });
  private readonly body = new Text({ text: "", style: style(28, { fontWeight: "500", align: "center", lineHeight: 40 }) });
  private readonly playButton = new Button("Loading…", "#8ee36b", 320);
  private readonly retryButton = new Button("Retry", "#ffe36b", 300);
  private readonly menuButton = new Button("Menu", "#b9c3ff", 300);
  private readonly legal = new Text({
    text: "Terms & Privacy: Moonlit Fang saves your best score in this browser. No personal information is collected.",
    style: style(18, { fill: "#9aa6d6", fontWeight: "500", align: "center", wordWrap: true, wordWrapWidth: 1100 }),
  });

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  /** Kenney Interface Sounds (CC0) with the synth sound as fallback if the file didn't load. */
  private sfx(name: string, fallback: SoundName, volume: number): void {
    if (!this.audio.playSample(name, volume)) this.audio.play(fallback);
  }

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev only: decides the bot's hops and drops (see sim/persona.ts). */
    private readonly autopilot?: Autopilot,
  ) {
    super(game);
    this.best = game.storage.get<number>("best", 0);
    this.buildHud();
    this.root.addChild(this.world, this.hud, this.overlay);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Call once the portal SDK is initialised; enables the Play button. */
  markReady(): void {
    this.sdkReady = true;
    this.playButton.setText("Play");
  }

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    const tap = input.pressed;
    const auto = this.autopilot !== undefined && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((tap && this.playButton.contains(p)) || auto)) this.play();
        break;

      case "ready":
        if (tap || input.wasPressed("Space") || (auto && this.autopilot!(this.state) === -1)) {
          this.mode = "playing";
          this.hint.visible = false;
          // This press starts the run and hops; its release must not hop again.
          this.dropped = true;
          this.sfx("hop", "click", 0.5);
          command(this.state, -1);
        }
        // The run does not advance until the first tap.
        break;

      case "playing": {
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.pause();
          break;
        }
        if (input.wasPressed("KeyM")) this.audio.toggleMute();
        const action = auto && this.autopilot ? this.autopilot(this.state) : this.oneButton(input);
        if (action === -1) command(this.state, -1);
        else if (action === 1) command(this.state, 1);
        if (this.state.hopped) this.sfx("hop", "click", 0.5);
        if (this.state.fell) this.sfx("drop", "click", 0.5);
        step(this.state, dt);
        if (this.state.pickedMoon) this.sfx("moon", "coin", 0.6);
        if (this.state.status === "over") this.onOver();
        else if (this.state.status === "dawn") this.onDawn();
        this.updateHud();
        break;
      }

      case "over":
        if (auto && this.modeTime > 2) this.play();
        if (this.modeTime > 0.6 && tap) {
          if (this.retryButton.contains(p)) this.play();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        break;

      case "paused":
        if (tap || input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        break;
    }

    this.draw();
  }

  /**
   * One button: a short press hops up to the next roof, a press held past
   * TUNING.holdToDrop drops down once. Returns the action to take this frame.
   */
  private oneButton(input: { pressed: boolean; held: boolean; released: boolean; holdTime: number }): -1 | 0 | 1 {
    if (input.pressed) this.dropped = false;
    if (input.held && !this.dropped && input.holdTime >= TUNING.holdToDrop) {
      this.dropped = true;
      return 1;
    }
    if (input.released && !this.dropped) return -1;
    return 0;
  }

  private play(): void {
    this.mode = "ready";
    this.modeTime = 0;
    this.newBest = false;
    this.state = initialRun(this.nextSeed());
    this.dropped = false;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.hint.visible = true;
    this.hint.text = "Tap to hop up  ·  hold to drop";
    this.portal.gameplayStart();
    this.updateHud();
  }

  /** Records the score and moves to the end screen. Returns the score. */
  private finishRun(): number {
    this.portal.gameplayStop();
    const score = this.state.score;
    if (score > this.best) {
      this.best = score;
      this.newBest = true;
      this.game.storage.set("best", this.best);
    }
    this.mode = "over";
    this.modeTime = 0;
    this.updateHud();
    return score;
  }

  private onDawn(): void {
    this.sfx("moon", "coin", 0.6);
    const score = this.finishRun();
    this.showOverlay(
      "Dawn breaks!",
      `You outran the night. +${TUNING.dawnBonus} bonus\nScore ${score}   ·   Best ${this.best}\n${Math.floor(this.state.x)} rooftops · ${this.state.moons} moons${this.newBest ? "\nNew best!" : ""}`,
    );
    this.showButtons([this.retryButton, this.menuButton]);
  }

  private onOver(): void {
    this.sfx("over", "lose", 0.6);
    const score = this.finishRun();
    const why = this.state.cause === "bat" ? "A bat got you." : "You fell into the night.";
    this.showOverlay(
      "Dawn is far",
      `${why}\nScore ${score}   ·   Best ${this.best}\n${Math.floor(this.state.x)} rooftops · ${this.state.moons} moons${this.newBest ? "\nNew best!" : ""}`,
    );
    this.showButtons([this.retryButton, this.menuButton]);
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.overlay.visible = true;
    this.showOverlay("Paused", "Tap to resume");
    this.showButtons([]);
  }

  private resume(): void {
    this.mode = "playing";
    this.dropped = true; // the tap that resumed must not also hop on release
    this.portal.gameplayStart();
    this.overlay.visible = false;
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.hud.visible = false;
    this.overlay.visible = true;
    this.showOverlay("Moonlit Fang", "A fang on the rooftops. Hop up to the next roof.\nHold to drop down. Grab the moons. Dodge the bats.");
    this.showButtons([this.playButton]);
  }

  private nextSeed(): number {
    return Math.floor(Math.random() * 1_000_000);
  }

  private buildHud(): void {
    this.scoreText.anchor.set(0.5, 0);
    this.scoreText.position.set(640, 24);
    this.bestText.position.set(24, 24);
    this.moonText.position.set(24, 58);
    this.hint.anchor.set(0.5);
    this.hint.position.set(640, 140);
    this.legal.anchor.set(0.5, 1);
    this.legal.position.set(640, 718);
    this.hud.addChild(this.scoreText, this.bestText, this.moonText, this.hint);

    this.overlayDim.rect(0, 0, 1280, 720).fill({ color: "#0b0620", alpha: 0.7 });
    this.title.anchor.set(0.5);
    this.title.position.set(640, 170);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 300);
    this.overlay.addChild(this.overlayDim, this.title, this.body, this.legal);
    for (const b of [this.playButton, this.retryButton, this.menuButton]) this.overlay.addChild(b.root);
    this.playButton.place(640, 470);
    this.retryButton.place(470, 470);
    this.menuButton.place(810, 470);
  }

  private showOverlay(title: string, body: string): void {
    this.title.text = title;
    this.body.text = body;
    this.overlay.visible = true;
  }

  private showButtons(list: Button[]): void {
    for (const b of [this.playButton, this.retryButton, this.menuButton]) b.root.visible = list.includes(b);
  }

  private updateHud(): void {
    this.scoreText.text = String(this.state.score);
    this.bestText.text = `Best ${this.best}`;
    this.moonText.text = `Moons ${this.state.moons}`;
  }

  /** The screen x of column c, given the fang's current distance. */
  private colX(c: number): number {
    return PLAYER_X + (c - this.state.x) * COL_W;
  }

  private draw(): void {
    const g = this.world.clear();
    const inRun = this.mode === "ready" || this.mode === "playing" || this.mode === "paused" || this.mode === "over";
    if (!inRun) return;
    const s = this.state;
    const first = Math.floor(s.x) - 2;
    const last = first + Math.ceil(1280 / COL_W) + 3;
    for (let c = first; c <= last; c++) {
      if (c < 0) continue;
      const col = columnAt(s, c);
      const x = this.colX(c);
      for (let lane = 0; lane < TUNING.lanes; lane++) {
        if (col.roof[lane]) {
          g.roundRect(x + 2, LANE_Y[lane]!, COL_W - 4, 360, 6).fill(ROOF).stroke({ color: ROOF_EDGE, width: 3 });
        }
        if (col.bat[lane]) {
          g.circle(x + COL_W / 2, LANE_Y[lane]! - 34, 16).fill(BAT);
        }
      }
      if (col.moon >= 0) g.circle(x + COL_W / 2, LANE_Y[col.moon]! - 70, 11).fill(MOON);
    }
    // The fang: a small round body on the current roof.
    const fy = LANE_Y[s.lane]! - 22;
    g.circle(PLAYER_X, fy, 18).fill(FANG);
    g.poly([PLAYER_X - 14, fy - 12, PLAYER_X - 24, fy - 26, PLAYER_X - 4, fy - 14]).fill(FANG);
  }
}
