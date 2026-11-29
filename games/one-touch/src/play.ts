import {
  Analytics,
  artRect,
  Button,
  bodyStyle,
  consoleSink,
  displayStyle,
  drawPanel,
  FixedStep,
  GameAudio,
  MusicBed,
  MuteButton,
  objectRadius,
  Particles,
  PauseMenu,
  Scene,
  Shake,
  TeachOverlay,
  displayFamily,
  themeCase,
  type Game,
  type Meta,
  type TapTarget,
} from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { LEVELS } from "./levels";
import { createMeta, dailyLevelIndex, isReturning, nextSkin, recordClear, savedSkin, saveSkin, skinName, streakLine } from "./meta";
import { loadProgress, recordAttempt, recordCrash, recordFinish, saveProgress, type Progress } from "./progress";
import { KITE_SCREEN_X, WorldView } from "./render";
import { initialState, stepFlight, type FlightState } from "./sim/flight";
import type { Level } from "./sim/types";
import { teachSteps, teachWanted } from "./teach-plan";
import { theme } from "./theme";

/**
 * ready     kite hovers at the start, waiting for the first press
 * flying    simulation running
 * crashed   short pause showing the crash, then back to ready
 * complete  level clear overlay, tap to continue (ad break here)
 * paused    pause menu: Resume and Home (Home returns to the level the game opens on)
 * resuming  after a pause: frozen in place until the player presses again
 * busy      waiting on an ad; ignores input
 */
type Mode = "ready" | "flying" | "crashed" | "complete" | "paused" | "resuming" | "busy";

const CRASH_PAUSE_S = 0.6;

const C = theme.colors;
const hexToNum = (hex: string): number => parseInt(hex.slice(1), 16);
const display = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => displayStyle(theme, size, extra);
const body = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => bodyStyle(theme, size, extra);

export class PlayScene extends Scene {
  private readonly progress: Progress;
  private readonly fixed = new FixedStep();
  private readonly view: WorldView;
  private level!: Level;
  private levelIndex: number;
  private state!: FlightState;
  private mode: Mode = "ready";
  private time = 0;
  private crashTimer = 0;
  /** True if the current press started on a button, so it doesn't fly the kite. */
  private pressOnButton = false;
  /** True if the current press started on the pause button (a mute press sets only pressOnButton). */
  private pressOnPause = false;
  private readonly analytics = new Analytics("gust", import.meta.env.DEV ? [consoleSink] : [], this.game.storage);
  private readonly shake = new Shake();
  private readonly particles = new Particles();

