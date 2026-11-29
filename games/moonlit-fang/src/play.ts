import { Backdrop, Button, MusicBed, MuteButton, Particles, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, drawGlow, drawLitCircle, drawPanel, hashSeed, objectRadius, PauseMenu, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { approach, fangScale, FloatTexts } from "./sim/fx";
import { command, initialRun, step, TUNING, columnAt, type RunState } from "./sim/run";
import { theme } from "./theme";

/**
 * title     title screen with Play
 * ready     the fang waits on a rooftop; the first tap starts the run
 * playing   running; a tap hops to the next roof above, a hold drops to the next roof below
 * over      score screen with Retry and Menu
 * paused    shared pause menu: Resume and Home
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
/** A lit window: the house colour darkened, so it reads as a hole, not as a light. */
const WINDOW = darken(ROOF, 0.45);
const BAT = C.danger;
const MOON = C.accent;
const FANG = C.primary;
/** Pixi particles take 0xRRGGBB numbers. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private sdkReady = false;
  private state: RunState = initialRun(1);
  private best: number;
  private newBest = false;
  /** One-button state: the current press already did its action (a drop, the run-starting tap, or a resume). */
  private dropped = false;
  private readonly mute: MuteButton;
  private readonly music: MusicBed;
  /** Ghost-hand demo of the first hop; shown once per device, at the start of the first run. */
  private readonly teach: TeachOverlay;
  private readonly shake = new Shake(10, 0, 2.5);
  private readonly particles = new Particles(200);
  private readonly floats = new FloatTexts(6);
  private readonly floatPool: Text[] = [];
  private readonly field = new Container();
  /** A press that landed on the mute button must not also hop (the hop fires on release). */
  private muteHeld = false;
  /** Displayed fang y (eases to the lane) and its speed, the post-landing squash, and whether it is mid-hop. */
  private fangY = LANE_Y[1]! - 22;
  private fangVy = 0;
  private squash = 0;
  private airborne = false;
  /** Seeded ruins scenery behind the field: far hills and moon, middle gabled roofline (far and middle only, so the roofs the fang runs on stay the loudest shapes). */
  private readonly backdrop = new Backdrop(theme, "ruins", hashSeed("moonlit-fang"), { w: 1680, horizon: 250, only: ["far", "mid"] });
  private readonly world = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly scoreText = new Text({ text: "0", style: displayStyle(theme, 64, { fill: C.accent, stroke: { color: C.ink, width: 6 } }) });
  private readonly bestText = new Text({ text: "", style: bodyStyle(theme, 30, { fill: C.textMuted }) });
  private readonly moonText = new Text({ text: "", style: bodyStyle(theme, 30, { fill: C.accent }) });
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: C.text, align: "center", stroke: { color: C.ink, width: 4 } }) });
  private readonly title = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: C.accent, stroke: { color: C.ink, width: theme.shape.outline } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", lineHeight: 40 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 320);
  private readonly retryButton = new Button(theme, "Retry", "primary", 300);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 300);
  private readonly pauseMenu = new PauseMenu(theme);
  private readonly panel = new Graphics();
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
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "moonlitFang");
    this.teach = new TeachOverlay(game.storage, "first-hop", { color: C.text, textColor: C.text, panelColor: C.ink, fontFamily: displayFamily(theme) });
    // Players with a saved best have already played; never demo to them.
    if (this.best > 0) this.teach.markTaught();
    this.buildHud();
    this.field.addChild(this.world, this.particles.root);
    // Mute is the last child, so it is visible and tappable on every screen.
    this.root.addChild(this.backdrop.root, this.field, this.hud, this.overlay, this.teach.root, this.pauseMenu.root, this.mute.root);
    this.layout();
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

  override resize(): void {
    this.layout();
  }

  private layout(): void {
    this.mute.place(this.game.viewWidth - 104, 12);
    // Top-centre holds the score and top-right the mute button, so Skip sits under the Best/Moons text.
    this.teach.placeSkip(24, 110);
  }

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    // The mute and Skip buttons are hit-tested first: a press on either is not a hop, drop, start, resume or button press.
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.muteHeld = true;
    } else if (input.pointerPressed && this.mode === "ready" && this.teach.skipContains(p)) {
      this.teach.skip();
      this.muteHeld = true;
    } else if (input.pointerPressed) this.muteHeld = false;
    if (!input.held && !input.pressed) this.muteHeld = false;
    const tap = input.pressed && !this.muteHeld;
    const auto = this.autopilot !== undefined && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((tap && this.playButton.contains(p)) || auto)) this.play();
        break;

      case "ready":
        if (tap || input.wasPressed("Space") || (auto && this.autopilot!(this.state) === -1)) {
          this.mode = "playing";
          this.hint.visible = false;
          this.teach.complete();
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
        const action = auto && this.autopilot ? this.autopilot(this.state) : this.muteHeld ? 0 : this.oneButton(input);
        if (action === -1) command(this.state, -1);
        else if (action === 1) command(this.state, 1);
        if (this.state.hopped) {
          this.sfx("hop", "click", 0.5);
          this.puff(-1);
        }
        if (this.state.fell) {
          this.sfx("drop", "click", 0.5);
          this.puff(1);
        }
        step(this.state, dt);
        if (this.state.pickedMoon) {
          this.sfx("moon", "coin", 0.6);
          this.moonPop();
        }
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

      case "paused": {
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        else if (tap) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
      }
    }

    // M works on every screen (the play-mode key used to be handled only while playing).
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // The demo shows only while the run waits for its first tap (never paused, never over an ad), and never blocks input.
    this.teach.root.visible = this.teach.active && this.mode === "ready" && !this.game.blocked;
    if (this.teach.root.visible) this.teach.update(dt);
    this.music.update(this.mode === "playing");
    this.updateFx(dt);
    this.draw();
  }

  // --- effects -------------------------------------------------------------

  private puff(dir: -1 | 1): void {
    const colors = [num(C.text), num(ROOF_EDGE)];
    this.particles.burst(PLAYER_X, LANE_Y[this.state.lane]! - 4, { count: 6, colors, speed: [40, 140], angle: dir < 0 ? Math.PI / 2 : -Math.PI / 2, spread: Math.PI, life: [0.2, 0.4], size: [2, 5], gravity: 200 });
  }

  private moonPop(): void {
    const y = LANE_Y[this.state.lane]! - 70;
    this.particles.burst(PLAYER_X + COL_W, y, { count: 10, colors: [num(MOON), num(C.text)], speed: [60, 220], life: [0.25, 0.5], size: [2, 5] });
    this.floats.add(`+${TUNING.pointsPerMoon}`, PLAYER_X + COL_W / 2, y - 20);
  }

  private burstFang(count: number, colors: number[]): void {
    this.particles.burst(PLAYER_X, this.fangY, { count, colors, speed: [80, 380], life: [0.4, 0.9], size: [3, 7], gravity: 300 });
  }

  private updateFx(dt: number): void {
    const target = LANE_Y[this.state.lane]! - 22;
    if (this.mode === "title" || this.mode === "ready") this.fangY = target;
    const prev = this.fangY;
    this.fangY = approach(this.fangY, target, dt);
    this.fangVy = dt > 0 ? (this.fangY - prev) / dt : 0;
    if (this.fangY !== target) this.airborne = true;
    else if (this.airborne) {
      this.airborne = false;
      this.squash = 1;
      if (this.mode === "playing") this.puff(1);
    }
    this.squash = Math.max(0, this.squash - dt * 6);

    this.shake.update(dt);
    this.shake.apply(this.field);
    this.particles.update(dt);
    this.floats.update(dt);
    while (this.floatPool.length < this.floats.list.length) {
      const t = new Text({ text: "", style: displayStyle(theme, 36, { fill: C.accent, stroke: { color: C.ink, width: 5 } }) });
      t.anchor.set(0.5);
      this.floatPool.push(t);
      this.field.addChild(t);
    }
    this.floatPool.forEach((t, i) => {
      const f = this.floats.list[i];
      t.visible = f !== undefined;
      if (!f) return;
      const pose = this.floats.pose(f);
      t.text = f.text;
      t.position.set(f.x, pose.y);
      t.alpha = pose.alpha;
    });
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
    this.teach.start([{ kind: "tap", at: { x: PLAYER_X + 90, y: LANE_Y[1]! - 70 }, label: "Tap to hop" }]);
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
    this.burstFang(40, [num(C.accent), num(C.primary), num(C.text)]);
    const score = this.finishRun();
    this.showOverlay(
      "Dawn breaks!",
      `You outran the night. +${TUNING.dawnBonus} bonus\nScore ${score}   ·   Best ${this.best}\n${Math.floor(this.state.x)} rooftops · ${this.state.moons} moons${this.newBest ? "\nNew best!" : ""}`,
    );
    this.showButtons([this.retryButton, this.menuButton]);
  }

  private onOver(): void {
    this.sfx("over", "lose", 0.6);
    this.shake.add(0.7);
    this.burstFang(26, [num(FANG), num(BAT), num(C.text)]);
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
    this.overlay.visible = false;
    this.pauseMenu.show(`Score ${this.state.score}`, this.game.viewWidth);
  }

  private resume(): void {
    this.mode = "playing";
    this.dropped = true; // the tap that resumed must not also hop on release
    this.portal.gameplayStart();
    this.pauseMenu.hide();
  }

  /** Pause menu, Home: abandon this run and go back to the title screen. */
  private goHome(): void {
    this.toTitle();
  }

  private toTitle(): void {
    this.mode = "title";
    this.pauseMenu.hide();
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
    this.bestText.position.set(24, 22);
    this.moonText.position.set(24, 60);
    this.hint.anchor.set(0.5);
    this.hint.position.set(640, 140);
    this.hud.addChild(this.scoreText, this.bestText, this.moonText, this.hint);

    this.overlayDim.rect(-640, 0, 2560, 720).fill({ color: C.overlay, alpha: 0.75 }); // Bleeds past the design width: the stage mask clips it, and on a view wider than 1280 (expand fit) it still covers the edge (#178).
    drawPanel(this.panel, theme, 190, 50, 900, 560);
    this.title.anchor.set(0.5);
    this.title.position.set(640, 140);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 305);
    this.overlay.addChild(this.overlayDim, this.panel, this.title, this.body);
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
          drawLitCircle(g, theme, x + COL_W / 2, LANE_Y[lane]! - 34, 16, BAT);
        }
      }
      if (col.moon >= 0) drawLitCircle(g, theme, x + COL_W / 2, LANE_Y[col.moon]! - 70, 11, MOON);
    }
    // The fang: a small round body on the current roof.
    // After a lost run the fang is replaced by the burst.
    if (this.mode === "over" && s.status === "over") return;
    const { sx, sy } = fangScale(this.fangVy, this.squash);
    const fy = this.fangY + 18 * (1 - sy);
    g.ellipse(PLAYER_X, fy, 18 * sx, 18 * sy).fill(FANG).stroke({ color: C.ink, width: theme.shape.outline });
    g.poly([PLAYER_X - 14 * sx, fy - 12 * sy, PLAYER_X - 24 * sx, fy - 26 * sy, PLAYER_X - 4 * sx, fy - 14 * sy]).fill(FANG).stroke({ color: C.ink, width: theme.shape.outline });
  }
}
