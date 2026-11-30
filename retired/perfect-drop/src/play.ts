import { Button, FixedStep, artPoly, artRect, artTexture, neonGrid, type Meta, MusicBed, MuteButton, Particles, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, displayStyle, drawPanel, objectRadius, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { theme } from "./theme";
import { teachShowing } from "./teach-gate";
import { createMeta, recordRun, seedFor, titleLine } from "./meta";
import { TUNING, canDrop, drop, height, initialStack, movingWidth, step, type DropResult, type StackState } from "./sim/stack";

/**
 * title     title screen with a Play button
 * playing   blocks sweep from the first tap on Play; a tap drops the block
 * falling   a missed block falls off the tower before the end screen
 * over      score screen with Retry and Menu
 * paused    pause overlay; tap to resume
 */
type Mode = "title" | "playing" | "falling" | "over" | "paused";

const BLOCK_H = 26;
const BASE_Y = 620;
const DROP_Y = 150;

/** Block colours, cycling per layer: seven theme materials chosen to stay apart on the purple background. */
const PALETTE = ["fire", "gold", "slime", "glow", "water", "crystal", "wood"].map((m) => theme.materials[m]!);
/** Pixi particles take 0xRRGGBB numbers. */
const num = (c: string): number => parseInt(c.replace("#", "").slice(0, 6), 16);
const GRAVITY = 2200;
const T = theme.colors;
const S = theme.scale;

/** A cut-off piece of block falling off the tower. */
interface Slice {
  x: number;
  y: number;
  w: number;
  vy: number;
  vx: number;
  rot: number;
  vrot: number;
  color: string;
}

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private sdkReady = false;
  private state: StackState;
  private best: number;
  private newBest = false;
  private readonly meta: Meta;
  /** True while the run is the daily tower (date seed, result goes on the daily and the share text). */
  private daily = false;
  private runBestStreak = 0;
  private shareText = "";
  private readonly fixed = new FixedStep();
  private readonly music: MusicBed;
  private readonly mute: MuteButton;
  private readonly teach: TeachOverlay;
  private readonly world = new Container();
  private readonly shake = new Shake(14, 0.01, 1.8, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
  private readonly particles = new Particles(300);
  private readonly backdrop = new Graphics();
  private readonly slices = new Graphics();
  private slicePieces: Slice[] = [];
  private streakPop = 0;
  private readonly streakText = new Text({ text: "", style: displayStyle(theme, 40, { fill: T.secondary, stroke: { color: T.ink, width: theme.shape.outline } }) });
  private readonly tower = new Graphics();
  private readonly moving = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly scoreText = new Text({ text: "0", style: displayStyle(theme, 64, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline } }) });
  private readonly bestText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center" }) });
  private readonly title = new Text({ text: "", style: displayStyle(theme, S.title, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 42, wordWrap: true, wordWrapWidth: 1120 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 320);
  private readonly retryButton = new Button(theme, "Retry", "primary", 300);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 300);
  /** The pause menu covers the whole view, so it is rebuilt when the view width changes (see placePauseMenu). */
  private pauseMenu = new PauseMenu(theme);
  private pauseMenuW = 1280;
  private readonly dailyButton = new Button(theme, "Loading…", "secondary", 320);
  private readonly shareButton = new Button(theme, "Copy result", "secondary", 300);
  private readonly metaText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center", lineHeight: 34 }) });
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
    /** Dev only: decides when the bot drops (see sim/persona.ts). */
    private readonly autopilot?: (s: StackState) => boolean,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "perfectDrop");
    this.teach = new TeachOverlay(game.storage, "first-drop", { color: T.text, textColor: T.text, panelColor: T.overlay });
    this.best = game.storage.get<number>("best", 0);
    this.meta = createMeta(game.storage);
    this.state = initialStack(this.nextSeed());
    this.buildHud();
    this.world.addChild(this.tower, this.moving, this.slices, this.particles.root);
    // Mute is the last child, so it is visible and tappable on every screen.
    this.root.addChild(this.backdrop, this.world, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
    this.exposeState();
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override resize(): void {
    // Dark neon floor: a faint line grid and scanlines behind the tower.
    const vw = this.game.viewWidth;
    this.backdrop.clear();
    neonGrid(this.backdrop, theme, 0, 0, vw, 720, 90, 0.06);
    artTexture(this.backdrop, theme, 0, 0, vw, 720);
    this.mute.place(this.game.viewWidth - 104, 12);
    this.placePauseMenu();
  }

  private placePauseMenu(): void {
    const vw = this.game.viewWidth;
    if (vw === this.pauseMenuW) return;
    const old = this.pauseMenu;
    const wasOpen = old.visible;
    const at = this.root.getChildIndex(old.root);
    this.pauseMenu = new PauseMenu(theme, { w: vw, h: 720 });
    this.pauseMenuW = vw;
    if (wasOpen) this.pauseMenu.show(this.pauseSubtitle());
    this.root.removeChild(old.root);
    this.root.addChildAt(this.pauseMenu.root, at);
  }

  private pauseSubtitle(): string {
    return this.daily ? "Daily tower" : "Perfect Drop";
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Call once the portal SDK is initialised; enables the Play button. */
  markReady(): void {
    this.sdkReady = true;
    this.playButton.setText("Play");
    this.dailyButton.setText("Daily tower");
  }

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    // A press on the mute button is never also a drop, a start or a resume.
    let tap = input.pressed;
    // Skip is hit-tested first; its press is a button press and never also a drop.
    if (input.pointerPressed && this.teach.skipContains(p)) {
      this.teach.skip();
      tap = false;
    } else if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      tap = false;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    const confirm = input.wasPressed("Space") || input.wasPressed("Enter");

    const auto = this.autopilot !== undefined && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (this.sdkReady && tap && this.dailyButton.contains(p)) this.play(true);
        else if (this.sdkReady && ((tap && this.playButton.contains(p)) || confirm || auto)) this.play(false);
        break;

      case "playing":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.pause();
          break;
        }
        if ((tap || confirm || (this.autopilot && this.autopilot(this.state))) && canDrop(this.state)) this.dropBlock();
        // The sweep runs on a fixed 60 Hz step, so it moves the same at any frame rate.
        if (this.mode === "playing") this.fixed.advance(Math.min(dt, 0.1), (h) => step(this.state, h));
        break;

      case "falling":
        if (this.modeTime >= TUNING.missPause) this.endRun();
        break;

      case "over":
        if (auto && this.modeTime > 2) {
          this.retry();
          break;
        }
        if (this.modeTime > 0.6 && tap) {
          if (this.retryButton.contains(p)) this.retry();
          else if (this.menuButton.contains(p)) this.toTitle();
          else if (this.daily && this.shareButton.contains(p)) this.copyShare();
        }
        break;

      case "paused":
        // Resume and Home are the only buttons (GamePix rejected a pause menu with no way home). A stray tap does
        // nothing; P, Esc, Space and Enter still resume.
        if (input.wasPressed("Escape") || input.wasPressed("KeyP") || confirm) this.resume();
        else if (tap) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
    }

    // Music only during a run, and not while an ad has the game blocked.
    this.music.update(this.mode === "playing" && !this.game.blocked);

    this.updateEffects(dt);
    if (this.mode === "playing") this.drawMoving();

    // Ghost hand: only during the live first run, never paused, falling or under an ad.
    const showTeach = teachShowing(this.mode, this.game.blocked, this.teach.active);
    this.teach.root.visible = showTeach;
    this.hint.visible = this.hint.visible && !this.teach.active;
    if (showTeach) this.teach.update(dt);
  }

  private updateEffects(dt: number): void {
    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    const g = this.slices.clear();
    const h = BLOCK_H - 2;
    for (const sl of this.slicePieces) {
      sl.vy += GRAVITY * dt;
      sl.y += sl.vy * dt;
      sl.x += sl.vx * dt;
      sl.rot += sl.vrot * dt;
      // Rotate about the slice centre.
      const cx = sl.x + sl.w / 2;
      const cy = sl.y + h / 2;
      const cos = Math.cos(sl.rot);
      const sin = Math.sin(sl.rot);
      const corners: [number, number][] = [[-sl.w / 2, -h / 2], [sl.w / 2, -h / 2], [sl.w / 2, h / 2], [-sl.w / 2, h / 2]];
      const pts = corners.flatMap(([px, py]) => [cx + px * cos - py * sin, cy + px * sin + py * cos]);
      artPoly(g, theme, pts, sl.color, { fill: 0.25, glow: 1 });
    }
    this.slicePieces = this.slicePieces.filter((sl) => sl.y < 800);
    if (this.streakPop > 0) this.streakPop = Math.max(0, this.streakPop - dt * 4);
    this.streakText.scale.set(1 + this.streakPop * 0.4);
  }

  /** Dev only: the sim state, for headless checks. */
  private exposeState(): void {
    if (import.meta.env.DEV) (window as unknown as { __perfectDrop: () => StackState }).__perfectDrop = () => this.state;
  }

  private nextSeed(): number {
    return seedFor(this.meta, this.daily);
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.daily = false;
    this.state = initialStack(this.nextSeed());
    this.portal.gameplayStop();
    this.overlay.visible = true;
    this.showOverlay("Perfect Drop", "Drop each block onto the one below.\nA perfect drop scores a bonus and cuts nothing. Every block shrinks a little.");
    this.metaText.text = titleLine(this.meta);
    this.showButtons([this.playButton, this.dailyButton]);
    this.drawTower();
    this.moving.clear();
    this.hud.visible = false;
  }

  private play(daily = false): void {
    this.daily = daily;
    this.runBestStreak = 0;
    // The tap on Play starts the sweep at once; there is no second "tap to drop" gate.
    this.mode = "playing";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.hint.visible = true;
    this.hint.text = "Tap to drop the block";
    // First run of a fresh save only: start() does nothing once taught.
    this.teach.start([{ kind: "tap", at: { x: 640, y: 430 }, label: "Tap to drop the block" }]);
    this.fixed.reset();
    this.slicePieces = [];
    this.particles.root.clear();
    this.streakText.text = "";
    this.state = initialStack(this.nextSeed());
    this.newBest = false;
    this.portal.gameplayStart();
    this.drawTower();
    this.drawMoving();
    this.updateHud();
  }

  private dropBlock(): void {
    const movingTop = this.movingTopY();
    const result = drop(this.state);
    if (result === null) return;
    this.hint.visible = false;
    this.teach.complete();
    this.runBestStreak = Math.max(this.runBestStreak, this.state.streak);
    this.onDrop(result);
    this.drawTower();
    this.updateHud();
    this.spawnEffects(result, movingTop);
    if (this.state.status === "over") {
      // Let the missed block fall before the end screen.
      this.mode = "falling";
      this.modeTime = 0;
      this.moving.clear();
    }
  }

  /** Top edge of the sweeping block on screen, before the drop moves the camera. */
  private movingTopY(): number {
    const y = this.blockY(this.state.blocks.length - 1) - BLOCK_H * 2.4;
    return Math.min(DROP_Y, y) - BLOCK_H + 2;
  }

  private spawnEffects(result: DropResult, movingTop: number): void {
    const top = this.state.blocks[this.state.blocks.length - 1]!;
    const idx = this.state.blocks.length - 1;
    const color = PALETTE[(idx - 1 + PALETTE.length) % PALETTE.length]!;
    const placedY = this.blockY(idx) - BLOCK_H + 2;
    if (result === "perfect") {
      this.particles.burst((top.left + top.right) / 2, placedY, { count: 22, colors: [num(T.accent), num(T.text), num(color)], speed: [120, 380], angle: -Math.PI / 2, spread: Math.PI * 1.2, gravity: 700, size: [3, 7] });
      this.shake.add(0.25);
      this.streakPop = 1;
    } else if (result === "cut" && this.state.cut) {
      this.addSlice(this.state.cut, placedY, color);
      this.shake.add(0.12);
    } else if (result === "miss" && this.state.cut) {
      this.addSlice(this.state.cut, movingTop, PALETTE[idx % PALETTE.length]!);
      this.shake.add(0.6);
    }
    this.streakText.text = this.state.streak >= 2 ? `${this.state.streak} perfect in a row` : "";
  }

  private addSlice(b: { left: number; right: number }, y: number, color: string): void {
    const dir = (b.left + b.right) / 2 < 640 ? -1 : 1;
    this.slicePieces.push({ x: b.left, y, w: b.right - b.left, vy: 0, vx: dir * 60, rot: 0, vrot: dir * 1.5, color });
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
    const rec = recordRun(this.meta, { score, height: height(this.state), perfects: this.state.perfects, bestStreak: this.runBestStreak }, this.daily);
    this.metaText.text = rec.lines.join("\n");
    this.shareText = this.daily
      ? this.meta.share({ title: "Perfect Drop daily", score, extra: [`${height(this.state)} blocks, ${this.state.perfects} perfect`] })
      : "";
    const head = this.state.last === "miss" ? "Missed!" : "Tower done";
    this.showOverlay(head, `Score ${score}   ·   Best ${this.best}\n${height(this.state)} ${height(this.state) === 1 ? "block" : "blocks"} · ${this.state.perfects} perfect${this.newBest ? "\nNew best!" : ""}`);
    // Daily: Retry, Menu and Copy result share one row; otherwise Retry and Menu are centred as a pair.
    if (this.daily) {
      this.retryButton.place(310, 500);
      this.menuButton.place(640, 500);
      this.shareButton.place(970, 500);
    } else {
      this.retryButton.place(470, 500);
      this.menuButton.place(810, 500);
    }
    this.showButtons(this.daily ? [this.retryButton, this.menuButton, this.shareButton] : [this.retryButton, this.menuButton]);
  }

  private retry(): void {
    this.play(this.daily);
  }

  /** Copy the daily result. Clipboard access can be blocked in a portal iframe, so failure is quiet. */
  private copyShare(): void {
    const text = this.shareText;
    const ok = (): void => {
      this.metaText.text = `${this.metaText.text}\nResult copied`;
    };
    try {
      void navigator.clipboard?.writeText(text).then(ok, () => undefined);
    } catch {
      // No clipboard: nothing to do.
    }
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.overlay.visible = false;
    this.pauseMenu.show(this.pauseSubtitle());
  }

  private resume(): void {
    this.mode = "playing";
    this.portal.gameplayStart();
    this.pauseMenu.hide();
    this.overlay.visible = false;
  }

  /** Pause menu, Home: abandon the tower and go back to the title screen, as the Menu button does. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  private buildHud(): void {
    this.scoreText.anchor.set(0.5, 0);
    this.scoreText.position.set(640, 16);
    this.bestText.position.set(24, 24);
    this.hint.anchor.set(0.5);
    this.hint.position.set(640, 215);
    this.streakText.anchor.set(0.5);
    this.streakText.position.set(640, 112);
    this.hud.addChild(this.scoreText, this.bestText, this.hint, this.streakText, this.teach.root);
    // Top-left below "Best": top-centre is the score, top-right is the mute button.
    this.teach.placeSkip(24, 64);

    this.overlayDim.rect(0, 0, 1280, 720).fill({ color: T.overlay, alpha: 0.75 });
    this.title.anchor.set(0.5);
    this.title.position.set(640, 160);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 290);
    // Legal lives in the overlay so it shows on the title screen (the HUD is hidden there).
    drawPanel(this.panel, theme, 50, 60, 1180, 540);
    this.metaText.anchor.set(0.5, 0);
    this.metaText.position.set(640, 372);
    this.overlay.addChild(this.overlayDim, this.panel, this.title, this.body, this.metaText);
    for (const b of [this.playButton, this.dailyButton, this.retryButton, this.menuButton, this.shareButton]) {
      this.overlay.addChild(b.root);
    }
    this.playButton.place(470, 500);
    this.dailyButton.place(810, 500);
    this.shareButton.place(640, 575);
    this.retryButton.place(470, 500);
    this.menuButton.place(810, 500);
  }

  private showOverlay(title: string, body: string): void {
    this.title.text = themeCase(theme, title);
    this.body.text = body;
    this.overlay.visible = true;
  }

  private showButtons(list: Button[]): void {
    for (const b of [this.playButton, this.dailyButton, this.retryButton, this.menuButton, this.shareButton]) b.root.visible = list.includes(b);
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

  /** One block: rounded by the theme's object rule, with the ink outline. */
  private block(g: Graphics, x: number, y: number, w: number, h: number, color: string): void {
    artRect(g, theme, x, y, w, h, objectRadius(theme, w, h), color, { fill: 0.28 });
  }

  private drawTower(): void {
    const g = this.tower.clear();
    this.state.blocks.forEach((b, i) => {
      const y = this.blockY(i);
      if (y > 760 || y < -BLOCK_H) return;
      const color = i === 0 ? T.secondary : PALETTE[(i - 1) % PALETTE.length]!;
      this.block(g, b.left, y - BLOCK_H + 2, b.right - b.left, BLOCK_H - 2, color);
    });
  }

  private drawMoving(): void {
    const g = this.moving.clear();
    if (this.state.status !== "playing") return;
    const top = this.state.blocks[this.state.blocks.length - 1]!;
    const w = movingWidth(this.state);
    const y = this.blockY(this.state.blocks.length - 1) - BLOCK_H * 2.4;
    const color = PALETTE[(this.state.blocks.length - 1) % PALETTE.length]!;
    this.block(g, this.state.x - w / 2, Math.min(DROP_Y, y) - BLOCK_H + 2, w, BLOCK_H - 2, color);
    // Guide line from the block down to the tower top, so the drop is easy to judge.
    const centre = (top.left + top.right) / 2;
    g.moveTo(centre, this.blockY(this.state.blocks.length - 1) - BLOCK_H).lineTo(centre, Math.min(DROP_Y, y)).stroke({ color: T.text, alpha: 0.3, width: 2 });
  }
}
