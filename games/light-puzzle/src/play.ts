import { Button, EndPanel, MusicBed, MuteButton, Particles, Scene, Shake, bodyStyle, darken, displayStyle, drawPanel, itchLinks, openLink, type Game, type GameAudio, type Meta } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { dailyLevel, dayKey, recordDaily } from "./daily";
import { createMeta, dailyLine, dailyShare, dailyStreakLine, recordSolveMeta } from "./meta";
import { drawBackdrop, drawBoardShadow, drawMotes } from "./backdrop";
import { endGoal } from "./goal";
import { LEADERBOARD_ID, LeaderboardPanel } from "./leaderboard";
import { LEVELS } from "./levels";
import { hasSeenHint, loadProgress, markHintSeen, recordAttempt, recordHint, recordSolve, recordTime, saveProgress, type Progress } from "./progress";
import { BoardView, COLOR_HEX } from "./render";
import { levelStars, maxStars, nextGate, starsFor, totalStars, worldOpen } from "./stars";
import { TUNING, applyMove, initialBoard, isLegal, pieceAt, trace } from "./sim/board";
import { solve } from "./sim/solver";
import type { Board, Level, Move, TraceResult } from "./sim/types";
import { theme } from "./theme";
import { HintCard, IconButton } from "./ui";

/**
 * title     title screen with Play (Play -> playBreak)
 * select    level select grid
 * leaderboard  the Playgama total-stars list over the select screen (only where the portal has one)
 * ready    level on screen, waiting for a tap before play (after Play or any ad)
 * playing   player is solving; gameplayStart sent on their first input
 * won       short pause so the lit lanterns register, then complete
 * complete  level-complete overlay: Next / Levels (commercialBreak here only)
 * paused    paused overlay: Resume / Levels
 * busy      waiting on an ad; ignores input
 */
type Mode = "title" | "select" | "leaderboard" | "ready" | "playing" | "won" | "complete" | "paused" | "busy";

const WON_PAUSE_S = 0.7;
/** HUD text floor in design px (the shared minimum is 31). */
const HUD_TEXT = 32;
/** True when the player asked their system for less motion: no win shake or board pop, no blinking prompts. */
const reducedMotion = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const CONFIRM_KEYS = ["Enter", "NumpadEnter", "Space"] as const;
const KEY_DIRS: readonly { keys: readonly string[]; dx: number; dy: number }[] = [
  { keys: ["ArrowLeft", "KeyA"], dx: -1, dy: 0 },
  { keys: ["ArrowRight", "KeyD"], dx: 1, dy: 0 },
  { keys: ["ArrowUp", "KeyW"], dx: 0, dy: -1 },
  { keys: ["ArrowDown", "KeyS"], dx: 0, dy: 1 },
];
const HUD_H = 136;
/** Top of the level-select grid: clear of the title, the star count and the two caption lines (gate and daily streak). */
const GRID_TOP = 172;
/** Win celebration: flash and pulse fade over this many seconds. */
const WIN_FX_S = 0.5;
/** Undo/restart captions go away once this many levels are solved, even if never used. */
const CAPTION_LEVELS = 3;
const { colors, materials, scale } = theme;
/** Earned and empty star colours (the empty one is a dim shade of the button/panel behind it). */
const STAR_ON = materials.gold!;

/** Playgama forbids the Esc key (rule 1.5.2); pause stays on P and the pause button. */
const NO_ESCAPE = import.meta.env.VITE_PORTAL === "playgama";

export class PlayScene extends Scene {
  private progress: Progress;
  private readonly view = new BoardView();
  private mode: Mode = "title";
  private level!: Level;
  private levelIndex = 0;
  /** Date key (YYYY-MM-DD) while the daily puzzle is open, else null. */
  private daily: string | null = null;
  private board: Board = [];
  private history: Board[] = [];
  /**
   * Moves made on this attempt. Undo does not take one back (so undo-and-retry cannot reach 3 stars); Restart starts a
   * fresh attempt at 0. The counter shown and the stars use this, not the undo history length.
   */
  private moveCount = 0;
  /** A hint was used on this level since it opened (Restart does not clear it): the solve then earns at most 2 stars. */
  private hinted = false;
  /** Keyboard cursor (cell) and whether it is shown; a loose piece picked up with E travels with it. */
  private cursor = { x: 0, y: 0 };
  private cursorOn = false;
  private carry = -1;
  private readonly cursorGfx = new Graphics();
  private tr!: TraceResult;
  private time = 0;
  private levelTime = 0;
  private wonTimer = 0;
  private gameplayOn = false;
  /** Background music: the shared `beamBlend` preset, on from the first move until the level ends or the game pauses. */
  private readonly music: MusicBed;
  private sdkReady = false;
  private hint: Move | undefined;
  private hintTimer = 0;
  /** Press in progress on a piece: which one, where it started, and whether it became a drag. */
  private press: { piece: number; x: number; y: number; drag: boolean } | null = null;
  private pointer = { x: 0, y: 0 };
  /** True when this frame's tap was the mute button's, so nothing else reacts to it. */
  private tapConsumed = false;
  private muteOnPlay: boolean | null = null;
  /** Win juice: 1 right after a solve, fading to 0. */
  private winFx = 0;
  private readonly shake = new Shake(14, 0, 2.5);
  private readonly particles = new Particles(240);

  // Screens
  private readonly titleLayer = new Container();
  private readonly selectLayer = new Container();
  private readonly playLayer = new Container();
  private readonly overlay = new Container();
  private readonly bg = new Graphics();
  /** Drifting light motes, over the backdrop and under every screen. */
  private readonly motes = new Graphics();
  /** Shadow and under-glow for the board plate, first child of the play layer. */
  private readonly boardShadow = new Graphics();

