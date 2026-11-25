import { Button, Scene, bodyStyle, darken, displayStyle, drawPanel, objectRadius, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { command, initialRun, step, TUNING, columnAt, type RunState } from "./sim/run";
import { theme } from "./theme";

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
const C = theme.colors;
// Roofs are the stone entity, darkened so they sit behind the actors; the edge keeps the full stone colour.
const ROOF = darken(theme.entities[0], 0.62);
const ROOF_EDGE = darken(theme.entities[0], 0.3);
const BAT = C.danger;
const MOON = C.accent;
const FANG = C.primary;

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
  private readonly scoreText = new Text({ text: "0", style: displayStyle(theme, 64, { fill: C.accent, stroke: { color: C.ink, width: 6 } }) });
  private readonly bestText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: C.textMuted }) });
  private readonly moonText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: C.accent }) });
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: C.text, align: "center", stroke: { color: C.ink, width: 4 } }) });
  private readonly title = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: C.accent, stroke: { color: C.ink, width: theme.shape.outline } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", lineHeight: 40 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 320);
  private readonly retryButton = new Button(theme, "Retry", "primary", 300);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 300);
  private readonly panel = new Graphics();
  private readonly legal = new Text({
    text: "Terms & Privacy: Moonlit Fang saves your best score in this browser. No personal information is collected.",
    style: bodyStyle(theme, theme.scale.legal, { fill: C.textMuted, align: "center", wordWrap: true, wordWrapWidth: 1100 }),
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
    this.showOverlay("Paused", "Tap to resume", true);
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

    this.overlayDim.rect(0, 0, 1280, 720).fill({ color: C.overlay, alpha: 0.75 });
    drawPanel(this.panel, theme, 190, 50, 900, 560);
    this.title.anchor.set(0.5);
    this.title.position.set(640, 140);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 305);
    this.overlay.addChild(this.overlayDim, this.panel, this.title, this.body, this.legal);
    for (const b of [this.playButton, this.retryButton, this.menuButton]) this.overlay.addChild(b.root);
    this.playButton.place(640, 510);
    this.retryButton.place(470, 510);
    this.menuButton.place(810, 510);
  }

  private showOverlay(title: string, body: string, compact = false): void {
    // The pause card has no buttons, so it is a short panel in the middle instead of the full-height card.
    const top = compact ? 190 : 50;
    this.panel.clear();
    drawPanel(this.panel, theme, 190, top, 900, compact ? 340 : 560);
    this.title.position.set(640, top + 90);
    this.body.position.set(640, compact ? top + 235 : 305);
    this.title.text = themeCase(theme, title);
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
          g.roundRect(x + 2, LANE_Y[lane]!, COL_W - 4, 360, objectRadius(theme, COL_W - 4, 360)).fill(ROOF).stroke({ color: ROOF_EDGE, width: 3 });
        }
        if (col.bat[lane]) {
          g.circle(x + COL_W / 2, LANE_Y[lane]! - 34, 16).fill(BAT).stroke({ color: C.ink, width: theme.shape.outline });
        }
      }
      if (col.moon >= 0) g.circle(x + COL_W / 2, LANE_Y[col.moon]! - 70, 11).fill(MOON).stroke({ color: C.ink, width: theme.shape.outline });
    }
    // The fang: a small round body on the current roof.
    const fy = LANE_Y[s.lane]! - 22;
    g.circle(PLAYER_X, fy, 18).fill(FANG).stroke({ color: C.ink, width: theme.shape.outline });
    g.poly([PLAYER_X - 14, fy - 12, PLAYER_X - 24, fy - 26, PLAYER_X - 4, fy - 14]).fill(FANG).stroke({ color: C.ink, width: theme.shape.outline });
  }
}
