import { Button, MusicPlayer, inkRect, mix, MuteButton, Particles, PauseButton, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, ease, gameAudioHost, objectRadius, themeCase, type Game, type GameAudio, type Meta, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { SHAPES, SIZE, TRAY, fits, newGame, place, previewTurn, shapeSize, untilTurn, type GameState, type Grid, type PlaceResult, type Shape } from "./sim/board";
import { createMeta, dailyShare, isReturning, recordRun, seedFor, streakLine, titleLine, unlockShape } from "./meta";
import { SFX } from "./sfx";
import { teachDragStep } from "./teach-steps";
import { theme } from "./theme";

/**
 * title     rules and Play
 * playing   drag a piece from the tray onto the board
 * anim      a placement is resolving (clears, the turn); input is ignored
 * over      score screen
 */
type Mode = "title" | "playing" | "anim" | "paused" | "over";

const CELL = 80;
const BOARD_Y = 40;
const SLOT_W = 250;
const SLOT_H = 150;
const TRAY_CELL = 32;
/** The dragged piece floats this far above the finger so it stays visible. */
const LIFT = 130;
const T = theme.colors;
const S = theme.scale;
/** Seven piece colours from theme materials and roles (pairwise OKLab distance at least 0.1, checked). */
const COLOURS = [theme.materials.water, theme.materials.fire, theme.materials.grass, theme.materials.crystal, theme.materials.gold, T.primary, theme.materials.metal];
/** Pixi particles want numbers. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);
const EMPTY_A = T.surface;
const EMPTY_B = darken(T.surface, 0.12);

interface Step {
  at: number;
  run: () => void;
}

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private time = 0;
  private modeTime = 0;
  private sdkReady = false;
  private state: GameState;
  private best: number;
  private newBest = false;
  /** The grid as drawn. Lags the sim while a placement animates. */
  private shownGrid: Grid;
  private flashRows: number[] = [];
  private flashUntil = 0;
  private drag: { index: number } | null = null;
  private steps: Step[] = [];
  private turnAngle = 0;
  private tapConsumed = false;
  /** Which mode the pause menu returns to. */
  private pausedFrom: "playing" | "anim" = "playing";
  private pauseMenuW = 0;
  private seenHint = false;
  private meta: Meta;
  /** True while today's daily board is being played (the piece sequence is seeded by the date). */
  private isDaily = false;
  /** Per-run counters for the meta layer. */
  private runTurnClears = 0;
  private runNewShapes = 0;
  /** Text the Copy result button copies, set when a daily run ends. */
  private shareText = "";

  private readonly mute: MuteButton;
  private pauseMenu = new PauseMenu(theme);
  private readonly pauseButton = new PauseButton(T.text);
  /** A hidden tab opens the pause menu, as in the other games. */
  private readonly onVisibility = () => {
    if (document.hidden && this.canPause()) this.pause();
  };
  /** Ghost-hand demo of the first placement; shown once per device, only on a fresh save. */
  private readonly teach: TeachOverlay;
  /** Caption over the small "after the turn" board in the left column. */
  private readonly miniLabel = new Text({ text: "After the turn", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly music: MusicPlayer;
  private readonly breaks: RunBreaks;
  private readonly shake = new Shake(14, 0, 2.2);
  private readonly particles = new Particles(400);
  private readonly world = new Container();
  private readonly spin = new Container();
  private readonly gridG = new Graphics();
  private readonly overG = new Graphics();
  private readonly trayG = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  /** Title decoration: a few ink-sketched pieces either side of the text, out of the way of the buttons. */
  private readonly titleArt = new Graphics();
  private readonly scoreText = new Text({ text: "0", style: displayStyle(theme, 84, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline } }) });
  private readonly scoreLabel = new Text({ text: "score", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly bestText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly turnText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.accent, align: "center", lineHeight: 38 }) });
  private readonly notice = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.accent, align: "center" }) });
  private readonly title = new Text({ text: "", style: displayStyle(theme, S.title, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 42 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 340);
  /** Title, for returning players only: today's daily board. */
  private readonly dailyButton = new Button(theme, "Daily board", "secondary", 340);
  private readonly shareButton = new Button(theme, "Copy result", "secondary", 300);
  private readonly againButton = new Button(theme, "Play again", "primary", 300);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 300);
  private readonly hudMenu = new Button(theme, "Menu", "secondary", 230);

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.music = new MusicPlayer(gameAudioHost(audio));
    this.breaks = new RunBreaks(portal);
    this.best = game.storage.get<number>("best", 0);
    this.meta = createMeta(game.storage);
    this.seenHint = game.storage.get<boolean>("seenHint", false);
    this.teach = new TeachOverlay(game.storage, "first-place", { color: T.text, textColor: T.text, panelColor: T.surface, fontFamily: displayFamily(theme) });
    // Not a brand-new save: the player already knows how to place a piece.
    if (this.best > 0 || this.seenHint) this.teach.markTaught();
    this.state = newGame(this.seed());
    this.shownGrid = this.state.grid;
    this.build();
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.best = this.game.storage.get<number>("best", 0);
    // Saves may come from the portal's own backend, set just before this call.
    this.meta = createMeta(this.game.storage);
    this.sdkReady = true;
    this.playButton.setText("Play");
    if (this.mode === "title") this.toTitle();
  }

  override tapTargets(): TapTarget[] {
    if (this.mode === "paused") return [{ ...this.pauseMenu.resumeButton.bounds, label: "resume" }, { ...this.pauseMenu.homeButton.bounds, label: "home" }];
    if (this.mode !== "playing") return [];
    const out: TapTarget[] = [];
    this.state.tray.forEach((p, i) => {
      if (!p.used) out.push({ ...this.slotRect(i), label: "piece" });
    });
    return out;
  }

  /** Dev only: place the next unused piece at the first spot it fits. */
  devAuto(): void {
    if (this.mode !== "playing") return;
    for (let i = 0; i < TRAY; i++) {
      const p = this.state.tray[i]!;
      if (p.used) continue;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (fits(this.state.grid, p.shape, x, y)) return this.drop(i, x, y);
    }
  }

  // --- frame ---------------------------------------------------------------

  update(dt: number): void {
    // Everything that runs on these clocks (animation steps, the physics accumulator) stands still while paused.
    if (this.mode !== "paused") {
      this.time += dt;
      this.modeTime += dt;
    }
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);

    this.tapConsumed = false;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.tapConsumed = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // Skip is a button press: it never also starts a drag or a menu tap.
    if (input.pointerPressed && !this.tapConsumed && this.teach.skipContains(p)) {
      this.teach.skip();
      this.tapConsumed = true;
    }
    // The pause button is a button press too: it never also drags a piece or drops one.
    const onPause = input.pointerPressed && this.canPause() && this.pauseButton.contains(p);
    if (onPause) this.tapConsumed = true;
    const tap = input.pressed && !this.tapConsumed;
    let justPaused = false;
    if (this.canPause() && (onPause || input.wasPressed("Escape") || input.wasPressed("KeyP") || this.game.blocked)) {
      this.pause();
      justPaused = true;
    }
    this.pauseButton.root.visible = this.canPause();

    switch (this.mode) {
      case "paused":
        // Only the two buttons act; a tap anywhere else does nothing. P and Esc resume.
        if (!justPaused) {
          if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
          else if (input.pointerPressed && !this.tapConsumed) {
            const choice = this.pauseMenu.tapAt(p);
            if (choice === "resume") this.resume();
            else if (choice === "home") this.goHome();
          }
        }
        return;

      case "title":
        if (tap && this.sdkReady && this.playButton.contains(p)) this.play(false);
        else if (tap && this.sdkReady && this.dailyButton.root.visible && this.dailyButton.contains(p)) this.play(true);
        break;

      case "playing":
        if (tap && this.hudMenu.contains(p)) {
          this.toTitle();
          break;
        }
        if (tap && !this.drag) {
          const i = this.slotAt(p);
          if (i >= 0) this.drag = { index: i };
        }
        if (this.drag && (input.released || !input.held)) {
          const d = this.drag;
          this.drag = null;
          const a = this.anchorFor(d.index, p);
          if (a && fits(this.state.grid, this.state.tray[d.index]!.shape, a.x, a.y)) this.drop(d.index, a.x, a.y);
        }
        break;

      case "anim":
        this.runSteps();
        break;

      case "over":
        if (tap && this.modeTime > 0.6) {
          if (this.shareButton.root.visible && this.shareButton.contains(p)) void this.share();
          else if (this.againButton.contains(p)) void this.playAgain();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        break;
    }

    // Demo only while playing (not in anim, over or title) and not while the player is dragging; real dt.
    this.teach.root.visible = this.mode === "playing" && this.teach.active && !this.drag;
    if (this.teach.root.visible) this.teach.update(dt);

    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.draw(p);
  }

  override resize(): void {
    this.layout();
    this.teach.place(this.game.viewWidth, 720);
    if (this.mode === "playing" && this.teach.active) this.startTeach();
  }

  /** (Re)start the first-placement demo from the first unused tray piece. Does nothing once taught. */
  private startTeach(): void {
    const i = this.state.tray.findIndex((p) => !p.used);
    if (i < 0) return;
    const step = teachDragStep(this.state.grid, this.state.tray[i]!.shape, {
      boardX: this.boardX(),
      boardY: BOARD_Y,
      cell: CELL,
      lift: LIFT,
      slotCentre: { x: this.slotRect(i).x + SLOT_W / 2, y: this.slotRect(i).y + SLOT_H / 2 },
      viewHeight: 720,
    });
    if (step) this.teach.start([step]);
  }

  // --- flow ----------------------------------------------------------------

  private seed(): number {
    return seedFor(this.meta, this.isDaily);
  }

  private canPause(): boolean {
    return this.mode === "playing" || (this.mode === "anim" && this.steps.length > 0);
  }

  private pause(): void {
    this.pausedFrom = this.mode as "playing" | "anim";
    this.mode = "paused";
    this.drag = null;
    this.portal.gameplayStop();
    this.music.stop(0.3);
    this.pauseMenu.show(`Score ${this.scoreText.text}`);
  }

  /** Resume exactly where the player left off (no ad, no tap needed). */
  private resume(): void {
    this.mode = this.pausedFrom;
    this.pauseMenu.hide();
    this.portal.gameplayStart();
    if (!this.music.playing) this.music.play("blockSpin");
  }

  /** Pause menu, Home: abandon the run and go to the title screen, as the Menu button does. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  /** The pause menu covers the whole view, so it is rebuilt when the view width changes. */
  private placePauseMenu(): void {
    const vw = this.game.viewWidth;
    if (vw === this.pauseMenuW) return;
    this.pauseMenuW = vw;
    const old = this.pauseMenu;
    const wasOpen = old.visible;
    const at = this.root.children.indexOf(old.root);
    this.pauseMenu = new PauseMenu(theme, { w: vw, h: 720 });
    if (wasOpen) this.pauseMenu.show(`Score ${this.scoreText.text}`);
    if (at >= 0) {
      this.root.removeChild(old.root);
      this.root.addChildAt(this.pauseMenu.root, at);
    }
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.music.stop(1);
    this.drag = null;
    this.steps = [];
    this.hud.visible = false;
    this.world.visible = false;
    this.overlay.visible = true;
    this.title.text = themeCase(theme, "Block Spin");
    this.body.text = [
      "Drag pieces onto the board. Only full ROWS clear.",
      "After every third piece the whole board turns a quarter turn,",
      "so a column you build becomes a row. Plan the turn.",
      "",
      this.best > 0 ? `Best ${this.best}` : "",
      titleLine(this.meta, this.best > 0),
    ].join("\n");
    // A first-time player sees Play alone; a returning player also gets the daily board beside it.
    this.showButtons(isReturning(this.meta, this.best > 0) ? [this.playButton, this.dailyButton] : [this.playButton]);
    this.layout();
  }

  /** "Play again": every second run a commercial break comes first; after an ad the player taps Play for a fresh start. */
  private async playAgain(): Promise<void> {
    this.mode = "anim"; // input is ignored while the break runs
    if (await this.breaks.beforeNextRun()) this.toTitle();
    else this.play(this.isDaily);
  }

  private play(daily: boolean): void {
    this.isDaily = daily;
    this.runTurnClears = 0;
    this.runNewShapes = 0;
    this.state = newGame(this.seed());
    this.shownGrid = this.state.grid;
    this.newBest = false;
    this.flashRows = [];
    this.steps = [];
    this.turnAngle = 0;
    this.drag = null;
    this.mode = "playing";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.world.visible = true;
    this.notice.text = this.seenHint ? "" : "Only full rows clear. The board turns after every 3 pieces.";
    this.portal.gameplayStart();
    this.music.play("blockSpin");
    this.layout();
    this.teach.place(this.game.viewWidth, 720);
    this.startTeach();
  }

  /** Place a piece. The sim resolves everything now; the picture catches up step by step. */
  private drop(index: number, ax: number, ay: number): void {
    const shapeIndex = SHAPES.indexOf(this.state.tray[index]!.shape);
    const res = place(this.state, index, ax, ay);
    if (!res) return;
    this.teach.complete();
    // Meta: a shape that was part of a cleared row goes in the book; rows cleared by the turn are counted.
    if ((res.rows1.length > 0 || res.rows2.length > 0) && unlockShape(this.meta, shapeIndex)) this.runNewShapes += 1;
    this.runTurnClears += res.rows2.length;
    if (!this.seenHint && this.state.placed >= 3) {
      this.seenHint = true;
      this.game.storage.set("seenHint", true);
      this.notice.text = "";
    }
    this.audio.play(SFX.place);
    this.mode = "anim";
    this.queueSteps(res);
  }

  private queueSteps(r: PlaceResult): void {
    const steps: Step[] = [];
    let t = 0;
    const at = (delay: number, run: () => void) => steps.push({ at: (t += delay), run });
    at(0, () => {
      this.shownGrid = r.afterPlace;
    });
    if (r.rows1.length > 0) {
      at(0.02, () => this.flash(r.rows1));
      at(0.32, () => {
        this.burstRows(r.rows1, r.afterPlace);
        this.shownGrid = r.afterClear1;
        this.flashRows = [];
      });
    }
    if (r.turned) {
      at(0.2, () => {
        this.audio.play(SFX.turn);
        this.music.duck(0.5, 0.3, 0.6);
      });
      for (let k = 1; k <= 12; k++) at(0.04, () => (this.turnAngle = (Math.PI / 2) * ease.inOutQuad(k / 12)));
      at(0.04, () => {
        this.turnAngle = 0;
        this.shownGrid = r.afterTurn;
        this.shake.add(0.35);
      });
      if (r.rows2.length > 0) {
        at(0.1, () => this.flash(r.rows2));
        at(0.35, () => {
          this.burstRows(r.rows2, r.afterTurn);
          this.shownGrid = this.state.grid;
          this.flashRows = [];
          this.say("Turn clear!");
        });
      }
    }
    at(0.1, () => this.finishPlacement());
    this.steps = steps.map((s) => ({ ...s, at: this.time + s.at }));
  }

  private runSteps(): void {
    while (this.steps.length > 0 && this.steps[0]!.at <= this.time) this.steps.shift()!.run();
  }

  private finishPlacement(): void {
    this.shownGrid = this.state.grid;
    this.flashRows = [];
    this.turnAngle = 0;
    if (this.state.over) this.gameOver();
    else {
      this.mode = "playing";
      this.modeTime = 0;
    }
  }

  private flash(rows: number[]): void {
    this.flashRows = rows;
    this.audio.play(SFX.clear, { pitch: 1 + 0.12 * (rows.length - 1) });
  }

  private burstRows(rows: number[], grid: Grid): void {
    for (const y of rows) {
      for (let x = 0; x < SIZE; x++) {
        const c = this.cellCentre(x, y);
        const colour = COLOURS[((grid[y]![x] ?? 1) - 1) % COLOURS.length]!;
        this.particles.burst(c.x, c.y, { count: 6, colors: [num(colour), num(T.text)], speed: [100, 340], size: [3, 7], life: [0.3, 0.7], gravity: 500 });
      }
    }
    this.shake.add(0.15 + 0.12 * rows.length);
  }

  private gameOver(): void {
    this.portal.gameplayStop();
    this.music.stop(1);
    this.breaks.runEnded();
    if (this.state.score > this.best) {
      this.best = this.state.score;
      this.newBest = true;
      this.game.storage.set("best", this.best);
      this.audio.play(SFX.win);
    } else this.audio.play(SFX.lose);
    this.mode = "over";
    this.modeTime = 0;
    const rec = recordRun(this.meta, { score: this.state.score, placed: this.state.placed, turns: this.state.turns, turnClears: this.runTurnClears, newShapes: this.runNewShapes, daily: this.isDaily });
    this.shareText = this.isDaily ? dailyShare(this.meta, this.state.score, this.state.placed, this.state.turns) : "";
    // The first two meta lines (daily best or shape book, then streak or achievement) keep the buttons below their room.
    const extra = [...rec.lines.slice(0, 1), this.isDaily ? streakLine(this.meta, rec.streak) : "", ...rec.lines.slice(1, 2)].filter((l) => l !== "");
    this.title.text = themeCase(theme, "No room left");
    this.body.text = [`Score ${this.state.score}   ·   Best ${this.best}`, `${this.state.placed} pieces · ${this.state.turns} ${this.state.turns === 1 ? "turn" : "turns"}`, this.newBest ? "New best!" : "", ...extra].filter((l) => l !== "").join("\n");
    this.overlay.visible = true;
    this.hud.visible = false;
    this.shareButton.setText("Copy result");
    this.showButtons(this.isDaily ? [this.againButton, this.menuButton, this.shareButton] : [this.againButton, this.menuButton]);
    this.layout();
  }

  /** Copy (or share) the daily result. Clipboard access can be blocked in a portal iframe: then the button says so. */
  private async share(): Promise<void> {
    try {
      if (typeof navigator.share === "function" && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ text: this.shareText });
      else {
        await navigator.clipboard.writeText(this.shareText);
        this.shareButton.setText("Copied!");
      }
    } catch {
      this.shareButton.setText("Not copied");
    }
    setTimeout(() => this.shareButton.setText("Copy result"), 1800);
  }

  private say(text: string): void {
    this.notice.text = text;
    const keep = text;
    setTimeout(() => {
      if (this.notice.text === keep) this.notice.text = "";
    }, 1500);
  }

  private showButtons(list: Button[]): void {
    for (const b of [this.playButton, this.dailyButton, this.shareButton, this.againButton, this.menuButton]) b.root.visible = list.includes(b);
  }

  // --- layout and drawing --------------------------------------------------

  private boardX(): number {
    return this.game.viewWidth / 2 - (SIZE * CELL) / 2;
  }

  private cellCentre(x: number, y: number): { x: number; y: number } {
    return { x: this.boardX() + x * CELL + CELL / 2, y: BOARD_Y + y * CELL + CELL / 2 };
  }

  private slotRect(i: number): { x: number; y: number; w: number; h: number } {
    const right = this.boardX() + SIZE * CELL;
    const cx = right + (this.game.viewWidth - right) / 2;
    return { x: cx - SLOT_W / 2, y: 120 + i * (SLOT_H + 14), w: SLOT_W, h: SLOT_H };
  }

  private slotAt(p: { x: number; y: number }): number {
    for (let i = 0; i < TRAY; i++) {
      if (this.state.tray[i]!.used) continue;
      const r = this.slotRect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return i;
    }
    return -1;
  }

  /** Where the dragged piece's top-left cell lands for a pointer position, or null if off the board. */
  private anchorFor(index: number, p: { x: number; y: number }): { x: number; y: number } | null {
    const { w, h } = shapeSize(this.state.tray[index]!.shape);
    const left = p.x - (w * CELL) / 2;
    const top = p.y - LIFT - (h * CELL) / 2;
    const ax = Math.round((left - this.boardX()) / CELL);
    const ay = Math.round((top - BOARD_Y) / CELL);
    return ax > -w && ay > -h && ax < SIZE && ay < SIZE ? { x: ax, y: ay } : null;
  }

  private build(): void {
    this.spin.addChild(this.gridG);
    this.world.addChild(this.spin, this.overG, this.particles.root);
    this.scoreText.anchor.set(0.5, 0);
    this.scoreLabel.anchor.set(0.5, 0);
    this.bestText.anchor.set(0.5, 0);
    this.turnText.anchor.set(0.5, 0);
    this.notice.anchor.set(0.5, 0.5);
    this.miniLabel.anchor.set(0.5, 0);
    this.hud.addChild(this.miniLabel, this.scoreText, this.scoreLabel, this.bestText, this.turnText, this.notice, this.hudMenu.root, this.trayG, this.teach.root);
    this.title.anchor.set(0.5);
    this.body.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.titleArt, this.title, this.body, this.playButton.root, this.dailyButton.root, this.shareButton.root, this.againButton.root, this.menuButton.root);
    // Mute is the last child, so it is visible and tappable on every screen.
    this.hud.addChild(this.pauseButton.root);
    this.root.addChild(this.world, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
  }

  private layout(): void {
    const vw = this.game.viewWidth;
    const bx = this.boardX();
    this.overlayDim.clear().rect(0, 0, vw, 720).fill({ color: T.overlay, alpha: 0.8 });
    this.titleArt.clear();
    if (this.mode === "title") {
      const pieces: { cells: [number, number][]; x: number; y: number; colour: number }[] = [
        { cells: [[0, 0], [0, 1], [0, 2], [1, 2]], x: 64, y: 150, colour: 1 },
        { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], x: 150, y: 380, colour: 0 },
        { cells: [[0, 0], [1, 0], [2, 0], [1, 1]], x: vw - 64 - 168, y: 170, colour: 3 },
        { cells: [[0, 0], [0, 1], [1, 1], [1, 2]], x: vw - 64 - 112, y: 360, colour: 4 },
      ];
      for (const p of pieces) this.drawShape(this.titleArt, { cells: p.cells } as unknown as Shape, p.x, p.y, 56, COLOURS[p.colour]!);
    }
    this.title.position.set(vw / 2, 130);
    this.body.position.set(vw / 2, 330);
    // Play sits alone for a first-time player; a returning player has the daily board beside it.
    const returning = isReturning(this.meta, this.best > 0);
    this.playButton.place(returning ? vw / 2 - 190 : vw / 2, 540);
    this.dailyButton.place(vw / 2 + 190, 540);
    // A daily result has a third button, Copy result.
    const three = this.shareButton.root.visible;
    this.againButton.place(three ? vw / 2 - 320 : vw / 2 - 170, 520);
    this.menuButton.place(three ? vw / 2 : vw / 2 + 170, 520);
    this.shareButton.place(vw / 2 + 320, 520);
    const left = bx / 2;
    this.scoreText.position.set(left, 60);
    this.scoreLabel.position.set(left, 160);
    this.bestText.position.set(left, 200);
    this.turnText.position.set(left, 300);
    this.notice.position.set(vw / 2, BOARD_Y + SIZE * CELL + 22);
    this.hudMenu.place(left, 620);
    this.miniLabel.position.set(left, 404);
    this.mute.place(vw - 104, 12);
    this.pauseButton.place(vw - 204, 12);
    this.placePauseMenu();
    this.spin.pivot.set(bx + (SIZE * CELL) / 2, BOARD_Y + (SIZE * CELL) / 2);
    this.spin.position.copyFrom(this.spin.pivot);
  }

  private drawShape(g: Graphics, shape: Shape, left: number, top: number, cell: number, colour: string, alpha = 1): void {
    // Ink sketch: a solid piece is a washed, hatched ink cell; a ghost (alpha under 0.9) is the same cell as a thin outline
    // in a fainter ink, since a wash cannot be see-through.
    const solid = alpha >= 0.9;
    for (const [dx, dy] of shape.cells) {
      const faint = mix(T.overlay, colour, alpha);
      inkRect(g, theme, left + dx * cell + 2, top + dy * cell + 2, cell - 4, cell - 4, objectRadius(theme, cell - 4, cell - 4), colour, solid ? { seed: 11 + dx * 5 + dy * 3, hatch: cell > 40 ? 14 : 0 } : { wash: 0, ink: faint, width: 3, seed: 11 + dx * 5 + dy * 3 });
    }
  }

  private draw(pointer: { x: number; y: number }): void {
    const bx = this.boardX();
    const g = this.gridG.clear();
    // The slate board with a chalk frame; empty cells are only a faint chalk grid, full cells are washed ink.
    g.roundRect(bx - 10, BOARD_Y - 10, SIZE * CELL + 20, SIZE * CELL + 20, theme.shape.panel).fill(T.overlay);
    inkRect(g, theme, bx - 10, BOARD_Y - 10, SIZE * CELL + 20, SIZE * CELL + 20, theme.shape.panel, T.textMuted, { wash: 0, width: 3, seed: 5 });
    for (let i = 1; i < SIZE; i++) g.moveTo(bx + i * CELL, BOARD_Y + 6).lineTo(bx + i * CELL, BOARD_Y + SIZE * CELL - 6).moveTo(bx + 6, BOARD_Y + i * CELL).lineTo(bx + SIZE * CELL - 6, BOARD_Y + i * CELL);
    g.stroke({ color: T.textMuted, width: 1.5, alpha: 0.28 });
    const cellR = objectRadius(theme, CELL - 4, CELL - 4);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const v = this.shownGrid[y]![x]!;
        const l = bx + x * CELL;
        const t = BOARD_Y + y * CELL;
        if (v !== 0) inkRect(g, theme, l + 2, t + 2, CELL - 4, CELL - 4, cellR, COLOURS[(v - 1) % COLOURS.length]!, { seed: x * 13 + y * 7 + v, hatch: 14 });
      }
    }
    for (const y of this.flashRows) {
      const k = Math.sin(((this.time * 18) % (Math.PI * 2)) / 2) ** 2;
      g.roundRect(bx, BOARD_Y + y * CELL, SIZE * CELL, CELL, cellR).fill({ color: T.text, alpha: 0.45 + 0.4 * k });
    }
    this.spin.rotation = this.turnAngle;

    // Tray and drag overlay.
    const o = this.overG.clear();
    const tr = this.trayG.clear();
    this.state.tray.forEach((piece, i) => {
      const r = this.slotRect(i);
      tr.roundRect(r.x, r.y, r.w, r.h, theme.shape.panel).fill({ color: T.overlay, alpha: piece.used ? 0.12 : 0.3 });
      if (!piece.used) inkRect(tr, theme, r.x, r.y, r.w, r.h, theme.shape.panel, T.textMuted, { wash: 0, width: 2.5, seed: 31 + i });
      if (piece.used) return;
      const dragging = this.drag?.index === i;
      const { w, h } = shapeSize(piece.shape);
      const colour = COLOURS[this.colourIndex(piece.shape)]!;
      this.drawShape(tr, piece.shape, r.x + r.w / 2 - (w * TRAY_CELL) / 2, r.y + r.h / 2 - (h * TRAY_CELL) / 2, TRAY_CELL, colour, dragging ? 0.25 : 1);
    });
    if (this.drag) {
      const piece = this.state.tray[this.drag.index]!;
      const { w, h } = shapeSize(piece.shape);
      const colour = COLOURS[this.colourIndex(piece.shape)]!;
      const a = this.anchorFor(this.drag.index, pointer);
      if (a && fits(this.state.grid, piece.shape, a.x, a.y)) {
        // Ghost where it would land.
        this.drawShape(o, piece.shape, bx + a.x * CELL, BOARD_Y + a.y * CELL, CELL, T.text, 0.3);
      }
      this.drawShape(o, piece.shape, pointer.x - (w * CELL) / 2, pointer.y - LIFT - (h * CELL) / 2, CELL, colour, 0.92);
    }

    // Small board: how it will sit after the turn (with the dragged piece placed, if it fits). Rows that would clear glow.
    {
      const piece = this.drag ? this.state.tray[this.drag.index]! : null;
      const a = this.drag && piece ? this.anchorFor(this.drag.index, pointer) : null;
      const pv = (piece && a ? previewTurn(this.state.grid, piece.shape, a.x, a.y) : null) ?? previewTurn(this.state.grid);
      const MC = 14;
      const mx = bx / 2 - (SIZE * MC) / 2;
      const my = 448;
      tr.roundRect(mx - 6, my - 6, SIZE * MC + 12, SIZE * MC + 12, 8).fill({ color: T.overlay, alpha: 0.6 });
      if (pv) {
        for (let y = 0; y < SIZE; y++) {
          for (let x = 0; x < SIZE; x++) {
            const v = pv.grid[y]![x]!;
            tr.rect(mx + x * MC + 1, my + y * MC + 1, MC - 2, MC - 2).fill(v === 0 ? EMPTY_A : COLOURS[(v - 1) % COLOURS.length]!);
          }
        }
        for (const y of pv.rows) tr.rect(mx, my + y * MC, SIZE * MC, MC).fill({ color: T.text, alpha: 0.55 });
      }
    }
    this.scoreText.text = String(this.state.score);
    this.bestText.text = `Best ${this.best}`;
    const left = untilTurn(this.state);
    this.turnText.text = `Board turns after\n${left} more ${left === 1 ? "piece" : "pieces"}\n${"●".repeat(left)}${"○".repeat(TRAY - left)}`;
  }

  private colourIndex(shape: Shape): number {
    // Same colour the shape gets on the board.
    return this.shapeIndex(shape) % COLOURS.length;
  }

  private shapeIndex(shape: Shape): number {
    return SHAPES.indexOf(shape);
  }
}