  private readonly titleArt = new Graphics();
  private readonly titleText = new Text({ text: "Beam Blend", style: displayStyle(theme, scale.title, { fill: colors.accent }) });
  private readonly titleTag = new Text({
    text: "Turn the mirrors. Mix the light. Light every lantern.",
    style: bodyStyle(theme, 36, { fill: colors.textMuted, align: "center", wordWrap: true, wordWrapWidth: 900 }),
  });
  private readonly playButton = new Button(theme, "Play", "primary", 300, 96);

  private readonly selectTitle = new Text({ text: "Choose a level", style: displayStyle(theme, 44) });
  private readonly selectBack = new IconButton(theme, "back");
  private readonly levelButtons: Button[] = LEVELS.map((_, i) => new Button(theme, String(i + 1), "secondary", 100, 92));
  private readonly levelMarks = new Graphics();
  private readonly levelRects: { x: number; y: number; w: number; h: number }[] = [];
  private readonly dailyButton = new Button(theme, "Daily", "primary", 200, 88);
  /** Playgama only (#309): shown on the select screen when `portal.leaderboardSupported()`. */
  private readonly leaderboardButton = new Button(theme, "Leaderboard", "secondary", 300, 88);
  private readonly leaderboard = new LeaderboardPanel(theme);
  private readonly dailyText = new Text({ text: "", style: bodyStyle(theme, scale.caption, { fill: colors.textMuted }) });
  private readonly starsText = new Text({ text: "", style: displayStyle(theme, scale.body, { fill: STAR_ON }) });
  private readonly gateText = new Text({ text: "", style: bodyStyle(theme, scale.caption, { fill: colors.textMuted }) });