  private readonly hud = new Container();
  private readonly levelText = new Text({ text: "", style: display(28) });
  private readonly attemptText = new Text({ text: "", style: body(theme.scale.caption, { fill: C.textMuted }) });
  private readonly percentText = new Text({ text: "", style: display(28) });
  private readonly progressBar = new Graphics();
  private readonly pauseButton = new Graphics();
  private readonly hint = new Text({ text: "", style: body(34, { stroke: { color: C.bg, width: 6 } }) });
  private pauseRect = { x: 0, y: 8, w: 88, h: 88 };
  private readonly mute: MuteButton;
  /** First-minute ghost hand on the ready screen of a brand-new save. */
  private readonly teach: TeachOverlay;
  /** Background music: the shared "gust" preset, on only while the kite is flying. */
  private readonly music: MusicBed;
  /** Ad pacing: a level clear counts as a run; a break at most before every second one, never from pause. */
  private readonly breaks: RunBreaks;
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: display(theme.scale.heading, { fill: C.accent }) });
  private readonly overlayBody = new Text({ text: "", style: body(theme.scale.body, { align: "center" }) });
  private readonly overlayPrompt = new Text({ text: "", style: display(34, { fill: C.primary }) });
  /** Return loop (#250): daily flight, streak, achievements and kite colours. Shown only to a player who has cleared a level. */
  private readonly meta: Meta;
  private daily = false;
  /** Flights this visit to the level, including the one flying now (stars on the clear screen). */
  private runAttempts = 0;
  private skin: string;
  private extraLines = 0;
  private readonly dailyButton = new Button(theme, "Daily flight", "secondary", 340);
  private readonly skinButton = new Button(theme, "Kite: Orchid", "secondary", 340);
  private readonly metaText = new Text({ text: "", style: body(theme.scale.caption, { fill: C.textMuted }) });
  private tappedDaily = false;
  private tappedSkin = false;
  /** Shared pause menu (#231). Rebuilt in resize() because the view width changes with the window. */
  private pauseMenu = new PauseMenu(theme);

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "flying") this.pause();
  };

  /** False until the portal SDK has loaded; the ready screen shows "Loading…" until then. */
  private sdkReady = false;
  /** Dev only: decision path flown automatically (one entry per 6 steps). */
  private autoPath: boolean[] | null = null;
  private autoStep = 0;
  private readyTime = 0;

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    startLevel?: number,
    /** Dev only: returns a winning hold/release path for a level (see sim/solver). */
    private readonly autopilot?: (level: Level) => boolean[],
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "gust");
    this.breaks = new RunBreaks(portal);
    this.progress = loadProgress(game.storage);
    this.meta = createMeta(game.storage);
    this.skin = savedSkin(this.meta, game.storage);
    this.teach = new TeachOverlay(game.storage, "first-flight", {
      color: C.text,
      textColor: C.text,
      panelColor: C.surface,
      fontFamily: displayFamily(theme),
    });
    this.levelIndex = clampLevel(startLevel ?? this.progress.unlocked);
    this.view = new WorldView(game.viewWidth, game.designHeight);
    this.view.setSkin(this.skin);
    this.buildHud();
    this.hud.addChild(this.teach.root);
    this.root.addChild(this.view.root, this.particles.root, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.loadLevel(this.levelIndex);
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  update(dt: number): void {
    this.time += dt;
    const input = this.game.input;
    this.tappedDaily = false;
    this.tappedSkin = false;
    this.shake.update(dt);
    this.shake.apply(this.view.root);
    this.particles.update(dt);
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // Phone turned upright mid-flight: pause rather than let the kite crash.
    if (this.game.blocked && this.mode === "flying") this.pause();

    if (input.pressed) {
      // Only a pointer press can land on a button; a key press leaves the (stale) pointer position alone.
      const p = this.game.toDesign(input.pointer.x, input.pointer.y);
      const onSkip = input.pointerPressed && this.teach.skipContains(p);
      if (onSkip) this.teach.skip();
      const onMute = input.pointerPressed && !onSkip && this.mute.contains(p);
      this.pressOnPause = input.pointerPressed && !onSkip && !onMute && this.pointerOnPauseButton();
      const ready = input.pointerPressed && !onSkip && !onMute && !this.pressOnPause && this.mode === "ready" && this.sdkReady;
      this.tappedDaily = ready && this.dailyButton.root.visible && this.dailyButton.contains(p);
      this.tappedSkin = ready && !this.tappedDaily && this.skinButton.root.visible && this.skinButton.contains(p);
      this.pressOnButton = onSkip || onMute || this.pressOnPause || this.tappedDaily || this.tappedSkin;
      if (onMute) this.mute.toggle();
    }
    const pausePressed =
      input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && this.pressOnPause);
    const tap = input.pressed && !this.pressOnButton;
    const holding = input.held && !this.pressOnButton;

    switch (this.mode) {
      case "ready":
        if (!this.sdkReady) break;
        this.readyTime += dt;
        if (this.tappedDaily) this.onDailyButton();
        else if (this.tappedSkin) this.cycleSkin();
        else if (tap || (this.autopilot && this.readyTime > 0.8)) this.startFlight();
        break;

      case "flying":
        if (pausePressed) {
          this.pause();
          break;
        }
        this.fixed.advance(dt, (step) => {
          const hold = this.autoPath ? (this.autoPath[Math.floor(this.autoStep++ / 6)] ?? false) : holding;
          stepFlight(this.level, this.state, hold, step);
        });
        if (this.state.status === "crashed") this.onCrash();
        else if (this.state.status === "finished") this.onFinish();
        break;

      case "crashed":
        this.crashTimer -= dt;
        if (this.crashTimer <= 0) this.resetToStart();
        break;

      case "complete":
        if (tap) void this.continueToNext();
        break;

      case "paused":
        if (pausePressed) this.resumeFromPause();
        else if (tap) {
          // Only the two buttons act; a tap anywhere else does nothing.
          const choice = this.pauseMenu.tapAt(this.game.toDesign(input.pointer.x, input.pointer.y));
          if (choice === "resume") this.resumeFromPause();
          else if (choice === "home") this.goHome();
        }
        break;

      case "resuming":
        if (tap) {
          this.mode = "flying";
          this.fixed.reset();
          this.hint.visible = false;
          this.portal.gameplayStart();
        }
        break;

      case "busy":
        break;
    }

    // Music only while actually flying: off on ready, crash, complete, pause, resume-wait and ads.
    this.music.update(this.mode === "flying");
    this.updateTeach(dt);

    const bob = this.mode === "ready" ? Math.sin(this.time * 3) * 6 : 0;
    this.view.draw(this.level, this.state, this.time, this.mode === "crashed", bob);
    this.updateHud();
  }

  /** Shows the ghost hand only at the start of the very first run; hidden in every other state. */
  private updateTeach(dt: number): void {
    const wanted = teachWanted({ mode: this.mode, sdkReady: this.sdkReady, levelIndex: this.levelIndex, progress: this.progress });
    if (!wanted || this.teach.progress.taught) {
      this.teach.root.visible = false;
      return;
    }
    if (!this.teach.active) this.teach.start(teachSteps(this.game.viewWidth, this.game.designHeight));
    this.teach.root.visible = this.teach.active;
    this.teach.update(dt);
  }

  /** Call once the portal SDK is initialised; enables starting a flight. */
  markReady(): void {
    this.sdkReady = true;
    if (this.mode === "ready") this.hint.text = "Hold to rise · let go to fall";
  }

  // --- flow -------------------------------------------------------------

  private loadLevel(index: number): void {
    this.levelIndex = clampLevel(index);
    this.runAttempts = 0;
    this.level = LEVELS[this.levelIndex]!;
    this.view.setLevel(this.level);
    this.resetToStart();
  }

  private resetToStart(): void {
    this.state = initialState(this.level);
    this.view.clearTrail();
    this.fixed.reset();
    this.mode = "ready";
    this.readyTime = 0;
    this.overlay.visible = false;
    this.hint.text = this.sdkReady ? "Hold to rise · let go to fall" : "Loading…";
    this.hint.visible = true;
  }

  private startFlight(): void {
    if (this.autopilot) {
      this.autoPath = this.autopilot(this.level);
      this.autoStep = 0;
    }
    this.mode = "flying";
    this.runAttempts += 1;
    this.hint.visible = false;
    this.teach.complete();
    this.teach.root.visible = false;
    recordAttempt(this.progress, this.level.id);
    this.analytics.levelStart(this.level.id, { attempt: this.progress.attempts[this.level.id] ?? 1 });
    this.audio.play("jump");
    // Poki: gameplayStart on the player's first input, not on load.
    this.portal.gameplayStart();
  }

  private onCrash(): void {
    this.mode = "crashed";
    this.crashTimer = CRASH_PAUSE_S;
    this.portal.gameplayStop();
    this.analytics.levelFail(this.level.id, { progress: Math.round((100 * this.state.x) / this.level.length) });
    this.audio.play("hit");
    this.shake.add(0.6);
    this.particles.burst(KITE_SCREEN_X, this.state.y, {
      count: 22,
      colors: [hexToNum(C.danger), hexToNum(C.primary), hexToNum(C.text)],
      speed: [120, 380],
    });
    recordCrash(this.progress, this.level.id, this.state.x);
    saveProgress(this.game.storage, this.progress);
  }

  private onFinish(): void {
    this.portal.gameplayStop();
    this.breaks.runEnded();
    this.analytics.levelComplete(this.level.id, { attempt: this.progress.attempts[this.level.id] ?? 1 });
    this.audio.play("win");
    this.shake.add(0.25);
    this.particles.burst(KITE_SCREEN_X, this.state.y, {
      count: 40,
      colors: [hexToNum(C.accent), hexToNum(C.primary), hexToNum(C.text)],
      speed: [150, 480],
      gravity: 300,
    });
    const firstClear = recordFinish(this.progress, this.level.id, this.levelIndex, LEVELS.length);
    saveProgress(this.game.storage, this.progress);
    const rec = recordClear(this.meta, {
      firstClear,
      attempts: this.runAttempts,
      clearedCount: Object.keys(this.progress.clearedOnAttempt).length,
      daily: this.daily,
    });

    const onAttempt = this.progress.clearedOnAttempt[this.level.id] ?? 1;
    const detail = firstClear
      ? onAttempt === 1
        ? "First try!"
        : `Cleared on attempt ${onAttempt}`
      : `First cleared on attempt ${onAttempt}`;
    const last = this.levelIndex === LEVELS.length - 1;
    // Daily result and achievements go under the level name; at most two extra lines, the rest wait for the next clear.
    const extra = rec.lines.slice(0, 2);
    this.showOverlay(
      this.daily ? "Daily clear!" : last ? "All clear!" : "Level clear!",
      [this.level.name, detail, ...extra].join("\n"),
      this.daily ? "Tap to go back to the levels" : last ? "Tap to play again from level 1" : "Tap for the next level",
      extra.length,
    );
    this.mode = "complete";
  }

  private async continueToNext(): Promise<void> {
    this.mode = "busy";
    // Natural break between levels; RunBreaks lets one through at most every second clear.
    await this.breaks.beforeNextRun();
    if (this.daily) {
      this.daily = false;
      this.loadLevel(clampLevel(this.progress.unlocked));
      return;
    }
    const next = this.levelIndex + 1 >= LEVELS.length ? 0 : this.levelIndex + 1;
    this.loadLevel(next);
  }

  /** Ready-screen button: start today's flight, or leave it for the level the game opens on. */
  private onDailyButton(): void {
    if (this.daily) {
      this.daily = false;
      this.loadLevel(clampLevel(this.progress.unlocked));
    } else {
      this.daily = true;
      this.loadLevel(dailyLevelIndex(this.meta, this.progress.unlocked, LEVELS.length));
    }
  }

  private cycleSkin(): void {
    this.skin = nextSkin(this.meta, this.skin).id;
    saveSkin(this.game.storage, this.skin);
    this.view.setSkin(this.skin);
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.analytics.track("pause", { level: this.level.id });
    this.pauseMenu.show(this.level.name);
  }

  /** Pause menu, Home: leave this attempt and go back to where the game opens (the unlocked level, ready to fly). */
  private goHome(): void {
    this.pauseMenu.hide();
    this.daily = false;
    this.loadLevel(clampLevel(this.progress.unlocked));
  }

  private resumeFromPause(): void {
    // No ad here: resuming a pause is not a natural break.
    this.pauseMenu.hide();
    this.overlay.visible = false;
    this.mode = "resuming";
    this.hint.text = "Hold to continue";
    this.hint.visible = true;
  }

  // --- HUD --------------------------------------------------------------

  private buildHud(): void {
    this.levelText.position.set(24, 18);
    this.attemptText.position.set(24, 54);
    this.percentText.anchor.set(1, 0);
    this.hint.anchor.set(0.5);
    this.metaText.position.set(24, 84);
    this.hud.addChild(this.progressBar, this.levelText, this.attemptText, this.percentText, this.pauseButton, this.hint, this.metaText, this.dailyButton.root, this.skinButton.root);
    this.dailyButton.root.visible = false;
    this.skinButton.root.visible = false;
    // The mute button is a root child (after the overlay), so it stays visible and tappable on every screen.

    for (const t of [this.overlayTitle, this.overlayBody, this.overlayPrompt]) t.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.overlayTitle, this.overlayBody, this.overlayPrompt);
    this.overlay.visible = false;
  }

  /** Lay out everything that depends on the visible width. */
  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.view.setViewWidth(w);

    const b = (this.pauseRect = { x: w - 100, y: 8, w: 88, h: 88 });
    this.pauseButton.clear();
    this.pauseButton.roundRect(b.x, b.y, b.w, b.h, objectRadius(theme, b.w, b.h)).fill({ color: C.surface, alpha: 0.85 });
    artRect(this.pauseButton, theme, b.x, b.y, b.w, b.h, objectRadius(theme, b.w, b.h), C.text, { fill: 0, glow: 1 });
    this.pauseButton
      .roundRect(b.x + 28, b.y + 22, 12, 44, 6)
      .roundRect(b.x + 48, b.y + 22, 12, 44, 6)
      .fill(C.text);
    this.mute.place(b.x - 100, b.y);
    // Top-centre is the progress bar, so Skip goes under the level text at the top left.
    this.teach.placeSkip(24, 110);
    this.percentText.position.set(b.x - 120, 24);
    this.hint.position.set(w / 2, h * 0.82);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: C.overlay, alpha: 0.75 });
    this.layoutOverlay();

    const wasOpen = this.pauseMenu.visible;
    const subtitle = this.level?.name ?? "";
    this.root.removeChild(this.pauseMenu.root);
    this.pauseMenu.root.destroy({ children: true });
    this.pauseMenu = new PauseMenu(theme, { w, h });
    this.root.addChildAt(this.pauseMenu.root, this.root.children.indexOf(this.mute.root));
    if (wasOpen) this.pauseMenu.show(subtitle);
  }

  /** The panel grows by one line height per extra body line (daily result, achievements) so nothing crowds the title or prompt. */
  private layoutOverlay(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const pw = Math.min(800, w - 80);
    const ph = 380 + this.extraLines * 44;
    this.overlayPanel.clear();
    drawPanel(this.overlayPanel, theme, (w - pw) / 2, (h - ph) / 2, pw, ph);
    this.overlayTitle.position.set(w / 2, h / 2 - ph / 2 + 85);
    this.overlayBody.position.set(w / 2, h / 2 + 5);
    this.overlayPrompt.position.set(w / 2, h / 2 + ph / 2 - 75);
  }

  private showOverlay(title: string, body: string, prompt: string, extraLines = 0): void {
    if (extraLines !== this.extraLines) {
      this.extraLines = extraLines;
      this.layoutOverlay();
    }
    this.overlayTitle.text = themeCase(theme, title);
    this.overlayBody.text = body;
    this.overlayPrompt.text = prompt;
    this.overlay.visible = true;
  }

  private updateHud(): void {
    setText(this.levelText, `${this.levelIndex + 1}/${LEVELS.length} · ${this.level.name}`);
    setText(this.attemptText, `Attempt ${Math.max(1, this.progress.attempts[this.level.id] ?? 1)}`);
    const p = Math.min(1, this.state.x / this.level.length);
    setText(this.percentText, `${Math.floor(p * 100)}%`);

    const barW = 360;
    const x = (this.game.viewWidth - barW) / 2;
    this.progressBar.clear();
    this.progressBar.roundRect(x, 30, barW, 10, 5).fill({ color: C.surface, alpha: 0.9 });
    artRect(this.progressBar, theme, x, 30, Math.max(10, barW * p), 10, 5, C.primary, { fill: 0.7, width: 2, glow: 1 });

    this.updateMetaUi();

    if (this.hint.visible) this.hint.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);
    if (this.mode === "complete") this.overlayPrompt.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);
  }

  /**
   * Ready screen of a returning player: streak line, "Daily flight" (or "Back to levels" while in it) and the kite
   * colour button. A new save, and every other mode, shows none of it.
   */
  private updateMetaUi(): void {
    const show = this.mode === "ready" && this.sdkReady && isReturning(this.progress);
    const dailyShown = show && (this.daily || !this.meta.daily().done);
    const skinShown = show && !this.daily && this.meta.collectionProgress().have > 1;
    setText(this.metaText, show ? streakLine(this.meta) : "");
    this.dailyButton.root.visible = dailyShown;
    this.skinButton.root.visible = skinShown;
    if (!show) return;
    this.dailyButton.setText(this.daily ? "Back to levels" : "Daily flight");
    this.skinButton.setText(`Kite: ${skinName(this.skin)}`);
    // Bottom row, under the hint. Side by side when both show, centred when alone.
    const w = this.game.viewWidth;
    const y = this.game.designHeight - 62;
    const both = dailyShown && skinShown;
    this.dailyButton.place(both ? w / 2 - 190 : w / 2, y);
    this.skinButton.place(both ? w / 2 + 190 : w / 2, y);
  }

  override tapTargets(): TapTarget[] {
    const mute = { x: this.pauseRect.x - 100, y: this.pauseRect.y, w: 88, h: 88, label: "mute" };
    if (this.mode === "paused") return [mute, { ...this.pauseMenu.resumeButton.bounds, label: "resume" }, { ...this.pauseMenu.homeButton.bounds, label: "home" }];
    if (this.mode === "busy") return [mute];
    const targets: TapTarget[] = [{ ...this.pauseRect, label: "pause" }, mute];
    if (this.dailyButton.root.visible) targets.push({ ...this.dailyButton.bounds, label: "daily" });
    if (this.skinButton.root.visible) targets.push({ ...this.skinButton.bounds, label: "kite" });
    return targets;
  }

  private pointerOnPauseButton(): boolean {
    const p = this.game.toDesign(this.game.input.pointer.x, this.game.input.pointer.y);
    const b = this.pauseRect;
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }
}

function clampLevel(i: number): number {
  return Math.max(0, Math.min(LEVELS.length - 1, Math.floor(i)));
}

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
