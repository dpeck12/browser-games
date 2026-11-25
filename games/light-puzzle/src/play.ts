import { MuteButton, Particles, Scene, Shake, type Game, type GameAudio } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { dailyLevel, dayKey, liveStreak, recordDaily } from "./daily";
import { LEVELS } from "./levels";
import { hasSeenHint, loadProgress, markHintSeen, recordAttempt, recordHint, recordSolve, recordTime, saveProgress, type Progress } from "./progress";
import { BoardView, COLOR_HEX } from "./render";
import { maxStars, nextGate, starsFor, totalStars, worldOpen } from "./stars";
import { TUNING, applyMove, initialBoard, isLegal, pieceAt, trace } from "./sim/board";
import { solve } from "./sim/solver";
import type { Board, Level, Move, TraceResult } from "./sim/types";
import { Button, HintCard, style } from "./ui";

/**
 * title     title screen with Play (Play -> playBreak)
 * select    level select grid
 * ready     level on screen, waiting for a tap before play (after Play or any ad)
 * playing   player is solving; gameplayStart sent on their first input
 * won       short pause so the lit lanterns register, then complete
 * complete  level-complete overlay: Next / Levels (commercialBreak here only)
 * paused    paused overlay: Resume / Levels
 * busy      waiting on an ad; ignores input
 */
type Mode = "title" | "select" | "ready" | "playing" | "won" | "complete" | "paused" | "busy";

