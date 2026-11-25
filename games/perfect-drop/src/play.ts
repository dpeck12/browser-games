import { Scene, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { Button, style } from "./ui";
import { drop, height, initialStack, movingWidth, step, type DropResult, type StackState } from "./sim/stack";

/**
 * title     title screen with a Play button
 * ready     tower and block shown, waiting for the first tap
 * playing   blocks sweep; a tap drops the block
 * over      score screen with Retry and Menu
 * paused    pause overlay; tap to resume
 */
type Mode = "title" | "ready" | "playing" | "over" | "paused";

const BLOCK_H = 26;
const BASE_Y = 620;
const DROP_Y = 150;

const PALETTE = ["#ff7b6b", "#ffb86b", "#ffe36b", "#8ee36b", "#6bd4ff", "#8b8bff", "#d38bff"];

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private sdkReady = false;
  private state: StackState;
  private best: number;
  private newBest = false;
  private readonly tower = new Graphics();
  private readonly moving = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly scoreText = new Text({ text: "0", style: style(64, { stroke: { color: "#000000", width: 6 } }) });
  private readonly bestText = new Text({ text: "", style: style(24, { fill: "#cfd8ff" }) });
  private readonly hint = new Text({ text: "", style: style(30, { fill: "#ffffff", align: "center" }) });
  private readonly title = new Text({ text: "", style: style(72, { fill: "#ffe36b", stroke: { color: "#1b1040", width: 8 } }) });
  private readonly body = new Text({ text: "", style: style(30, { fontWeight: "500", align: "center", lineHeight: 42 }) });
  private readonly playButton = new Button("Loading…", "#8ee36b", 320);
  private readonly retryButton = new Button("Retry", "#ffe36b", 300);
  private readonly menuButton = new Button("Menu", "#b9c3ff", 300);
  private readonly legal = new Text({
    text: "Terms & Privacy: Perfect Drop saves your best score in this browser. No personal information is collected.",
    style: style(18, { fill: "#9aa6d6", fontWeight: "500" }),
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
    /** Dev only: decides when the bot drops (see sim/persona.ts). */
    private readonly autopilot?: (s: StackState) => boolean,
  ) {
    super(game);
    this.best = game.storage.get<number>("best", 0);
    this.state = initialStack(this.nextSeed());
    this.buildHud();
    this.root.addChild(this.tower, this.moving, this.hud, this.overlay);
    this.exposeState();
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
    const confirm = input.wasPressed("Space") || input.wasPressed("Enter");

    const auto = this.autopilot !== undefined && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((tap && this.playButton.contains(p)) || confirm || auto)) this.play();
        break;

      case "ready":
        if (tap || confirm || (auto && this.autopilot!(this.state))) {
          this.mode = "playing";
          this.overlay.visible = false;
          this.hint.visible = false;
          this.drawTower();
          this.drawMoving();
          this.updateHud();
          // Fall through to the first drop of the run.
          this.dropBlock();
        } else {
          // The block sweeps while the player decides when to drop the first one.
          step(this.state, dt);
        }
        break;

      case "playing":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.pause();
          break;
        }
        if (input.wasPressed("KeyM")) this.audio.toggleMute();
        if (tap || confirm || (this.autopilot && this.autopilot(this.state))) this.dropBlock();
        if (this.mode === "playing") step(this.state, dt);
        break;

      case "over":
        if (auto && this.modeTime > 2) {
          this.retry();
          break;
        }
        if (this.modeTime > 0.6 && tap) {
          if (this.retryButton.contains(p)) this.retry();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        break;

      case "paused":
        if (tap || confirm) this.resume();
        break;
    }

    if (this.mode === "playing" || this.mode === "ready") {
      this.drawMoving();
    }
  }

  /** Dev only: the sim state, for headless checks. */
  private exposeState(): void {
    if (import.meta.env.DEV) (window as unknown as { __perfectDrop: () => StackState }).__perfectDrop = () => this.state;
  }

  private nextSeed(): number {
    return Math.floor(Math.random() * 1_000_000);
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.state = initialStack(this.nextSeed());
    this.portal.gameplayStop();
    this.overlay.visible = true;
    this.showOverlay("Perfect Drop", "Drop each block onto the one below.\nA perfect drop keeps the block's width. Every block shrinks a little.");
    this.showButtons([this.playButton]);
    this.drawTower();
    this.moving.clear();
    this.hud.visible = false;
  }

  private play(): void {
    this.mode = "ready";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.hint.visible = true;
    this.hint.text = "Tap to drop the block";
    this.state = initialStack(this.nextSeed());
    this.newBest = false;
    this.portal.gameplayStart();
    this.drawTower();
    this.drawMoving();
    this.updateHud();
  }

  private dropBlock(): void {
    const result = drop(this.state);
    if (result === null) return;
    this.onDrop(result);
    this.drawTower();
    this.updateHud();
    if (this.state.status === "over") this.endRun();
  }

  private onDrop(result: DropResult): void {
    if (result === "perfect") this.sfx("perfect", "coin", 0.6);
    else if (result === "cut") this.sfx("drop", "click", 0.5);
    else this.sfx("miss", "lose", 0.6);
  }

  private endRun(): void {
    this.portal.gameplayStop();
    const score = this.state.score;
    if (score > this.best) {
      this.best = score;
      this.newBest = true;
      this.game.storage.set("best", this.best);
    }
    this.mode = "over";
    this.modeTime = 0;
    this.moving.clear();
    const head = this.state.last === "miss" ? "Missed!" : "Tower done";
    this.showOverlay(head, `Score ${score}   ·   Best ${this.best}\n${height(this.state)} ${height(this.state) === 1 ? "block" : "blocks"} · ${this.state.perfects} perfect${this.newBest ? "\nNew best!" : ""}`);
    this.showButtons([this.retryButton, this.menuButton]);
  }

  private retry(): void {
    this.play();
    this.mode = "ready";
  }

  private pause(): void {
    this.mode = "paused";
    this.overlay.visible = true;
    this.showOverlay("Paused", "Tap to resume");
    this.showButtons([]);
  }

  private resume(): void {
    this.mode = "playing";
    this.overlay.visible = false;
  }

  private buildHud(): void {
    this.scoreText.anchor.set(0.5, 0);
    this.scoreText.position.set(640, 24);
    this.bestText.position.set(24, 24);
    this.hint.anchor.set(0.5);
    this.hint.position.set(640, 80);
    this.legal.anchor.set(0.5, 1);
    this.legal.position.set(640, 718);
    // A dark strip keeps the Terms line readable when the tower reaches the bottom of the screen.
    const strip = new Graphics().rect(0, 694, 1280, 26).fill({ color: "#1b1040", alpha: 0.85 });
    this.hud.addChild(strip, this.scoreText, this.bestText, this.hint, this.legal);

    this.overlayDim.rect(0, 0, 1280, 720).fill({ color: "#0b0620", alpha: 0.7 });
    this.title.anchor.set(0.5);
    this.title.position.set(640, 170);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 300);
    this.overlay.addChild(this.overlayDim, this.title, this.body);
    for (const b of [this.playButton, this.retryButton, this.menuButton]) {
      this.overlay.addChild(b.root);
    }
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
  }

  /** Tower camera: blocks rise past the top of the screen, so the view follows the top block. */
  private camera(): number {
    return Math.max(0, height(this.state) * BLOCK_H - 360);
  }

  private blockY(index: number): number {
    return BASE_Y - index * BLOCK_H + this.camera();
  }

  private drawTower(): void {
    const g = this.tower.clear();
    this.state.blocks.forEach((b, i) => {
      const y = this.blockY(i);
      if (y > 760 || y < -BLOCK_H) return;
      const color = i === 0 ? "#5a4c7a" : PALETTE[(i - 1) % PALETTE.length]!;
      g.roundRect(b.left, y - BLOCK_H + 2, b.right - b.left, BLOCK_H - 2, 5).fill(color);
    });
  }

  private drawMoving(): void {
    const g = this.moving.clear();
    if (this.state.status !== "playing") return;
    const top = this.state.blocks[this.state.blocks.length - 1]!;
    const w = movingWidth(this.state);
    const y = this.blockY(this.state.blocks.length - 1) - BLOCK_H * 2.4;
    const color = PALETTE[(this.state.blocks.length - 1) % PALETTE.length]!;
    g.roundRect(this.state.x - w / 2, Math.min(DROP_Y, y) - BLOCK_H + 2, w, BLOCK_H - 2, 5).fill(color);
    // Guide line from the block down to the tower top, so the drop is easy to judge.
    const centre = (top.left + top.right) / 2;
    g.moveTo(centre, this.blockY(this.state.blocks.length - 1) - BLOCK_H).lineTo(centre, Math.min(DROP_Y, y)).stroke({ color: "#ffffff", alpha: 0.2, width: 2 });
  }
}
