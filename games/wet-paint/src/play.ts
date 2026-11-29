import { Button, MusicBed, MuteButton, Particles, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, drawPanel, drawToyBlock, drawToyDisc, drawToyScenery, objectRadius, type Game, type GameAudio, type Meta, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { CAMPAIGN, generateLevel, type Level } from "./levels";
import { createMeta, dailyBoardSeed, dailyShare, recordWin, starsForUndos, streakLine, titleLine, isReturning } from "./meta";
import { move, neighbours, newState, openMoves, parseLevel, pos, undo, type WetState } from "./sim/grid";
import { POOL, STUCK_TRAUMA, stepSplash, undoPop, winSplash } from "./fx";
import { theme } from "./theme";
import { FIELD_H, FIELD_TOP, boardLayout, firstMoveSteps, shouldTeach, tileCenter } from "./teach";

/**
 * title     title screen with Play
 * playing   tap or drag across open tiles to step (one step per tile), or arrow keys; the tile you leave stays wet
 * won       every tile painted: stars, Next and Menu
 * stuck     no way on: Undo, Retry and Menu
 * paused    pause menu: Resume and Home (Home goes to the title screen)
 */
type Mode = "title" | "playing" | "won" | "stuck" | "paused";

/** Dev only: the bot. Given a state, returns the next tile to step to, or null. */
export type Autopilot = (s: WetState) => number | null;

// Tiles: dry floor is the lightest theme colour, wet tiles are the water blue (a hue change, not just a shade,
// so the two stay apart at a glance), walls are ink. Wet tiles also get a darker inner ring so they read as paint.
const colors = theme.colors;
const FLOOR = colors.onPrimary;
const WALL = colors.ink;
const WET = theme.materials.water!;
const WET_EDGE = darken(theme.materials.water!, 0.35);
const CURRENT = colors.accent;
const OPEN = colors.positive;

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private sdkReady = false;
  private levels: Level[] = CAMPAIGN;
  private levelIndex = 0;
  private level: Level = CAMPAIGN[0]!;
  private state!: WetState;
  private unlocked: number;
  private meta: Meta;
  /** True while today's daily board is open (not a campaign or endless level). */
  private isDaily = false;
  /** Text the Share button copies, set when a daily is won. */
  private shareText = "";
  private readonly mute: MuteButton;
  private readonly music: MusicBed;
  private readonly shake = new Shake(12, 0, 2.5, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
  private readonly particles = new Particles(POOL);
  private readonly world = new Container();
  private readonly grid = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly pauseMenu = new PauseMenu(theme);
  private readonly overlayDim = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: colors.accent }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: colors.text, align: "center", lineHeight: 42 }) });
  private readonly levelText = new Text({ text: "", style: displayStyle(theme, theme.scale.body, { fill: colors.text }) });
  private readonly paintText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: colors.textMuted }) });
  private readonly overlayPanel = new Graphics();
  private readonly playButton = new Button(theme, "Loading…", "primary", 320);
  private readonly nextButton = new Button(theme, "Next", "primary", 300);
  /** Title, for returning players only: today's daily board. */
  private readonly dailyButton = new Button(theme, "Daily board", "secondary", 320);
  private readonly shareButton = new Button(theme, "Share", "primary", 300);
  /** Undo during play (HUD, always visible in a level). */
  private readonly undoButton = new Button(theme, "Undo", "secondary", 220);
  /** Undo on the stuck screen (overlay). */
  private readonly stuckUndoButton = new Button(theme, "Undo", "secondary", 260);
  private readonly retryButton = new Button(theme, "Retry", "primary", 260);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 260);
  /** Tile the pointer was last over while held, so each tile entered gives at most one step. */
  private dragTile: number | null = null;
  /** After a press that started on a button or overlay, ignore the drag until release. */
  private dragLocked = false;
  /** Ghost-hand demo of the first move on level 1 of a fresh save; shown once per device. */
  private readonly teach: TeachOverlay;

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
    /** Dev only: the bot that walks the level. */
    private readonly autopilot?: Autopilot,
  ) {
    super(game);
    this.unlocked = game.storage.get<number>("unlocked", 0);
    this.meta = createMeta(game.storage);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "wetPaint");
    this.teach = new TeachOverlay(game.storage, "first-move", { color: colors.text, textColor: colors.text, panelColor: colors.surface, fontFamily: displayFamily(theme) });
    this.buildHud();
    this.world.addChild(this.grid, this.particles.root);
    // Mute is the last child, so it is visible and tappable on the title, level screens and in play.
    // Soft toy scenery: two shelves of fat blocks behind the board, drawn once.
    this.root.addChild(drawToyScenery(new Graphics(), theme, -200, 1480, 720, 420, 5513), this.world, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
    this.mute.place(1280 - 88 - 24, 20);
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
    // Saves may come from the portal's own backend, set just before this call.
    this.meta = createMeta(this.game.storage);
    this.sdkReady = true;
    this.playButton.setText("Play");
    if (this.mode === "title") this.toTitle();
  }

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    this.music.update(this.mode === "playing");
    let tap = input.pressed;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      tap = false;
      // The press may start a drag; it must not step the painter.
      this.dragLocked = true;
    }
    // Skip is a button: the press must not also step the painter or start a drag.
    if (input.pointerPressed && this.mode === "playing" && this.teach.skipContains(p)) {
      this.teach.skip();
      tap = false;
      this.dragLocked = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    const auto = this.autopilot !== undefined && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((tap && this.playButton.contains(p)) || auto)) this.startLevel(this.unlocked);
        else if (this.sdkReady && tap && this.dailyButton.root.visible && this.dailyButton.contains(p)) this.startDaily();
        break;

      case "playing": {
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.pause();
          break;
        }
        if (input.wasPressed("KeyZ") || (tap && this.undoButton.contains(p))) this.doUndo();
        if (!input.held) {
          this.dragTile = null;
          this.dragLocked = false;
        }
        const target = this.inputTarget(input.held && !this.dragLocked ? p : null, input);
        if (auto && this.autopilot) {
          const next = this.autopilot(this.state);
          if (next !== null) this.doMove(next);
        } else if (target !== null) {
          this.doMove(target);
        }
        break;
      }

      case "won":
        if (this.modeTime > 0.5 && tap) {
          if (this.shareButton.root.visible && this.shareButton.contains(p)) void this.share();
          else if (this.nextButton.root.visible && this.nextButton.contains(p)) this.nextLevel();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        if (auto && this.modeTime > 2) this.nextLevel();
        break;

      case "stuck":
        if (this.modeTime > 0.5 && tap) {
          if (this.stuckUndoButton.contains(p)) this.doUndo();
          else if (this.retryButton.contains(p)) this.startLevel(this.levelIndex, this.isDaily);
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        if (auto && this.modeTime > 1) this.doUndo();
        break;

      case "paused":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        else if (tap) {
          // Only the two buttons act; a tap anywhere else does nothing.
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
    }

    // Demo only while actually playing (not paused, which also covers ad breaks) and never while a drag is in progress.
    this.teach.root.visible = this.mode === "playing" && this.teach.active;
    if (this.teach.root.visible) this.teach.update(dt);
    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.draw();
  }

  /** Centre of a tile in design space. */
  private tileCentre(i: number): { x: number; y: number } {
    return tileCenter(i, this.state.board.w, this.state.board.h);
  }

  /** Which open tile the player tapped, or the arrow-key direction, if any. */
  private inputTarget(p: { x: number; y: number } | null, input: { wasPressed(code: string): boolean }): number | null {
    const open = openMoves(this.state);
    if (open.length === 0) return null;
    if (p) {
      // Tap or drag: one step per tile entered; non-adjacent (or wet) tiles are ignored.
      const t = this.tileAt(p.x, p.y);
      if (t === this.dragTile) return null;
      this.dragTile = t;
      return t !== null && open.includes(t) ? t : null;
    }
    const cur = pos(this.state);
    const w = this.state.board.w;
    const dirs: [string, number][] = [
      ["ArrowUp", -w],
      ["ArrowDown", w],
      ["ArrowLeft", -1],
      ["ArrowRight", 1],
    ];
    for (const [key, delta] of dirs) {
      if (!input.wasPressed(key)) continue;
      const t = cur + delta;
      if (open.includes(t) && neighbours(this.state.board, cur).includes(t)) return t;
    }
    return null;
  }

  private doMove(to: number): void {
    const before = this.state.status;
    if (!move(this.state, to)) return;
    this.teach.complete();
    this.sfx("step", "click", 0.5);
    const c = this.tileCentre(to);
    this.particles.burst(c.x, c.y, stepSplash(theme.materials.water!));
    if (this.state.status === "won" && before !== "won") this.onWon();
    else if (this.state.status === "stuck") this.onStuck();
  }

  private doUndo(): void {
    if (this.mode !== "playing" && this.mode !== "stuck") return;
    if (!undo(this.state)) return;
    this.sfx("undo", "click", 0.5);
    const c = this.tileCentre(pos(this.state));
    this.particles.burst(c.x, c.y, undoPop(theme.materials.water!));
    this.mode = "playing";
    this.dragLocked = true;
    this.overlay.visible = false;
  }

  private onWon(): void {
    this.portal.gameplayStop();
    this.sfx("win", "win", 0.7);
    this.particles.burst(640, FIELD_TOP + FIELD_H / 2, winSplash(theme.materials.water!, [colors.accent, colors.positive, colors.onPrimary]));
    const stars = this.stars();
    // The daily board is not saved with the level stars (a new id every day would grow the save).
    if (!this.isDaily) {
      const saved = this.game.storage.get<Record<string, number>>("stars", {});
      if ((saved[this.level.id] ?? 0) < stars) {
        saved[this.level.id] = stars;
        this.game.storage.set("stars", saved);
      }
      if (this.levelIndex >= this.unlocked && this.levelIndex < this.levels.length - 1) {
        this.unlocked = this.levelIndex + 1;
        this.game.storage.set("unlocked", this.unlocked);
      }
    }
    const kind = this.isDaily ? "daily" : this.levelIndex < this.levels.length ? "campaign" : "endless";
    const rec = recordWin(this.meta, { kind, levelId: this.level.id, undos: this.state.undos });
    this.shareText = this.isDaily ? dailyShare(this.meta, this.state.undos) : "";
    const lines = [`${"★".repeat(stars)}${"☆".repeat(3 - stars)}   ${this.state.undos} undo${this.state.undos === 1 ? "" : "s"}`];
    if (this.isDaily) lines.push(streakLine(this.meta, rec.streak));
    // One line for the first chip or achievement won; the buttons below keep their room.
    if (rec.lines[0]) lines.push(rec.lines[0]);
    this.mode = "won";
    this.modeTime = 0;
    this.showOverlay(this.isDaily ? "Daily board dry" : "Every tile dry", lines.filter((l) => l !== "").join("\n"));
    this.menuButton.place(810, 470);
    this.shareButton.place(470, 470);
    this.shareButton.setText("Share");
    this.showButtons(this.isDaily ? [this.shareButton, this.menuButton] : [this.nextButton, this.menuButton]);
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
    setTimeout(() => this.shareButton.setText("Share"), 1800);
  }

  private onStuck(): void {
    this.portal.gameplayStop();
    this.sfx("stuck", "lose", 0.6);
    this.shake.add(STUCK_TRAUMA);
    this.mode = "stuck";
    this.modeTime = 0;
    this.showOverlay("Stuck!", "No dry tile next to you.\nUndo a step, or retry the level.");
    this.menuButton.place(940, 470);
    this.showButtons([this.stuckUndoButton, this.retryButton, this.menuButton]);
  }

  /**
   * Stars: 3 with no undos, 2 with one, 1 with more. The plan said par = the
   * solver's best move count, but every full route has the same length (one
   * step per floor tile), so move count can't separate players; undos can.
   */
  private stars(): number {
    return starsForUndos(this.state.undos);
  }

  /** Today's daily board: the generator seeded by the date. Counts as an endless-sized level for the teach and save rules. */
  private startDaily(): void {
    this.startLevel(this.levels.length, true);
  }

  private startLevel(index: number, daily = false): void {
    this.isDaily = daily;
    this.levelIndex = index;
    this.level = daily ? generateLevel(dailyBoardSeed(this.meta)) : index < this.levels.length ? this.levels[index]! : generateLevel(1000 + index);
    this.state = newState(parseLevel([...this.level.rows]));
    this.mode = "playing";
    this.modeTime = 0;
    this.dragLocked = true;
    this.dragTile = null;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.portal.gameplayStart();
    if (shouldTeach(index, this.teach.progress.taught)) this.teach.start(firstMoveSteps(this.level.rows));
  }

  private nextLevel(): void {
    this.startLevel(this.levelIndex + 1);
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.hud.visible = false;
    this.grid.clear();
    this.overlay.visible = true;
    const returning = isReturning(this.meta, this.unlocked > 0);
    const extra = titleLine(this.meta, this.unlocked > 0);
    this.showOverlay("Wet Paint", `Walk every tile. Each tile you step on stays wet.\nYou can't step on wet paint. Undo costs you a star.${extra ? `\n${extra}` : ""}`);
    // A first-time player sees Play alone; a returning player also gets the daily board beside it.
    this.playButton.place(returning ? 470 : 640, 470);
    this.dailyButton.place(810, 470);
    this.showButtons(returning ? [this.playButton, this.dailyButton] : [this.playButton]);
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.overlay.visible = false;
    this.pauseMenu.show(this.levelText.text, this.game.viewWidth);
  }

  /** Pause menu, Home: abandon the level and go to the title screen, as the Menu button does. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  private resume(): void {
    this.mode = "playing";
    this.dragLocked = true;
    this.pauseMenu.hide();
    this.overlay.visible = false;
    this.portal.gameplayStart();
  }

  private buildHud(): void {
    this.levelText.position.set(28, 20);
    this.paintText.position.set(28, 66);
    this.undoButton.place(150, 640);
    this.teach.place(1280, 720);
    this.hud.addChild(this.levelText, this.paintText, this.undoButton.root, this.teach.root);

    this.overlayDim.rect(-640, 0, 2560, 720).fill({ color: colors.overlay, alpha: 0.75 }); // Bleeds past the design width: the stage mask clips it, and on a view wider than 1280 (expand fit) it still covers the edge (#178).
    this.title.anchor.set(0.5);
    this.body.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.title, this.body);
    for (const b of [this.playButton, this.dailyButton, this.shareButton, this.nextButton, this.retryButton, this.menuButton, this.stuckUndoButton]) this.overlay.addChild(b.root);
    this.playButton.place(640, 470);
    this.nextButton.place(470, 470);
    // Stuck screen shows three buttons (Undo, Retry, Menu); Menu is moved to the right end there.
    this.stuckUndoButton.place(340, 470);
    this.retryButton.place(640, 470);
  }

  /** Panel sized to its content (the pause menu is the shared core one). */
  private showOverlay(title: string, body: string): void {
    const w = 960;
    const h = 470;
    const top = 110;
    this.overlayPanel.clear();
    drawPanel(this.overlayPanel, theme, 640 - w / 2, top, w, h);
    this.title.position.set(640, top + 80);
    this.body.position.set(640, top + 225);
    this.title.text = title;
    this.body.text = body;
    this.overlay.visible = true;
  }

  private showButtons(list: Button[]): void {
    for (const b of [this.playButton, this.dailyButton, this.shareButton, this.nextButton, this.retryButton, this.menuButton, this.stuckUndoButton]) b.root.visible = list.includes(b);
  }

  /** Layout: the board is centred in the field area. */
  private layout(): { size: number; x0: number; y0: number } {
    return boardLayout(this.state.board.w, this.state.board.h);
  }

  /** The tile under a design-space point, or null. */
  private tileAt(x: number, y: number): number | null {
    const { size, x0, y0 } = this.layout();
    const c = Math.floor((x - x0) / size);
    const r = Math.floor((y - y0) / size);
    if (c < 0 || r < 0 || c >= this.state.board.w || r >= this.state.board.h) return null;
    return r * this.state.board.w + c;
  }

  private draw(): void {
    const g = this.grid.clear();
    const active = this.mode === "playing" || this.mode === "stuck" || this.mode === "won" || this.mode === "paused";
    this.hud.visible = active;
    this.undoButton.root.visible = this.mode === "playing";
    if (!active) return;

    const b = this.state.board;
    const { size, x0, y0 } = this.layout();
    const open = new Set(openMoves(this.state));
    const cur = pos(this.state);
    this.levelText.text = this.isDaily ? "Daily board" : this.levelIndex < this.levels.length ? `Level ${this.levelIndex + 1}` : `Endless ${this.levelIndex - this.levels.length + 1}`;
    this.paintText.text = `${this.state.path.length} / ${b.floorCount} painted · ${this.state.undos} undo${this.state.undos === 1 ? "" : "s"}`;

    for (let i = 0; i < b.w * b.h; i++) {
      const r = Math.floor(i / b.w);
      const c = i % b.w;
      const x = x0 + c * size;
      const y = y0 + r * size;
      const pad = 3;
      const tw = size - pad * 2;
      const rad = objectRadius(theme, tw, tw);
      if (!b.floor[i]) {
        // Walls are recessed slots in the board: flat ink, no lip and no gloss.
        g.roundRect(x + pad, y + pad, tw, tw, rad).fill(WALL);
        continue;
      }
      const wet = this.state.painted[i];
      // Soft toy direction: each floor tile is a painted block (lip, gloss, outline); the lip sits inside the tile's cell.
      const th = tw - theme.shape.lip;
      drawToyBlock(g, theme, x + pad, y + pad, tw, th, wet ? WET : FLOOR);
      if (wet) g.roundRect(x + pad + 12, y + pad + 12, tw - 24, th - 24, Math.max(4, rad - 8)).stroke({ color: WET_EDGE, width: 3 });
      if (open.has(i)) g.roundRect(x + pad + 14, y + pad + 14, tw - 28, th - 28, Math.max(4, rad - 10)).stroke({ color: OPEN, width: 4 });
      if (i === cur) drawToyDisc(g, theme, x + size / 2, y + size / 2 - theme.shape.lip / 2, size * 0.22, CURRENT);
    }
  }
}