  private readonly levelText = new Text({ text: "", style: displayStyle(theme, scale.body) });
  private readonly movesText = new Text({ text: "", style: bodyStyle(theme, HUD_TEXT, { fill: colors.textMuted }) });
  private readonly tipText = new Text({ text: "", style: bodyStyle(theme, 34, { fill: colors.accent }) });
  private readonly pauseButton = new IconButton(theme, "pause");
  private readonly undoButton = new IconButton(theme, "undo");
  private readonly restartButton = new IconButton(theme, "restart");
  private readonly mute: MuteButton;
  /** Result-screen extras: stars towards the next world, and (itch only) Rate and More games links. */
  private readonly end: EndPanel;
  private readonly hintButton = new Button(theme, "Hint", "secondary", 206, 88);
  private readonly undoCaption = new Text({ text: "Undo", style: bodyStyle(theme, 26, { fill: colors.textMuted }) });
  private readonly restartCaption = new Text({ text: "Restart", style: bodyStyle(theme, 26, { fill: colors.textMuted }) });
  /** Level 1: the goal as a picture (beam in, lantern lit). */
  private readonly goalCard = new HintCard(theme, 360, 88, "Light the\nlantern", 180, (g, _w, h) => {
    const red = COLOR_HEX[1]!;
    g.roundRect(18, h / 2 - 20, 40, 40, 16).fill(colors.ink).roundRect(18, h / 2 - 20, 40, 40, 16).stroke({ color: red, width: 3 });
    g.poly([50, h / 2, 40, h / 2 - 8, 40, h / 2 + 8]).fill(red);
    g.moveTo(62, h / 2).lineTo(120, h / 2).stroke({ color: red, width: 5, cap: "round" });
    g.circle(146, h / 2, 26).fill({ color: red, alpha: 0.25 }).circle(146, h / 2, 17).fill(red);
  }, 30);
  /** First level with loose tiles: how to move them. */
  private readonly looseCard = new HintCard(theme, 780, 60, "Drag a square tile to an empty cell", 90, (g, _w, h) => {
    const cy = h / 2;
    g.roundRect(16, cy - 15, 30, 30, 12).fill(colors.secondary);
    g.moveTo(22, cy + 8).lineTo(40, cy - 8).stroke({ color: colors.text, width: 3, cap: "round" });
    g.moveTo(54, cy).lineTo(72, cy).stroke({ color: colors.text, width: 3, cap: "round" });
    g.poly([80, cy, 70, cy - 7, 70, cy + 7]).fill(colors.text);
  }, 30);

  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private overlayCompact = false;
  private readonly overlayStars = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: displayStyle(theme, scale.title, { fill: colors.accent }) });
  private readonly overlayBody = new Text({ text: "", style: bodyStyle(theme, scale.body, { align: "center" }) });
  private readonly overlayPrompt = new Text({ text: "", style: displayStyle(theme, scale.button, { fill: colors.accent }) });
  private readonly primaryButton = new Button(theme, "Next", "primary", 260, 88);
  private readonly secondaryButton = new Button(theme, "Levels", "secondary", 220, 88);
  private readonly shareButton = new Button(theme, "Share", "secondary", 220, 88);
  /** Text the Share button copies, set when a daily is solved. */
  private shareText = "";
  private meta: Meta;

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  /** Decides when a level clear is followed by a mid-roll (every second clear, 90 s gap, never on pause). */
  private readonly breaks: RunBreaks;

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev only: level to open after Play (0-based). */
    private readonly devLevel?: number,
  ) {
    super(game);
    this.breaks = new RunBreaks(portal);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "beamBlend");
    this.end = new EndPanel(theme);
    this.progress = loadProgress(game.storage);
    this.meta = createMeta(game.storage);
    this.build();
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.showTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Call once the portal SDK is initialised; enables Play. */
  markReady(): void {
    // Saves may come from the portal's own backend, set just before this call.
    this.progress = loadProgress(this.game.storage);
    this.meta = createMeta(this.game.storage);
    this.sdkReady = true;
    this.submitStars(); // a player who already has stars joins the leaderboard without having to solve a level first
    this.playButton.setEnabled(true);
    this.playButton.setText("Play");
  }

  /** Dev only: play the solver's solution from the current board. */
  devSolve(): void {
    if (this.mode !== "playing") return;
    for (const m of solve(this.level, this.board).path) this.doMove(m);
  }

  update(dt: number): void {
    this.music.update(this.gameplayOn);
    this.time += dt;
    const input = this.game.input;
    this.pointer = this.game.toDesign(input.pointer.x, input.pointer.y);
    const p = this.pointer;
    // The mute button works on every screen. A tap on it is handled here and hidden from the rest,
    // so it never starts play, presses a button underneath or turns a piece.
    this.syncMute();
    this.tapConsumed = false;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.tapConsumed = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    const tap = input.pressed && !this.tapConsumed;
    if (this.game.blocked && this.mode === "playing") this.pause();

    switch (this.mode) {
      case "title":
        if ((tap && this.playButton.contains(p)) || this.confirmKey()) void this.onPlay();
        break;

      case "select":
        if (!tap) break;
        if (this.selectBack.contains(p)) this.showTitle();
        else if (this.dailyButton.contains(p)) this.openDaily();
        else if (this.leaderboardButton.root.visible && this.leaderboardButton.contains(p)) this.openLeaderboard();
        else {
          const i = this.levelButtons.findIndex((b) => b.contains(p));
          // Picking a level is the tap that starts play; gameplayStart comes with the first move.
          if (i >= 0) this.openLevel(i, false);
        }
        break;

      case "leaderboard":
        if (this.confirmKey() || (tap && this.leaderboard.closeContains(p))) this.closeLeaderboard();
        break;

      case "ready":
        if (tap) {
          this.overlay.visible = false;
          this.mode = "playing";
          this.startGameplay();
        }
        break;

      case "playing":
        this.levelTime += dt;
        this.updatePlaying(dt);
        break;

      case "won":
        this.wonTimer -= dt;
        if (this.wonTimer <= 0) this.showComplete();
        break;

      case "complete": {
        if (this.confirmKey()) {
          void this.afterComplete(true);
          break;
        }
        if (!tap) break;
        const link = this.end.linkAt(p);
        if (link) openLink(link);
        else if (this.shareButton.root.visible && this.shareButton.contains(p)) void this.share();
        else if (this.primaryButton.contains(p)) void this.afterComplete(true);
        else if (this.secondaryButton.contains(p)) void this.afterComplete(false);
        break;
      }

      case "paused":
        if ((!NO_ESCAPE && input.wasPressed("Escape")) || input.wasPressed("KeyP") || (tap && this.primaryButton.contains(p)) || this.confirmKey()) this.resume();
        else if (tap && this.secondaryButton.contains(p)) this.toMenuFromPause();
        break;

      case "busy":
        break;
    }

    drawMotes(this.motes, this.game.viewWidth, this.game.designHeight, this.time, reducedMotion());
    if (this.playLayer.visible) this.drawPlay(dt);
    if (this.titleLayer.visible) this.drawTitleArt();
    const blink = 0.65 + 0.35 * Math.sin(this.time * 4);
    const calm = reducedMotion();
    if (this.overlay.visible) this.overlayPrompt.alpha = calm ? 1 : blink;
    if (this.tipText.visible) this.tipText.alpha = calm ? 1 : 0.8 + 0.2 * Math.sin(this.time * 3);
  }

  // --- playing input ----------------------------------------------------

  private updatePlaying(dt: number): void {
    const input = this.game.input;
    const p = this.pointer;
    if (this.hintTimer > 0 && (this.hintTimer -= dt) <= 0) this.hint = undefined;

    if ((!NO_ESCAPE && input.wasPressed("Escape")) || input.wasPressed("KeyP")) return this.pause();
    if (input.wasPressed("KeyZ")) return this.undo();
    if (input.wasPressed("KeyR")) return this.restart();
    if (input.wasPressed("KeyH")) return void this.useHint();
    if (this.updateKeyboard()) return;

    if (input.pressed) {
      this.startGameplay();
    }
    if (input.pointerPressed && !this.tapConsumed) {
      this.cursorOn = false;
      this.carry = -1;
      if (this.pauseButton.contains(p)) return this.pause();
      if (this.goalCard.hit(p)) return this.dismissHint("goal");
      if (this.looseCard.hit(p)) return this.dismissHint("loose");
      if (this.undoButton.contains(p)) return this.undo();
      if (this.restartButton.contains(p)) return this.restart();
      if (this.hintButton.contains(p)) return void this.useHint();
      const cell = this.view.cellAt(p.x, p.y);
      const i = cell ? pieceAt(this.board, cell.x, cell.y) : -1;
      if (i >= 0 && this.level.pieces[i]!.mobility !== "fixed") this.press = { piece: i, x: p.x, y: p.y, drag: false };
    }

    const press = this.press;
    if (!press) return;
    const loose = this.level.pieces[press.piece]!.mobility === "loose";
    if (input.held && loose && !press.drag && Math.hypot(p.x - press.x, p.y - press.y) > TUNING.dragThreshold) press.drag = true;
    if (!input.released) return;

    this.press = null;
    const cell = this.view.cellAt(p.x, p.y);
    const from = this.board[press.piece]!;
    if (press.drag) {
      if (cell && !(cell.x === from.x && cell.y === from.y)) {
        const move: Move = { kind: "move", piece: press.piece, x: cell.x, y: cell.y };
        if (isLegal(this.level, this.board, move)) this.doMove(move);
      }
    } else if (cell && cell.x === from.x && cell.y === from.y) {
      this.doMove({ kind: "rotate", piece: press.piece });
    }
  }

  /** True on the frame Enter or Space was pressed (not the mouse). */
  private confirmKey(): boolean {
    return CONFIRM_KEYS.some((k) => this.game.input.wasPressed(k));
  }

  /**
   * Keyboard play: arrows or WASD move a cursor over the board, Enter or Space turns the piece under it, E picks a
   * loose piece up (it then travels with the cursor) and E, Enter or Space drops it on an empty cell. H is a hint,
   * Z undo, R restart, P or Esc pause. Returns true when a key was used this frame.
   */
  private updateKeyboard(): boolean {
    const input = this.game.input;
    let used = false;
    for (const d of KEY_DIRS) {
      if (!d.keys.some((k) => input.wasPressed(k))) continue;
      used = true;
      if (!this.cursorOn) this.cursorOn = true;
      else {
        this.cursor.x = Math.max(0, Math.min(this.level.width - 1, this.cursor.x + d.dx));
        this.cursor.y = Math.max(0, Math.min(this.level.height - 1, this.cursor.y + d.dy));
      }
    }
    const act = this.confirmKey();
    const grab = input.wasPressed("KeyE");
    if (!act && !grab) return used;
    this.cursorOn = true;
    this.startGameplay();
    const { x, y } = this.cursor;
    const i = pieceAt(this.board, x, y);
    if (this.carry >= 0) {
      // Dropping: on its own cell it just puts it down; on an empty cell it moves.
      const from = this.board[this.carry]!;
      const move: Move = { kind: "move", piece: this.carry, x, y };
      if (from.x === x && from.y === y) this.carry = -1;
      else if (isLegal(this.level, this.board, move)) {
        this.carry = -1;
        this.doMove(move);
      }
    } else if (grab) {
      if (i >= 0 && this.level.pieces[i]!.mobility === "loose") this.carry = i;
    } else if (i >= 0 && this.level.pieces[i]!.mobility !== "fixed") {
      this.doMove({ kind: "rotate", piece: i });
    }
    return true;
  }

  private drawCursor(): void {
    const g = this.cursorGfx.clear();
    if (!this.cursorOn || this.mode !== "playing") return;
    const s = this.view.cell;
    const c = this.view.centre(this.cursor.x, this.cursor.y);
    const pulse = reducedMotion() ? 1 : 0.7 + 0.3 * Math.sin(this.time * 6);
    g.roundRect(c.x - s / 2 + 3, c.y - s / 2 + 3, s - 6, s - 6, 10).stroke({ color: colors.accent, width: 5, alpha: pulse });
    if (this.carry >= 0) g.roundRect(c.x - s / 4, c.y - s / 4, s / 2, s / 2, 8).fill({ color: colors.accent, alpha: 0.35 });
  }

  private doMove(move: Move): void {
    if (!isLegal(this.level, this.board, move)) return;
    this.history.push(this.board);
    this.moveCount++;
    this.board = applyMove(this.board, move);
    this.hint = undefined;
    this.tipText.visible = false;
    const litBefore = this.tr.lit;
    this.tr = trace(this.level, this.board);
    if (!this.audio.playSample("move", 0.5)) this.audio.play("click");
    let newlyLit = 0;
    this.tr.lit.forEach((on, i) => {
      if (on && !litBefore[i]) {
        newlyLit++;
        this.lanternBurst(i, 14, 60, 240);
      }
    });
    if (newlyLit > 0) {
      if (!this.audio.playSample("lantern", 0.6)) this.audio.play("coin");
    }
    if (move.kind === "move") this.dismissHint("loose");
    if (this.tr.solved) this.onSolved();
  }

  /** Sparks from a lantern in its own colour (plus white). */
  private lanternBurst(lantern: number, count: number, speedMin: number, speedMax: number): void {
    const l = this.level.lanterns[lantern]!;
    const c = this.view.centre(l.x, l.y);
    const col = Number.parseInt(COLOR_HEX[l.color]!.slice(1), 16);
    this.particles.burst(c.x, c.y, { count, colors: [col, col, Number.parseInt(colors.text.slice(1), 16)], speed: [speedMin, speedMax], size: [3, 7], life: [0.3, 0.7], gravity: 0 });
  }

  private undo(): void {
    const prev = this.history.pop();
    if (!prev) return;
    this.markSeen("undo");
    this.board = prev;
    this.carry = -1;
    this.view.snap(this.board);
    this.tr = trace(this.level, this.board);
    this.hint = undefined;
  }

  private restart(): void {
    if (this.moveCount === 0) return;
    this.markSeen("restart");
    this.board = initialBoard(this.level);
    this.history = [];
    this.moveCount = 0;
    this.carry = -1;
    this.view.snap(this.board);
    this.tr = trace(this.level, this.board);
    this.hint = undefined;
  }

  private async useHint(): Promise<void> {
    let granted = true;
    const withAd = this.portal.hasAds;
    if (withAd) {
      // Rewarded ad: stop gameplay first, then wait for a tap before play resumes.
      this.stopGameplay();
      this.mode = "busy";
      granted = await this.portal.rewardedBreak();
    }
    if (granted) {
      this.hint = solve(this.level, this.board).path[0];
      this.hinted = true;
      this.hintTimer = TUNING.hintSeconds;
      if (!this.daily) recordHint(this.progress, this.level.id);
      saveProgress(this.game.storage, this.progress);
    }
    // A rewarded ad that paid out really played and needs the tap to resume; otherwise carry straight on.
    if (withAd && granted) this.showReady("Tap to continue");
    else this.mode = "playing";
  }

  // --- flow -------------------------------------------------------------

  private async onPlay(): Promise<void> {
    if (!this.sdkReady) return;
    this.mode = "busy";
    // GameDistribution's mandatory pre-roll; nothing elsewhere.
    const gate = await this.portal.playBreak();
    const fresh = Object.keys(this.progress.best).length === 0;
    if (this.devLevel !== undefined) this.openLevel(this.devLevel, gate);
    else if (fresh) this.openLevel(0, gate);
    else this.showSelect();
  }

  /** Load a level. `gate` shows "Tap to start" first (used only after an ad actually played: browsers need a tap to resume audio). */
  private openLevel(index: number, gate: boolean): void {
    this.daily = null;
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(index)));
    this.level = LEVELS[this.levelIndex]!;
    this.board = initialBoard(this.level);
    this.history = [];
    this.moveCount = 0;
    this.hinted = false;
    this.carry = -1;
    this.cursorOn = false;
    this.cursor = { x: 0, y: 0 };
    this.hint = undefined;
    this.press = null;
    this.levelTime = 0;
    this.tr = trace(this.level, this.board);
    this.layoutBoard();
    recordAttempt(this.progress, this.level.id);
    saveProgress(this.game.storage, this.progress);

    this.titleLayer.visible = false;
    this.selectLayer.visible = false;
    this.playLayer.visible = true;
    this.winFx = 0;
    this.goalCard.visible = this.levelIndex === 0 && !hasSeenHint(this.progress, "goal");
    this.looseCard.visible = this.looseHintDue();
    this.tipText.text = this.level.tip ?? "";
    this.tipText.visible = !!this.level.tip && !this.looseCard.visible;
    if (gate) this.showReady("Tap to start");
    else {
      this.overlay.visible = false;
      this.mode = "playing";
    }
  }

  /** Today's daily puzzle (local date). The same level for everyone that day. */
  private openDaily(): void {
    const key = dayKey(new Date());
    this.openLevel(0, false); // sets up layers and per-level state; then swap in the daily level
    this.daily = key;
    this.levelIndex = -1;
    this.level = dailyLevel(key);
    this.board = initialBoard(this.level);
    this.tr = trace(this.level, this.board);
    this.layoutBoard();
    this.goalCard.visible = false;
    this.looseCard.visible = false;
    this.tipText.visible = false;
    // openLevel(0) counted an attempt against level 1; daily attempts are not tracked (that would add a save entry per day).
    const first = LEVELS[0]!.id;
    this.progress.attempts[first] = Math.max(0, (this.progress.attempts[first] ?? 1) - 1);
    saveProgress(this.game.storage, this.progress);
  }

  private showReady(prompt: string): void {
    this.mode = "ready";
    this.showOverlay("", "", prompt, false);
    this.overlayDim.alpha = 0.35;
  }

  private onSolved(): void {
    this.stopGameplay();
    this.mode = "won";
    this.wonTimer = WON_PAUSE_S;
    this.press = null;
    // Win juice: every lantern bursts, the beams flash white, the board pops and shakes a little.
    this.level.lanterns.forEach((_, i) => this.lanternBurst(i, 28, 100, 380));
    this.winFx = 1;
    if (!reducedMotion()) this.shake.add(0.7);
    this.goalCard.visible = false;
    this.looseCard.visible = false;
  }

  private looseHintDue(): boolean {
    return this.level.pieces.some((p) => p.mobility === "loose") && !hasSeenHint(this.progress, "loose");
  }

  /** Remembers a hint as seen and saves, once. */
  private markSeen(id: string): void {
    if (markHintSeen(this.progress, id)) saveProgress(this.game.storage, this.progress);
  }

  private dismissHint(id: "goal" | "loose"): void {
    this.markSeen(id);
    if (id === "goal") this.goalCard.visible = false;
    else {
      this.looseCard.visible = false;
      this.tipText.visible = !!this.level.tip && this.history.length === 0;
    }
  }

  /** Mute sits beside pause during play and in the top-right corner on every other screen. */
  private syncMute(): void {
    const onPlay = this.playLayer.visible;
    if (onPlay === this.muteOnPlay) return;
    this.muteOnPlay = onPlay;
    const w = this.game.viewWidth;
    this.mute.place(onPlay ? w - 204 : w - 104, 12);
  }

  private showComplete(): void {
    const moves = this.moveCount;
    const assisted = this.hinted;
    const prevBest = this.daily ? this.progress.dailyDone[this.daily] : this.progress.best[this.level.id];
    const prevStars = this.daily ? 0 : levelStars(this.progress, this.level);
    if (this.daily) recordDaily(this.progress, this.daily, moves);
    else recordSolve(this.progress, this.level.id, moves, this.levelIndex, LEVELS.length, assisted);
    const rec = recordSolveMeta(this.meta, this.progress, LEVELS, { daily: this.daily !== null, moves, par: this.level.par, prevBest, assisted });
    if (!this.daily) recordTime(this.progress, this.level.id, this.levelTime);
    this.levelTime = 0;
    if (this.levelIndex === 0) markHintSeen(this.progress, "goal");
    saveProgress(this.game.storage, this.progress);
    if (!this.daily && levelStars(this.progress, this.level) > prevStars) this.submitStars();
    this.breaks.runEnded();
    if (!this.audio.playSample("win", 0.7)) this.audio.play("win");

    const par = this.level.par;
    const perfect = moves <= par && !assisted;
    let body = `Solved in ${moves} move${moves === 1 ? "" : "s"}`;
    if (assisted && moves <= par) body += "\nWith a hint: 2 stars at most";
    else body += perfect ? "\nThe fewest possible!" : `\nCan you do it in ${par}?`;
    if (prevBest !== undefined && moves < prevBest) body += "\nNew best";
    const last = this.daily !== null || this.levelIndex === LEVELS.length - 1;
    const stars = starsFor(moves, par, assisted);
    if (this.daily) {
      body += `\n${dailyStreakLine(this.meta, rec.streak)}`;
    } else {
      const gained = Math.max(0, levelStars(this.progress, this.level) - prevStars);
      if (gained > 0) body += `\n+${gained} star${gained === 1 ? "" : "s"}`;
    }
    // One line for the first badge or achievement won, so the goal bar below keeps its room.
    if (rec.lines[0]) body += `\n${rec.lines[0]}`;
    this.shareText = this.daily ? dailyShare(this.meta, moves, par, assisted) : "";
    this.showOverlay(this.daily ? "Daily done!" : last ? "All lit!" : "Lit!", body, "", true);
    if (this.daily) {
      this.shareButton.setText("Share");
      this.shareButton.root.visible = true;
      this.layoutOverlay(false);
    }
    this.drawOverlayStars(stars);
    // Goal bar under the result lines; links only where they fit beside the 800 px panel (a column on the right).
    const w = this.game.viewWidth;
    const fits = w - 15 - 270 >= w / 2 + 400 + 8;
    // A daily gives no world progress, so its result has no goal bar.
    this.end.show(this.daily ? null : endGoal(this.progress, LEVELS), import.meta.env.VITE_PORTAL === "itch" && fits ? itchLinks("beam-blend") : []);
    this.end.placeGoal(w / 2, 432);
    this.end.placeLinks(w - 15 - 135, 546, "column");
    this.primaryButton.setText(last ? "Levels" : "Next");
    this.secondaryButton.setText(last ? "Replay" : "Levels");
    this.overlayDim.alpha = 1;
    this.mode = "complete";
  }

  /** Copy (or share) the daily result. Clipboard access can be blocked in a portal iframe: then the button says so. */
  private async share(): Promise<void> {
    const text = this.shareText;
    try {
      if (typeof navigator.share === "function" && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        this.shareButton.setText("Copied!");
      }
    } catch {
      this.shareButton.setText("Not copied");
    }
    setTimeout(() => this.shareButton.setText("Share"), 1800);
  }

  private async afterComplete(primary: boolean): Promise<void> {
    const last = this.daily !== null || this.levelIndex === LEVELS.length - 1;
    const wasDaily = this.daily !== null;
    this.mode = "busy";
    this.overlay.visible = false;
    // Natural break between levels: the only place for a mid-roll, and RunBreaks decides whether it is due.
    const gate = await this.breaks.beforeNextRun();
    const toSelect = last ? primary : !primary;
    if (toSelect) this.showSelect();
    else if (wasDaily) this.openDaily();
    else if (!last && !worldOpen(this.progress, LEVELS, this.levelIndex + 1)) this.showSelect(); // next world still closed: show what it needs
    else this.openLevel(last ? this.levelIndex : this.levelIndex + 1, gate);
  }

  private pause(): void {
    this.stopGameplay();
    this.press = null;
    this.mode = "paused";
    this.showOverlay("Paused", this.level.name, "", true);
    this.primaryButton.setText("Resume");
    this.secondaryButton.setText("Levels");
    this.overlayDim.alpha = 1;
  }

  private resume(): void {
    // No ad on resume, so the Resume tap itself restarts play.
    this.overlay.visible = false;
    this.mode = "playing";
    this.startGameplay();
  }

  /** Leaving from Pause: never an ad here (CrazyGames: no ads on pause or navigation buttons). */
  private toMenuFromPause(): void {
    this.mode = "busy";
    this.overlay.visible = false;
    if (!this.daily) recordTime(this.progress, this.level.id, this.levelTime);
    this.levelTime = 0;
    saveProgress(this.game.storage, this.progress);
    this.showSelect();
  }

  private showTitle(): void {
    this.stopGameplay();
    this.mode = "title";
    drawBackdrop(this.bg, this.game.viewWidth, this.game.designHeight, this.game.viewWidth / 2, this.game.designHeight * 0.52);
    this.titleLayer.visible = true;
    this.selectLayer.visible = false;
    this.playLayer.visible = false;
    this.overlay.visible = false;
  }

  private showSelect(): void {
    this.stopGameplay();
    this.mode = "select";
    drawBackdrop(this.bg, this.game.viewWidth, this.game.designHeight, this.game.viewWidth / 2, this.game.designHeight * 0.52);
    this.titleLayer.visible = false;
    this.selectLayer.visible = true;
    this.playLayer.visible = false;
    this.overlay.visible = false;
    this.refreshSelect();
  }

  /** Total stars on the Playgama leaderboard (#309). Best mode, so sending the current total again is harmless. */
  private submitStars(): void {
    const total = totalStars(this.progress, LEVELS);
    if (total > 0) this.portal.submitScore?.(LEADERBOARD_ID, total);
  }

  private openLeaderboard(): void {
    this.mode = "leaderboard";
    this.leaderboard.show(totalStars(this.progress, LEVELS), async () => (await this.portal.leaderboardEntries?.(LEADERBOARD_ID)) ?? null);
  }

  private closeLeaderboard(): void {
    this.leaderboard.hide();
    this.mode = "select";
  }

  private startGameplay(): void {
    if (this.gameplayOn) return;
    this.gameplayOn = true;
    this.portal.gameplayStart();
  }

  private stopGameplay(): void {
    if (!this.gameplayOn) return;
    this.gameplayOn = false;
    this.portal.gameplayStop();
  }

  // --- building and layout ----------------------------------------------

  private build(): void {
    // Mute is a child of the root, above the overlay, so it is visible and tappable on every screen.
    this.root.addChild(this.bg, this.motes, this.titleLayer, this.selectLayer, this.playLayer, this.overlay, this.leaderboard.root, this.mute.root);

    this.titleText.anchor.set(0.5);
    this.titleTag.anchor.set(0.5);
    this.playButton.setEnabled(false);
    this.playButton.setText("Loading…");
    this.titleLayer.addChild(this.titleArt, this.titleText, this.titleTag, this.playButton.root);

    this.selectTitle.anchor.set(0.5, 0);
    this.starsText.anchor.set(0.5, 0);
    this.gateText.anchor.set(0.5, 0);
    this.dailyText.anchor.set(0.5, 0);
    this.selectLayer.addChild(
      this.selectTitle,
      this.selectBack.root,
      ...this.levelButtons.map((b) => b.root),
      this.levelMarks,
      this.dailyButton.root,
      this.dailyText,
      this.starsText,
      this.gateText,
      this.leaderboardButton.root,
    );
    this.leaderboardButton.root.visible = false; // refreshSelect shows it where the portal has a leaderboard

    this.tipText.anchor.set(0.5);
    this.playLayer.addChild(
      this.boardShadow,
      this.view.root,
      this.cursorGfx,
      this.levelText,
      this.movesText,
      this.tipText,
      this.pauseButton.root,
      this.undoButton.root,
      this.restartButton.root,
      this.hintButton.root,
      this.undoCaption,
      this.restartCaption,
      this.goalCard.root,
      this.looseCard.root,
      this.particles.root,
    );
    this.undoCaption.anchor.set(0.5, 0);
    this.restartCaption.anchor.set(0.5, 0);

    for (const t of [this.overlayTitle, this.overlayBody, this.overlayPrompt]) t.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.overlayStars, this.overlayTitle, this.overlayBody, this.overlayPrompt, this.primaryButton.root, this.secondaryButton.root, this.shareButton.root, this.end.root);
    this.shareButton.root.visible = false;
    this.overlay.visible = false;
    this.selectLayer.visible = false;
    this.playLayer.visible = false;
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    drawBackdrop(this.bg, w, h, w / 2, h * 0.52);

    this.titleText.position.set(w / 2, h * 0.18);
    // A narrow view (the 315 x 250 portal thumbnail) gets a shorter, larger line so it is still readable shrunk.
    const narrow = this.game.stage.scale.x < 0.3;
    this.titleTag.text = narrow ? "Mix the light. Light every lantern." : "Turn the mirrors. Mix the light. Light every lantern.";
    this.titleTag.style.fontSize = narrow ? 56 : 36;
    this.titleTag.style.wordWrapWidth = Math.min(900, w - 120);
    this.titleTag.position.set(w / 2, h * 0.18 + 112);
    this.playButton.place(w / 2, h * 0.83);

    this.selectTitle.position.set(w / 2, 14);
    this.selectBack.place(24 + 44, 12 + 44);
    // Daily sits left of the mute button (mute is at w - 104); the title is centred, so the two do not overlap.
    this.dailyButton.place(w - 104 - 16 - 100, 12 + 44);
    this.dailyText.position.set(w - 104 - 16 - 100, 104);
    this.starsText.position.set(w / 2, 66);
    this.gateText.position.set(w / 2, 104);
    // Under the last level row (ends at y 606) and clear of the 720 px stage edge.
    this.leaderboardButton.place(w / 2, 668);
    this.leaderboard.layout(theme, w, h);
    const cols = 10; // 40 levels fit as 10 x 4 under the 720 px stage height
    const bw = 100;
    const bh = 92;
    const gx = 16;
    const gy = 22;
    const x0 = w / 2 - (cols * bw + (cols - 1) * gx) / 2;
    this.levelButtons.forEach((b, i) => {
      const x = x0 + (i % cols) * (bw + gx);
      const y = GRID_TOP + Math.floor(i / cols) * (bh + gy);
      this.levelRects[i] = { x, y, w: bw, h: bh };
      b.place(x + bw / 2, y + bh / 2);
    });

    this.levelText.position.set(24, 18);
    this.movesText.position.set(24, 56);
    this.pauseButton.place(w - 104 + 44, 12 + 44);
    this.muteOnPlay = null; // syncMute re-places it for the screen showing
    this.syncMute();
    this.restartButton.place(w - 304 + 44, 12 + 44);
    this.undoButton.place(w - 404 + 44, 12 + 44);
    this.hintButton.place(w - 444 - 103, 12 + 44);
    this.hintButton.setVideoIcon(this.portal.hasAds);
    this.undoCaption.position.set(w - 404 + 44 - 10, 102);
    this.restartCaption.position.set(w - 304 + 44 + 10, 102);
    this.goalCard.place(Math.max(236, (w - 674 + 256) / 2 - 180), 14);
    this.looseCard.place(w / 2 - 390, h - 68);
    this.tipText.position.set(w / 2, h - 30);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: colors.overlay, alpha: 0.75 });
    this.overlayPrompt.position.set(w / 2, h * 0.8);
    this.layoutOverlay(this.overlayCompact);

    if (this.level) this.layoutBoard();
    // The ring marking the next level reads levelRects, which this method just rebuilt.
    if (this.selectLayer.visible) this.refreshSelect();
  }

  private layoutBoard(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const bottom = this.looseHintDue() ? 72 : this.level.tip ? 60 : 24;
    this.view.setLevel(this.level, this.board, { x: 40, y: HUD_H, w: w - 80, h: h - HUD_H - bottom });
    const v = this.view;
    const bw = v.cell * this.level.width;
    const bh = v.cell * this.level.height;
    drawBoardShadow(this.boardShadow, v.ox - 10, v.oy - 10, bw + 20, bh + 20);
    drawBackdrop(this.bg, w, h, v.ox + bw / 2, v.oy + bh / 2);
  }

  /** Result / pause panel, sized to its content: the result has stars and a few lines, pause is compact. */
  private layoutOverlay(compact: boolean): void {
    this.overlayCompact = compact;
    const w = this.game.viewWidth;
    // The result panel is taller than the pause panel: it carries the stars, the result lines and the goal bar.
    const top = compact ? 130 : 20;
    const h = compact ? 460 : 680;
    drawPanel(this.overlayPanel.clear(), theme, w / 2 - 400, top, 800, h);
    this.overlayTitle.position.set(w / 2, compact ? 220 : 100);
    this.overlayBody.position.set(w / 2, compact ? 320 : 335);
    const by = compact ? 450 : 590;
    // A daily result has a third button, Share, between the other two.
    const three = this.shareButton.root.visible;
    this.secondaryButton.place(three ? w / 2 - 250 : w / 2 - 10 - 110, by);
    this.shareButton.place(w / 2, by);
    this.primaryButton.place(three ? w / 2 + 250 : w / 2 + 10 + 130, by);
  }

  private showOverlay(title: string, body: string, prompt: string, buttons: boolean): void {
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    this.overlayPrompt.text = prompt;
    this.overlayStars.clear();
    this.end.hide();
    this.shareButton.root.visible = false;
    this.layoutOverlay(title === "Paused");
    this.overlayPanel.visible = buttons;
    this.primaryButton.root.visible = buttons;
    this.secondaryButton.root.visible = buttons;
    this.overlay.visible = true;
  }

  /** Three stars under the title: gold for earned, dim for not. */
  private drawOverlayStars(earned: number): void {
    const g = this.overlayStars.clear();
    const cx = this.game.viewWidth / 2;
    const cy = 205;
    for (let i = 0; i < 3; i++) drawStar(g, cx + (i - 1) * 84, cy, 30, i < earned ? STAR_ON : colors.secondary);
  }

  private refreshSelect(): void {
    const g = this.levelMarks.clear();
    this.levelButtons.forEach((b, i) => {
      const id = LEVELS[i]!.id;
      const open = worldOpen(this.progress, LEVELS, i);
      b.setEnabled(i <= this.progress.unlocked && open);
      const r = this.levelRects[i]!;
      const best = this.progress.best[id];
      if (best !== undefined) {
        // Three small stars along the bottom of the button.
        const earned = levelStars(this.progress, LEVELS[i]!);
        for (let k = 0; k < 3; k++) drawStar(g, r.x + r.w / 2 + (k - 1) * 24, r.y + r.h - 16, 9, k < earned ? STAR_ON : darken(colors.secondary, 0.45));
      }
      if (i === this.progress.unlocked && open) g.roundRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10, 51).stroke({ color: colors.accent, width: 4 });
    });
    this.starsText.text = `Stars ${totalStars(this.progress, LEVELS)} / ${maxStars(LEVELS)}`;
    const gate = nextGate(this.progress, LEVELS);
    this.gateText.text = gate ? `World ${gate.world} opens at ${gate.stars} stars` : "All worlds open";
    this.dailyText.text = dailyLine(this.meta);
    this.leaderboardButton.root.visible = this.portal.leaderboardSupported?.() === true;
  }

  private drawPlay(dt: number): void {
    const name = this.daily ? `Daily puzzle · ${this.daily}` : `${this.levelIndex + 1}/${LEVELS.length} ·${this.level.name}`;
    if (this.levelText.text !== name) this.levelText.text = name;
    const moves = `Moves ${this.moveCount}`;
    if (this.movesText.text !== moves) this.movesText.text = moves;
    this.undoButton.setEnabled(this.history.length > 0);
    this.restartButton.setEnabled(this.moveCount > 0);
    const captions = Object.keys(this.progress.best).length < CAPTION_LEVELS;
    this.undoCaption.visible = captions && !hasSeenHint(this.progress, "undo");
    this.restartCaption.visible = captions && !hasSeenHint(this.progress, "restart");

    // Win juice: flash fades, the board pops about its centre and shakes briefly; sparks drift off.
    this.winFx = Math.max(0, this.winFx - dt / WIN_FX_S);
    this.shake.update(dt);
    const c = this.view.boardCentre();
    this.view.root.pivot.set(c.x, c.y);
    this.shake.apply(this.view.root, c.x, c.y);
    this.view.root.scale.set(reducedMotion() ? 1 : 1 + 0.04 * this.winFx * this.winFx);
    this.drawCursor();
    this.particles.update(dt);

    const drag = this.press?.drag ? { piece: this.press.piece, x: this.pointer.x, y: this.pointer.y } : undefined;
    // First level: a hand taps the piece to turn until the player's first move.
    let hand: { x: number; y: number } | undefined;
    if (this.levelIndex === 0 && this.moveCount === 0 && (this.mode === "playing" || this.mode === "ready")) {
      const first = this.board[0];
      if (first) hand = { x: first.x, y: first.y };
    }
    this.view.draw(this.board, this.tr, { time: this.time, dt, drag, hint: this.hint, hand, flash: this.winFx });
  }

  private drawTitleArt(): void {
    // The game in one picture: a red source and a blue source send beams into a mirror, which passes a mixed (magenta)
    // beam on to a lit lantern. Beam colours stay the meaning colours (see render.ts).
    const g = this.titleArt.clear();
    const cx = this.game.viewWidth / 2;
    const cy = this.game.designHeight * 0.6;
    const red = COLOR_HEX[1]!;
    const blue = COLOR_HEX[4]!;
    const mix = COLOR_HEX[5]!;
    const half = 42;
    const mx = cx - 40;
    const lx = cx + 300;
    const sy = cy - 120;
    const pulse = reducedMotion() ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 3);
    const tile = (x: number, y: number, col: string): void => {
      g.roundRect(x - half, y - half, half * 2, half * 2, 16).fill(colors.ink).roundRect(x - half, y - half, half * 2, half * 2, 16).stroke({ color: col, width: 4 });
    };
    const beam = (x1: number, y1: number, x2: number, y2: number, col: string): void => {
      g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: col, width: 26, alpha: 0.13, cap: "round" });
      g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: col, width: 10, cap: "round" });
      g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: colors.text, width: 3, alpha: 0.55, cap: "round" });
    };
    // Beams first, so the tiles sit on top of their ends.
    beam(cx - 320 + half, cy, mx - 6, cy, red);
    beam(mx, sy + half, mx, cy - 6, blue);
    beam(mx + 6, cy, lx - 30, cy, mix);
    // Red source, pointing right.
    tile(cx - 320, cy, red);
    g.poly([cx - 300, cy, cx - 322, cy - 16, cx - 322, cy + 16]).fill(red);
    // Blue source above the mirror, pointing down.
    tile(mx, sy, blue);
    g.poly([mx, sy + 22, mx - 16, sy, mx + 16, sy]).fill(blue);
    // Mirror.
    tile(mx, cy, colors.text);
    g.moveTo(mx - 24, cy + 24).lineTo(mx + 24, cy - 24).stroke({ color: colors.text, width: 8, cap: "round" });
    g.circle(mx, cy, 7).fill(mix);
    // Lantern, lit with the mixed colour.
    for (let i = 4; i >= 1; i--) g.circle(lx, cy, 30 + i * 12 + pulse * 6).fill({ color: mix, alpha: 0.07 });
    g.circle(lx, cy, 40).fill(colors.ink).circle(lx, cy, 40).stroke({ color: mix, width: 4 });
    g.circle(lx, cy, 24 + pulse * 3).fill(mix).circle(lx - 7, cy - 8, 8).fill({ color: colors.text, alpha: 0.7 });
  }
}

function drawStar(g: Graphics, cx: number, cy: number, r: number, fill: string): void {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    pts.push(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  g.poly(pts).fill(fill);
}