const WON_PAUSE_S = 0.7;
/** Background loop: a short synthesised arpeggio, one note every MUSIC_STEP_MS. Plays only via audio.play, so mute and ad/portal rules apply. */
const MUSIC_STEP_MS = 500;
const MUSIC_NOTES = [220, 262, 330, 262, 196, 262, 330, 294];
const HUD_H = 136;
/** Win celebration: flash and pulse fade over this many seconds. */
const WIN_FX_S = 0.5;
/** Undo/restart captions go away once this many levels are solved, even if never used. */
const CAPTION_LEVELS = 3;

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
  private tr!: TraceResult;
  private time = 0;
  private levelTime = 0;
  private wonTimer = 0;
  private gameplayOn = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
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

  private readonly titleArt = new Graphics();
  private readonly titleText = new Text({ text: "Beam Blend", style: style(96) });
  private readonly titleTag = new Text({
    text: "Turn the mirrors. Mix the light. Light every lantern.",
    style: style(30, { fontWeight: "500", fill: "#b8d8ee" }),
  });
  private readonly playButton = new Button("Play", 280, 96, "#2f7fd0", "none", 44);

  private readonly selectTitle = new Text({ text: "Choose a level", style: style(48) });
  private readonly selectBack = new Button("", 64, 64, "#2a4a6e", "back");
  private readonly levelButtons: Button[] = LEVELS.map((_, i) => new Button(String(i + 1), 100, 92, "#2a4a6e", "none", 36));
  private readonly levelMarks = new Graphics();
  private readonly dailyButton = new Button("Daily", 200, 88, "#6b4fa0", "none", 34);
  private readonly dailyText = new Text({ text: "", style: style(26, { fill: "#d9c8ff", fontWeight: "500" }) });
  private readonly starsText = new Text({ text: "", style: style(26, { fill: "#ffd166", fontWeight: "600" }) });
  private readonly gateText = new Text({ text: "", style: style(26, { fill: "#b8d8ee", fontWeight: "500" }) });

  private readonly levelText = new Text({ text: "", style: style(30) });
  private readonly movesText = new Text({ text: "", style: style(26, { fill: "#b8d8ee", fontWeight: "500" }) });
  private readonly tipText = new Text({ text: "", style: style(28, { fill: "#ffe7a0" }) });
  private readonly pauseButton = new Button("", 88, 88, "#2a4a6e", "pause");
  private readonly undoButton = new Button("", 88, 88, "#2a4a6e", "undo");
  private readonly restartButton = new Button("", 88, 88, "#2a4a6e", "restart");
  private readonly mute: MuteButton;
  private readonly hintButton = new Button("Hint", 140, 88, "#6b4fa0", "none", 30);
  private readonly undoCaption = new Text({ text: "Undo", style: style(26, { fill: "#b8d8ee", fontWeight: "500" }) });
  private readonly restartCaption = new Text({ text: "Restart", style: style(26, { fill: "#b8d8ee", fontWeight: "500" }) });
  /** Level 1: the goal as a picture (beam in, lantern lit). */
  private readonly goalCard = new HintCard(340, 88, "Light the\nlantern", 190, (g, _w, h) => {
    const red = COLOR_HEX[1]!;
    g.roundRect(18, h / 2 - 20, 40, 40, 8).fill("#0d1620").roundRect(18, h / 2 - 20, 40, 40, 8).stroke({ color: red, width: 3 });
    g.poly([50, h / 2, 40, h / 2 - 8, 40, h / 2 + 8]).fill(red);
    g.moveTo(62, h / 2).lineTo(120, h / 2).stroke({ color: red, width: 5, cap: "round" });
    g.circle(146, h / 2, 26).fill({ color: red, alpha: 0.25 }).circle(146, h / 2, 17).fill(red);
  });
  /** First level with loose tiles: how to move them. */
  private readonly looseCard = new HintCard(640, 52, "Drag a square tile to an empty cell", 84, (g, _w, h) => {
    const cy = h / 2;
    g.roundRect(12, cy - 15, 30, 30, 6).fill("#2d4560").roundRect(12, cy - 15, 30, 30, 6).stroke({ color: "#8fb3d9", width: 2 });
    g.moveTo(18, cy + 8).lineTo(36, cy - 8).stroke({ color: "#e6f0fa", width: 3, cap: "round" });
    g.moveTo(48, cy).lineTo(66, cy).stroke({ color: "#ffffff", width: 3, cap: "round" });
    g.poly([74, cy, 64, cy - 7, 64, cy + 7]).fill("#ffffff");
  }, 24);

  private readonly overlayDim = new Graphics();
  private readonly overlayStars = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: style(72) });
  private readonly overlayBody = new Text({ text: "", style: style(32, { fontWeight: "500", align: "center" }) });
  private readonly overlayPrompt = new Text({ text: "", style: style(36, { fill: "#7ee0ff" }) });
  private readonly primaryButton = new Button("Next", 260, 88, "#2f7fd0", "none", 38);
  private readonly secondaryButton = new Button("Levels", 220, 88, "#2a4a6e", "none", 34);

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev only: level to open after Play (0-based). */
    private readonly devLevel?: number,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.progress = loadProgress(game.storage);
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
    this.sdkReady = true;
    this.playButton.enabled = true;
    this.playButton.setText("Play");
    this.playButton.draw();
  }

  /** Dev only: play the solver's solution from the current board. */
  devSolve(): void {
    if (this.mode !== "playing") return;
    for (const m of solve(this.level, this.board).path) this.doMove(m);
  }

  update(dt: number): void {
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
        if (tap && this.playButton.hit(p)) void this.onPlay();
        break;

      case "select":
        if (!tap) break;
        if (this.selectBack.hit(p)) this.showTitle();
        else if (this.dailyButton.hit(p)) this.openDaily();
        else {
          const i = this.levelButtons.findIndex((b) => b.hit(p));
          // Picking a level is the tap that starts play; gameplayStart comes with the first move.
          if (i >= 0) this.openLevel(i, false);
        }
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

      case "complete":
        if (!tap) break;
        if (this.primaryButton.hit(p)) void this.afterComplete(true);
        else if (this.secondaryButton.hit(p)) void this.afterComplete(false);
        break;

      case "paused":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP") || (tap && this.primaryButton.hit(p))) this.resume();
        else if (tap && this.secondaryButton.hit(p)) void this.toMenuWithBreak();
        break;

      case "busy":
        break;
    }

    if (this.playLayer.visible) this.drawPlay(dt);
    if (this.titleLayer.visible) this.drawTitleArt();
    const blink = 0.65 + 0.35 * Math.sin(this.time * 4);
    if (this.overlay.visible) this.overlayPrompt.alpha = blink;
    if (this.tipText.visible) this.tipText.alpha = 0.8 + 0.2 * Math.sin(this.time * 3);
  }

  // --- playing input ----------------------------------------------------

  private updatePlaying(dt: number): void {
    const input = this.game.input;
    const p = this.pointer;
    if (this.hintTimer > 0 && (this.hintTimer -= dt) <= 0) this.hint = undefined;

    if (input.wasPressed("Escape") || input.wasPressed("KeyP")) return this.pause();
    if (input.wasPressed("KeyZ")) return this.undo();
    if (input.wasPressed("KeyR")) return this.restart();

    if (input.pressed) {
      this.startGameplay();
    }
    if (input.pointerPressed && !this.tapConsumed) {
      if (this.pauseButton.hit(p)) return this.pause();
      if (this.goalCard.hit(p)) return this.dismissHint("goal");
      if (this.looseCard.hit(p)) return this.dismissHint("loose");
      if (this.undoButton.hit(p)) return this.undo();
      if (this.restartButton.hit(p)) return this.restart();
      if (this.hintButton.hit(p)) return void this.useHint();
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

  private doMove(move: Move): void {
    if (!isLegal(this.level, this.board, move)) return;
    this.history.push(this.board);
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
    this.particles.burst(c.x, c.y, { count, colors: [col, col, 0xffffff], speed: [speedMin, speedMax], size: [3, 7], life: [0.3, 0.7], gravity: 0 });
  }

  private undo(): void {
    const prev = this.history.pop();
    if (!prev) return;
    this.markSeen("undo");
    this.board = prev;
    this.view.snap(this.board);
    this.tr = trace(this.level, this.board);
    this.hint = undefined;
  }

  private restart(): void {
    if (this.history.length === 0) return;
    this.markSeen("restart");
    this.board = initialBoard(this.level);
    this.history = [];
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
    this.shake.add(0.7);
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
    const moves = this.history.length;
    const prevBest = this.daily ? this.progress.dailyDone[this.daily] : this.progress.best[this.level.id];
    if (this.daily) recordDaily(this.progress, this.daily, moves);
    else recordSolve(this.progress, this.level.id, moves, this.levelIndex, LEVELS.length);
    if (!this.daily) recordTime(this.progress, this.level.id, this.levelTime);
    this.levelTime = 0;
    if (this.levelIndex === 0) markHintSeen(this.progress, "goal");
    saveProgress(this.game.storage, this.progress);
    if (!this.audio.playSample("win", 0.7)) this.audio.play("win");

    const par = this.level.par;
    const perfect = moves <= par;
    let body = `Solved in ${moves} move${moves === 1 ? "" : "s"}`;
    body += perfect ? "\nThe fewest possible!" : `\nCan you do it in ${par}?`;
    if (prevBest !== undefined && moves < prevBest) body += "\nNew best";
    const last = this.daily !== null || this.levelIndex === LEVELS.length - 1;
    const stars = starsFor(moves, par);
    if (this.daily) {
      const streak = liveStreak(this.progress, this.daily);
      body += `\nDaily streak: ${streak} day${streak === 1 ? "" : "s"}`;
    } else {
      const gained = stars - starsFor(prevBest, par);
      if (gained > 0) body += `\n+${gained} star${gained === 1 ? "" : "s"}`;
    }
    this.showOverlay(this.daily ? "Daily done!" : last ? "All lit!" : "Lit!", body, "", true);
    this.drawOverlayStars(stars);
    this.primaryButton.setText(last ? "Levels" : "Next");
    this.secondaryButton.setText(last ? "Replay" : "Levels");
    this.overlayDim.alpha = 1;
    this.mode = "complete";
  }

  private async afterComplete(primary: boolean): Promise<void> {
    const last = this.daily !== null || this.levelIndex === LEVELS.length - 1;
    const wasDaily = this.daily !== null;
    this.mode = "busy";
    this.overlay.visible = false;
    // Natural break between levels: the only place for a mid-roll.
    const gate = await this.portal.commercialBreak();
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

  private async toMenuWithBreak(): Promise<void> {
    this.mode = "busy";
    this.overlay.visible = false;
    if (!this.daily) recordTime(this.progress, this.level.id, this.levelTime);
    this.levelTime = 0;
    saveProgress(this.game.storage, this.progress);
    await this.portal.commercialBreak();
    this.showSelect();
  }

  private showTitle(): void {
    this.stopGameplay();
    this.mode = "title";
    this.titleLayer.visible = true;
    this.selectLayer.visible = false;
    this.playLayer.visible = false;
    this.overlay.visible = false;
  }

  private showSelect(): void {
    this.stopGameplay();
    this.mode = "select";
    this.titleLayer.visible = false;
    this.selectLayer.visible = true;
    this.playLayer.visible = false;
    this.overlay.visible = false;
    this.refreshSelect();
  }

  private startGameplay(): void {
    if (this.gameplayOn) return;
    this.gameplayOn = true;
    this.startMusic();
    this.portal.gameplayStart();
  }

  private startMusic(): void {
    this.stopMusic();
    this.musicStep = 0;
    const tick = () => {
      const hz = MUSIC_NOTES[this.musicStep % MUSIC_NOTES.length]!;
      this.audio.play({ wave: "triangle", from: hz, to: hz, duration: 0.45, volume: 0.12, attack: 0.05 }, { pitch: 1 });
      this.musicStep++;
    };
    tick();
    this.musicTimer = setInterval(tick, MUSIC_STEP_MS);
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private stopGameplay(): void {
    if (!this.gameplayOn) return;
    this.gameplayOn = false;
    this.stopMusic();
    this.portal.gameplayStop();
  }

  // --- building and layout ----------------------------------------------

  private build(): void {
    // Mute is a child of the root, above the overlay, so it is visible and tappable on every screen.
    this.root.addChild(this.bg, this.titleLayer, this.selectLayer, this.playLayer, this.overlay, this.mute.root);

    this.titleText.anchor.set(0.5);
    this.titleTag.anchor.set(0.5);
    this.playButton.enabled = false;
    this.playButton.setText("Loading…");
    this.playButton.draw();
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
    );

    this.tipText.anchor.set(0.5);
    this.hintButton.setVideoIcon(this.portal.hasAds);
    this.playLayer.addChild(
      this.view.root,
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
    this.overlay.addChild(this.overlayDim, this.overlayStars, this.overlayTitle, this.overlayBody, this.overlayPrompt, this.primaryButton.root, this.secondaryButton.root);
    this.overlay.visible = false;
    this.selectLayer.visible = false;
    this.playLayer.visible = false;
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.bg.clear().rect(0, 0, w, h).fill("#101820");

    this.titleText.position.set(w / 2, h * 0.3);
    this.titleTag.position.set(w / 2, h * 0.3 + 86);
    this.playButton.place(w / 2 - this.playButton.w / 2, h * 0.62);

    this.selectTitle.position.set(w / 2, 36);
    this.selectBack.place(24, 24);
    // Daily sits left of the mute button (mute is at w - 104); the title is centred, so the two do not overlap.
    this.dailyButton.place(w - 104 - 16 - 200, 12);
    this.dailyText.position.set(w - 104 - 16 - 100, 104);
    this.starsText.position.set(w / 2, 84);
    this.gateText.position.set(w / 2, 116);
    const cols = 10; // 40 levels fit as 10 x 4 under the 720 px stage height
    const bw = 100;
    const bh = 92;
    const gx = 16;
    const gy = 24;
    const x0 = w / 2 - (cols * bw + (cols - 1) * gx) / 2;
    this.levelButtons.forEach((b, i) => b.place(x0 + (i % cols) * (bw + gx), 156 + Math.floor(i / cols) * (bh + gy)));

    this.levelText.position.set(24, 18);
    this.movesText.position.set(24, 56);
    this.pauseButton.place(w - 104, 12);
    this.muteOnPlay = null; // syncMute re-places it for the screen showing
    this.syncMute();
    this.restartButton.place(w - 304, 12);
    this.undoButton.place(w - 404, 12);
    this.hintButton.place(w - 564, 12);
    this.undoCaption.position.set(w - 404 + 44, 102);
    this.restartCaption.position.set(w - 304 + 44, 102);
    this.goalCard.place(Math.max(320, (w - 564 + 300) / 2 - 170), 14);
    this.looseCard.place(w / 2 - 320, h - 60);
    this.tipText.position.set(w / 2, h - 30);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: "#06121f", alpha: 0.75 });
    this.overlayTitle.position.set(w / 2, h * 0.24);
    this.overlayBody.position.set(w / 2, h * 0.45);
    this.overlayPrompt.position.set(w / 2, h * 0.8);
    this.secondaryButton.place(w / 2 - 250, h * 0.66);
    this.primaryButton.place(w / 2 + 10, h * 0.66);

    if (this.level) this.layoutBoard();
  }

  private layoutBoard(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const bottom = this.looseHintDue() ? 72 : this.level.tip ? 60 : 24;
    this.view.setLevel(this.level, this.board, { x: 40, y: HUD_H, w: w - 80, h: h - HUD_H - bottom });
  }

  private showOverlay(title: string, body: string, prompt: string, buttons: boolean): void {
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    this.overlayPrompt.text = prompt;
    this.overlayStars.clear();
    this.primaryButton.visible = buttons;
    this.secondaryButton.visible = buttons;
    this.overlay.visible = true;
  }

  /** Three stars under the title: gold for earned, dim for not. */
  private drawOverlayStars(earned: number): void {
    const g = this.overlayStars.clear();
    const cx = this.game.viewWidth / 2;
    const cy = this.game.designHeight * 0.36;
    for (let i = 0; i < 3; i++) drawStar(g, cx + (i - 1) * 84, cy, 30, i < earned ? "#ffd166" : "#2a3a4c");
  }

  private refreshSelect(): void {
    const g = this.levelMarks.clear();
    this.levelButtons.forEach((b, i) => {
      const id = LEVELS[i]!.id;
      const open = worldOpen(this.progress, LEVELS, i);
      b.enabled = i <= this.progress.unlocked && open;
      b.draw();
      const best = this.progress.best[id];
      if (best !== undefined) {
        // Three small stars along the bottom of the button.
        const earned = starsFor(best, LEVELS[i]!.par);
        for (let k = 0; k < 3; k++) drawStar(g, b.x + b.w / 2 + (k - 1) * 24, b.y + b.h - 16, 9, k < earned ? "#ffd166" : "#1b2a3a");
      }
      if (i === this.progress.unlocked && open) g.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 18).stroke({ color: "#7ee0ff", width: 4 });
    });
    this.starsText.text = `Stars ${totalStars(this.progress, LEVELS)} / ${maxStars(LEVELS)}`;
    const gate = nextGate(this.progress, LEVELS);
    this.gateText.text = gate ? `World ${gate.world} opens at ${gate.stars} stars` : "All worlds open";
    const today = dayKey(new Date());
    const streak = liveStreak(this.progress, today);
    this.dailyText.text = this.progress.dailyDone[today] !== undefined ? `Done today · ${streak} day streak` : streak > 0 ? `${streak} day streak` : "New puzzle every day";
  }

  private drawPlay(dt: number): void {
    const name = this.daily ? `Daily puzzle · ${this.daily}` : `${this.levelIndex + 1}/${LEVELS.length} ·${this.level.name}`;
    if (this.levelText.text !== name) this.levelText.text = name;
    const moves = `Moves ${this.history.length}`;
    if (this.movesText.text !== moves) this.movesText.text = moves;
    this.undoButton.enabled = this.history.length > 0;
    this.restartButton.enabled = this.history.length > 0;
    this.undoButton.draw();
    this.restartButton.draw();
    const captions = Object.keys(this.progress.best).length < CAPTION_LEVELS;
    this.undoCaption.visible = captions && !hasSeenHint(this.progress, "undo");
    this.restartCaption.visible = captions && !hasSeenHint(this.progress, "restart");

    // Win juice: flash fades, the board pops about its centre and shakes briefly; sparks drift off.
    this.winFx = Math.max(0, this.winFx - dt / WIN_FX_S);
    this.shake.update(dt);
    const c = this.view.boardCentre();
    this.view.root.pivot.set(c.x, c.y);
    this.shake.apply(this.view.root, c.x, c.y);
    this.view.root.scale.set(1 + 0.04 * this.winFx * this.winFx);
    this.particles.update(dt);

    const drag = this.press?.drag ? { piece: this.press.piece, x: this.pointer.x, y: this.pointer.y } : undefined;
    // First level: a hand taps the piece to turn until the player's first move.
    let hand: { x: number; y: number } | undefined;
    if (this.levelIndex === 0 && this.history.length === 0 && (this.mode === "playing" || this.mode === "ready")) {
      const first = this.board[0];
      if (first) hand = { x: first.x, y: first.y };
    }
    this.view.draw(this.board, this.tr, { time: this.time, dt, drag, hint: this.hint, hand, flash: this.winFx });
  }

  private drawTitleArt(): void {
    // Three beams meeting in a white lantern, the thumbnail idea in miniature.
    const g = this.titleArt.clear();
    const w = this.game.viewWidth;
    const cx = w / 2;
    const cy = 640;
    const ends: Array<[number, number, number]> = [
      [cx - 420, cy, 1],
      [cx + 420, cy, 4],
      [cx, 720, 2],
    ];
    for (const [x, y, c] of ends) g.moveTo(x, y).lineTo(cx, cy).stroke({ color: COLOR_HEX[c]!, width: 8, alpha: 0.5 });
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
    g.circle(cx, cy, 34 + pulse * 4).fill({ color: "#ffffff", alpha: 0.25 }).circle(cx, cy, 24).fill("#ffffff");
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
