import { CommandBuffer } from "./cmd-buffer";
import { Button, EndPanel, FixedStep, HitStop, MusicBed, MuteButton, Particles, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, displayFamily, displayStyle, drawPanel, hashSeed, itchLinks, openLink, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { afterBreak, tipsDone } from "./flow";
import { endGoal } from "./goal";
import { Hangar } from "./hangar";
import { Interpolator } from "./interp";
import { loadProgress, recordRun, saveProgress, type Progress } from "./progress";
import { WorldView, hexNum } from "./render";
import { applyRun, dayKey, liveStreak, missionDay, missionsForDay, type MissionResult } from "./missions";
import { balance, hasAffordableUnlock } from "./shop";
import { activeWorld, rulesFor } from "./worlds";
import { TapHold, initialState, revive, score, stepOrbit, type Command, type OrbitState } from "./sim/orbit";
import { theme } from "./theme";

/**
 * title     title screen with a Play button
 * ready     ship orbits, waiting for the first tap (which also hops out)
 * playing   simulation running
 * crashed   short pause showing the crash
 * offer     "Continue?" (rewarded, at most once per run, only after a decent run)
 * over      score screen with Retry and Menu (ad break on both)
 * paused    pause menu: Resume and Home (Home goes to the title screen, no ad)
 * resuming  after an ad: frozen until the player taps
 * hangar    the stardust shop (opened from the title or game-over screen)
 * busy      waiting on an ad; ignores input
 */
type Mode = "title" | "ready" | "playing" | "crashed" | "offer" | "over" | "paused" | "resuming" | "hangar" | "busy";

const CRASH_PAUSE_S = 0.7;
const HOP_PULSE_S = 0.18;
const REDUCED_MOTION = (() => {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
})();
const colors = theme.colors;
const display = (size: number, extra = {}) => displayStyle(theme, size, extra);
const body = (size: number, extra = {}) => bodyStyle(theme, size, extra);
/** HUD buttons are this big in design px (about 44 px on a phone). */
const BTN = 88;
/** Mission panel: first row offset and row pitch (two lines of text, a count line and a bar). */
const ROW0 = 44;
const ROW_PITCH = 124;
/** A run must last this long before "Continue?" is offered. */
const CONTINUE_MIN_TIME = 15;

export class PlayScene extends Scene {
  private readonly progress: Progress;
  private readonly fixed = new FixedStep();
  private readonly tapHold = new TapHold();
  private readonly cmdBuffer = new CommandBuffer();
  private readonly muteButton: MuteButton;
  private readonly view: WorldView;
  private state: OrbitState;
  private mode: Mode = "title";
  private time = 0;
  private modeTime = 0;
  private runCount = 0;
  /** Decides when Retry is preceded by a mid-roll (every second run, 90 s gap, never before the first, never on Menu or pause). */
  private readonly breaks: RunBreaks;
  private continued = false;
  private newBest = false;
  private pressOnButton = false;
  private readonly interp = new Interpolator();
  /** Render interpolation factor from the last fixed-step advance. */
  private alpha = 1;
  private hopPulse = 0;
  private dustPulse = 0;
  private learnedHop = false;
  private learnedDrop = false;
  private readonly shake = new Shake(14, 0, 2.2, REDUCED_MOTION ? 0 : 1);
  private readonly hitStop = new HitStop();
  private readonly particles = new Particles(160);
  private readonly world = new Container();
  private readonly goalHint = new Container();
  private readonly goalIcons = new Graphics();
  private readonly goalDust = new Text({ text: "Grab for points", style: body(31, { fill: colors.primary, stroke: { color: colors.bg, width: 5 } }) });
  private readonly goalDebris = new Text({ text: "Dodge", style: body(31, { fill: colors.danger, stroke: { color: colors.bg, width: 5 } }) });
  private sdkReady = false;

  private readonly hud = new Container();
  private readonly scoreText = new Text({ text: "", style: display(52) });
  private readonly bestText = new Text({ text: "", style: body(31, { fill: colors.textMuted }) });
  private readonly dustText = new Text({ text: "", style: display(32, { fill: colors.primary }) });
  private readonly pauseButton = new Graphics();
  private pauseRect = { x: 0, y: 12, w: BTN, h: BTN };
  private readonly hint = new Text({ text: "", style: display(40, { align: "center", stroke: { color: colors.bg, width: 3 } }) });
  private readonly subHint = new Text({ text: "", style: body(31, { fill: colors.textMuted, align: "center", stroke: { color: colors.bg, width: 5 } }) });
  private readonly hopArrow = new Graphics();

  private readonly overlay = new Container();
  /** Background music: the shared `ringhop` preset, on while a run is being flown. */
  private readonly music: MusicBed;
  /** Ghost-hand demo of the first tap (hop out) and first hold (drop in), shown once per device. */
  private readonly teach: TeachOverlay;
  /** Game-over extras: progress towards the next hangar item, and (itch only) Rate and More games links. */
  private readonly end = new EndPanel(theme);
  private readonly overlayDim = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: display(theme.scale.title) });
  private readonly overlayBody = new Text({ text: "", style: body(theme.scale.body, { align: "center" }) });
  private readonly playButton = new Button(theme, "Play", "primary", 280);
  private readonly retryButton = new Button(theme, "Retry", "primary", 280);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 280);
  /** Shared pause menu (#231). Rebuilt in resize() because the view width changes with the window. */
  private pauseMenu = new PauseMenu(theme);
  private readonly continueButton = new Button(theme, "Continue", "primary", 340);
  private readonly skipButton = new Button(theme, "No thanks", "secondary", 340);
  private readonly hangarButton = new Button(theme, "Hangar", "secondary", 280);
  /** Today's missions, shown on the title and game-over screens at the left. */
  private readonly missionPanel = new Container();
  private readonly missionBars = new Graphics();
  private readonly missionLabels: Text[] = [0, 1, 2].map(() => new Text({ text: "", style: display(theme.scale.caption) }));
  private readonly missionHead = new Text({ text: "", style: display(theme.scale.caption, { fill: colors.primary }) });
  private readonly missionRows: Text[] = [0, 1, 2].map(() => new Text({ text: "", style: body(theme.scale.caption, { wordWrap: true, wordWrapWidth: 296 }) }));
  /** What the run that just ended did to the missions, until the next run starts. */
  private missionRes: MissionResult | null = null;
  private readonly hangar: Hangar;
  /** Where the hangar was opened from, so Back returns there. */
  private hangarFrom: "title" | "over" = "title";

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
    /** Dev only: let the bot fly and click through the menus. */
    private readonly autopilot?: (s: OrbitState) => Command,
  ) {
    super(game);
    this.breaks = new RunBreaks(portal);
    this.music = MusicBed.forAudio(audio, "ringhop");
    this.progress = loadProgress(game.storage);
    this.teach = new TeachOverlay(game.storage, "first-hop", { color: colors.text, textColor: colors.text, panelColor: colors.surface, fontFamily: displayFamily(theme) });
    // Players who already learned both moves before this overlay existed do not need the demo.
    if (this.progress.tipsDone) this.teach.markTaught();
    this.state = initialState(this.nextSeed(), rulesFor(this.progress));
    this.view = new WorldView(game.viewWidth, game.designHeight);
    this.view.setLook(this.progress.ship, this.progress.trail);
    this.view.setWorld(activeWorld(this.progress).id);
    this.hangar = new Hangar(
      this.progress,
      () => saveProgress(this.game.storage, this.progress),
      () => {
        this.view.setLook(this.progress.ship, this.progress.trail);
        this.view.setWorld(activeWorld(this.progress).id);
      },
      (kind) => (kind === "buy" ? this.sfx("stardust", "coin", 0.6) : kind === "equip" ? this.sfx("hop", "click", 0.4) : this.audio.play("lose")),
    );
    this.muteButton = new MuteButton(audio, BTN);
    this.buildHud();
    this.world.addChild(this.view.root, this.hopArrow);
    // The mute button sits above the overlay so it works on every screen; particles on top of all.
    this.root.addChild(this.world, this.hud, this.overlay, this.hangar.root, this.pauseMenu.root, this.muteButton.root, this.particles.root);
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
    this.music.update(this.mode === "playing");
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const fxScale = this.hitStop.scale(dt);
    this.shake.update(dt * fxScale);
    this.shake.apply(this.world);
    this.particles.update(dt * fxScale);
    this.hopPulse = Math.max(0, this.hopPulse - dt / HOP_PULSE_S);
    this.dustPulse = Math.max(0, this.dustPulse - dt / 0.25);

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    let pauseTapped = false;
    // A new press (pointer or key) starts clean; only a pointer press can land on a button.
    if (input.pressed) this.pressOnButton = false;
    if (input.pointerPressed) {
      const onMute = this.muteVisible() && this.muteButton.contains(p);
      if (onMute) this.muteButton.toggle();
      pauseTapped = this.pauseVisible() && this.onPause(p);
      // Skip on the demo: not a hop, and it must not count as "learned".
      const onSkip = this.teach.skipContains(p);
      if (onSkip) this.teach.skip();
      this.pressOnButton = onMute || pauseTapped || onSkip;
    }
    if (input.wasPressed("KeyM")) this.muteButton.toggle();
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && pauseTapped);
    const tap = input.pressed && !this.pressOnButton;
    const confirm = input.wasPressed("Enter") || input.wasPressed("Space");
    const auto = this.autopilot && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (tap && this.hangarButton.contains(p)) this.openHangar("title");
        else if (this.sdkReady && ((tap && this.playButton.contains(p)) || confirm || auto)) void this.play();
        break;

      case "ready": {
        const key = input.wasPressed("ArrowUp") || input.wasPressed("ArrowDown");
        if (tap || key || auto) {
          this.startRun();
          // The first tap is also the first hop: let TapHold see this press.
          this.tapHold.update(input.pressed, input.held, input.released, input.holdTime, this.state.ring);
          if (key) this.tapHold.cancel();
          this.stepWith(key ? (input.wasPressed("ArrowUp") ? 1 : -1) : 0, dt);
        }
        break;
      }

      case "playing": {
        if (pausePressed) {
          this.pause();
          break;
        }
        let cmd: Command = this.pressOnButton ? 0 : this.tapHold.update(input.pressed, input.held, input.released, input.holdTime, this.state.ring);
        if (input.wasPressed("ArrowUp")) cmd = 1;
        if (input.wasPressed("ArrowDown")) cmd = -1;
        this.stepWith(cmd, dt);
        break;
      }

      case "crashed":
        if (this.modeTime >= CRASH_PAUSE_S) {
          if (!this.continued && this.state.time >= CONTINUE_MIN_TIME) this.showOffer();
          else this.showOver();
        }
        break;

      case "offer":
        if ((tap && this.continueButton.contains(p)) || (auto && this.modeTime > 1)) void this.tryContinue();
        else if ((tap && this.skipButton.contains(p)) || input.wasPressed("Escape")) this.showOver();
        break;

      case "over": {
        const link = tap ? this.end.linkAt(p) : null;
        if (link) openLink(link);
        else if (tap && this.hangarButton.contains(p)) this.openHangar("over");
        else if ((tap && this.retryButton.contains(p)) || confirm || (auto && this.modeTime > 1.5)) void this.retry();
        else if ((tap && this.menuButton.contains(p)) || input.wasPressed("Escape")) this.menu();
        break;
      }

      case "paused":
        // P, Esc and Enter/Space resume; a tap acts only on the two buttons.
        if (pausePressed || confirm) this.resumeFromPause();
        else if (tap) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resumeFromPause();
          else if (choice === "home") this.goHome();
        }
        break;

      case "resuming":
        if (tap || confirm || auto) {
          this.tapHold.cancel();
          this.toPlaying();
        }
        break;

      case "hangar":
        if (this.hangar.update(p, input.pointerPressed && !this.pressOnButton) === "back" || input.wasPressed("Escape")) this.closeHangar();
        break;

      case "busy":
        break;
    }
    this.hangar.draw(this.time);

    const spin = this.mode === "title" || this.mode === "ready" ? Math.PI / 2 + this.time * 1.2 : undefined;
    if (spin !== undefined) this.state.angle = spin;
    this.drawWorld(spin);
    this.updateTeach(dt);
    this.updateHud();
  }

  // --- flow -------------------------------------------------------------

  private stepWith(first: Command, dt: number): void {
    const hopsBefore = this.state.hops;
    const dustBefore = this.state.dustCollected;
    const ringBefore = this.state.ring;
    // The buffer holds a command until a step consumes it (a frame can run zero steps).
    // The returned alpha lets the renderer draw between the last two steps.
    this.alpha = this.cmdBuffer.advance(this.fixed, first, dt, (cmd, step) => {
      const c = this.autopilot ? this.autopilot(this.state) : cmd;
      this.interp.capture(this.state);
      stepOrbit(this.state, c, step);
    });
    const at = this.shipScreenPoint();
    if (this.state.hops > hopsBefore) {
      this.sfx("hop", "click", 0.4);
      if (!REDUCED_MOTION) this.hopPulse = 1;
      this.burst(at, 5, { colors: [hexNum(colors.text), hexNum(colors.primary)], speed: [40, 140], life: [0.15, 0.3], size: [2, 4] });
      if (this.state.ring > ringBefore) this.learnedHop = true;
      else if (this.state.ring < ringBefore) this.learnedDrop = true;
      if (!this.progress.tipsDone && tipsDone(this.learnedHop, this.learnedDrop)) {
        this.progress.tipsDone = true;
        saveProgress(this.game.storage, this.progress);
      }
    }
    if (this.state.dustCollected > dustBefore) {
      this.sfx("stardust", "coin", 0.5);
      this.dustPulse = REDUCED_MOTION ? 0 : 1;
      this.burst(at, 12, { colors: [hexNum(colors.primary), hexNum(colors.accent), hexNum(colors.text)], speed: [60, 240], life: [0.3, 0.6], size: [2, 5] });
    }
    if (this.state.status === "crashed") {
      this.sfx("crash", "lose", 0.6);
      this.shake.add(0.85);
      if (!REDUCED_MOTION) this.hitStop.trigger(0.07);
      this.burst(at, 28, { colors: [hexNum(colors.primary), hexNum(colors.text), hexNum(theme.materials.fire!)], speed: [120, 420], life: [0.4, 0.9], size: [3, 7] });
      this.onCrash();
    }
  }

  /** Cheap particle burst; counts shrink under reduced motion. */
  private burst(at: { x: number; y: number }, count: number, o: Parameters<Particles["burst"]>[2]): void {
    this.particles.burst(at.x, at.y, { gravity: 300, ...o, count: REDUCED_MOTION ? Math.ceil(count * 0.3) : count });
  }

  private shipScreenPoint(): { x: number; y: number } {
    return this.view.shipPoint(this.state.radius, this.state.angle);
  }

  private drawWorld(spin: number | undefined): void {
    const s = this.state;
    const crashed = this.mode === "crashed" || this.mode === "offer" || this.mode === "over";
    const live = this.mode === "playing";
    const a = live ? this.alpha : 1;
    this.view.draw(s, this.time, {
      crashT: crashed ? this.modeTime : undefined,
      shipScale: 1 + 0.6 * this.hopPulse,
      shipAngle: spin ?? (live ? this.interp.shipAngle(s, a) : undefined),
      shipRadius: live ? this.interp.shipRadius(s, a) : undefined,
      hazardAngle: live ? (h) => this.interp.hazardAngle(h, a) : undefined,
    });
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.modeTime = 0;
  }

  private toTitle(): void {
    this.setMode("title");
    this.state = initialState(this.nextSeed(), rulesFor(this.progress));
    this.interp.reset();
    this.showOverlay(themeCase(theme, "Ringhop"), "Hop between orbits. Dodge the debris.\nGrab stardust. Chase your best score.");
    this.overlayTitle.style.fill = colors.accent;
    this.showButtons(this.playButton, this.hangarButton);
    this.missionRes = null;
    this.showMissions();
    if (!this.sdkReady) this.playButton.setText("Loading…");
  }

  private async play(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    // GameDistribution's mandatory pre-roll; nothing elsewhere. Then wait for a tap.
    const adShown = await this.portal.playBreak();
    this.toReady();
    if (!adShown) {
      // No pre-roll: the Play tap starts the run directly (ship orbiting, "Tap to hop out").
      this.startRun();
      this.tapHold.cancel(); // the Play press must not count as a hop or hold
    }
    // After an ad the next tap is required (fresh gesture), so stay in "ready".
  }

  private toReady(): void {
    this.state = initialState(this.nextSeed(), rulesFor(this.progress));
    this.continued = false;
    this.newBest = false;
    this.missionRes = null;
    this.fixed.reset();
    this.interp.reset();
    this.alpha = 1;
    this.overlay.visible = false;
    this.setMode("ready");
  }

  private startRun(): void {
    this.state.angle = Math.PI / 2 + this.time * 1.2;
    this.toPlaying();
  }

  private toPlaying(): void {
    this.setMode("playing");
    this.fixed.reset();
    this.interp.reset();
    this.alpha = 1;
    this.cmdBuffer.clear();
    // First input of a run or after a pause.
    this.portal.gameplayStart();
  }

  private onCrash(): void {
    this.setMode("crashed");
    this.portal.gameplayStop();
  }

  private showOffer(): void {
    this.setMode("offer");
    this.showOverlay(themeCase(theme, "Crashed!"), `Score ${score(this.state)}`);
    this.overlayTitle.style.fill = colors.danger;
    this.showButtons(this.continueButton, this.skipButton);
  }

  private async tryContinue(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    this.continued = true;
    const ok = await this.portal.rewardedBreak();
    if (!ok) {
      this.showOver();
      return;
    }
    revive(this.state);
    this.setMode("resuming");
  }

  private showOver(): void {
    const s = this.state;
    const final = score(s);
    this.newBest = recordRun(this.progress, { time: s.time, score: final, cause: s.cause ?? "debris", ring: s.ring }, s.dustCollected);
    saveProgress(this.game.storage, this.progress);
    this.runCount++;
    this.breaks.runEnded();
    // Missions: today's three; completed ones pay stardust now.
    this.missionRes = applyRun(this.progress, dayKey(new Date()), { dust: s.dustCollected, hops: s.hops, seconds: s.time, score: final, outerSeconds: s.ringTime[2] ?? 0 });
    saveProgress(this.game.storage, this.progress);
    this.renderOver();
    if (this.newBest && s.time > 1) {
      // New best: gold fountain from the title, with the pickup chime.
      this.sfx("stardust", "coin", 0.5);
      const w = this.game.viewWidth;
      const h = this.game.designHeight;
      this.burst({ x: w / 2, y: h * 0.24 }, 36, { colors: [hexNum(colors.primary), hexNum(colors.accent), hexNum(colors.accent), hexNum(colors.text)], angle: -Math.PI / 2, spread: Math.PI * 1.1, speed: [180, 520], life: [0.7, 1.3], size: [3, 7] });
    }
  }

  /** The game-over screen for the run in `state`; also used to come back from the hangar without recording the run twice. */
  private renderOver(): void {
    const s = this.state;
    this.setMode("over");
    const head = this.newBest ? "New best!" : "Game over";
    const shop = `◆ ${balance(this.progress)} to spend`;
    this.showOverlay(themeCase(theme, head), `Score ${score(s)}   ·   Best ${this.progress.best}\n${s.time.toFixed(1)} s   ·   ${s.dustCollected} stardust\n${shop}`);
    this.overlayTitle.style.fill = this.newBest ? colors.primary : colors.text;
    this.showButtons(this.retryButton, this.menuButton, this.hangarButton);
    this.showMissions();
    this.end.show(endGoal(this.progress), import.meta.env.VITE_PORTAL === "itch" && this.endLinksFit() ? itchLinks("ringhop") : []);
    this.layoutEnd();
  }

  /** Goal bar under the Hangar button; the links, where there is room, in a column on the free right side. */
  private layoutEnd(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.end.placeGoal(w / 2, h * 0.6 + 104 + 44 + 16);
    // The right column starts past the Menu button's right edge (w / 2 + 170 + 140).
    this.end.placeLinks(w - 24 - 135, h * 0.6 - 44, "column");
  }

  /** Whether the right column is clear of the Menu button at this width. */
  private endLinksFit(): boolean {
    const w = this.game.viewWidth;
    return w - 24 - 270 > w / 2 + 170 + 140 + 24;
  }

  private openHangar(from: "title" | "over"): void {
    this.hangarFrom = from;
    this.overlay.visible = false;
    this.setMode("hangar");
    this.hangar.show();
  }

  private closeHangar(): void {
    this.hangar.hide();
    if (this.hangarFrom === "over") this.renderOver();
    else this.toTitle();
  }

  private async retry(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    const adShown = await this.breaks.beforeNextRun();
    this.toReady();
    // One tap: with no ad, the Retry tap also starts the run (as Play does).
    if (afterBreak(adShown) === "playing") {
      this.startRun();
      this.tapHold.cancel(); // the Retry press must not count as a hop or hold
    }
  }

  /** Menu is a navigation button: no ad here. */
  private menu(): void {
    this.overlay.visible = false;
    this.toTitle();
  }

  private pause(): void {
    this.setMode("paused");
    this.portal.gameplayStop();
    this.overlay.visible = false;
    this.pauseMenu.show();
  }

  private resumeFromPause(): void {
    this.pauseMenu.hide();
    this.overlay.visible = false;
    this.tapHold.cancel();
    this.toPlaying();
  }

  /** Pause menu, Home: abandon this run and go to the title screen (no ad: pausing is not a natural break). */
  private goHome(): void {
    this.pauseMenu.hide();
    this.tapHold.cancel();
    this.toTitle();
  }

  private nextSeed(): number {
    return hashSeed(`run-${this.progress.runs}-${this.runCount}-${Date.now()}`);
  }

  // --- HUD --------------------------------------------------------------

  private buildHud(): void {
    this.scoreText.position.set(28, 16);
    this.bestText.position.set(28, 76);
    this.dustText.position.set(28, 122);
    this.hint.anchor.set(0.5);
    this.subHint.anchor.set(0.5);
    this.goalHint.addChild(this.goalIcons, this.goalDust, this.goalDebris);
    this.goalDust.anchor.set(0, 0.5);
    this.goalDebris.anchor.set(0, 0.5);
    this.hud.addChild(this.scoreText, this.bestText, this.dustText, this.pauseButton, this.goalHint, this.hint, this.subHint, this.teach.root);

    this.overlayTitle.anchor.set(0.5);
    this.overlayBody.anchor.set(0.5);
    this.missionPanel.addChild(this.missionBars, this.missionHead, ...this.missionRows, ...this.missionLabels);
    this.missionPanel.visible = false;
    // The missions sit above the dimmer so their text stays readable.
    this.overlay.addChild(this.overlayDim, this.missionPanel, this.overlayTitle, this.overlayBody, this.end.root);
    for (const b of [this.playButton, this.retryButton, this.menuButton, this.continueButton, this.skipButton, this.hangarButton]) this.overlay.addChild(b.root);
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.view.setViewWidth(w);
    // 88 design px buttons with a 12 px gap and margin: no overlap, ~44 px on a phone.
    const b = (this.pauseRect = { x: w - BTN - 12, y: 12, w: BTN, h: BTN });
    this.pauseButton
      .clear()
      .roundRect(b.x, b.y, b.w, b.h, theme.shape.radius)
      .fill({ color: "#000000", alpha: 0.35 })
      .rect(b.x + 28, b.y + 24, 12, 40)
      .rect(b.x + 48, b.y + 24, 12, 40)
      .fill(colors.text);
    this.muteButton.place(w - 2 * BTN - 24, 12);
    // Goal hint, icon first, bottom left (clear of the rings).
    const gy = h - 150;
    this.goalIcons
      .clear()
      .poly([42, gy - 14, 56, gy, 42, gy + 14, 28, gy])
      .fill(colors.primary)
      .poly([28, gy + 62, 35, gy + 49, 49, gy + 49, 56, gy + 62, 49, gy + 75, 35, gy + 75])
      .fill(colors.danger);
    this.goalDust.position.set(72, gy);
    this.goalDebris.position.set(72, gy + 62);
    this.hint.position.set(w / 2, h - 76);
    this.subHint.position.set(w / 2, h - 34);
    this.teach.place(w, h);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: colors.overlay, alpha: 0.75 });
    this.overlayTitle.position.set(w / 2, h * 0.24);
    this.overlayBody.position.set(w / 2, h * 0.43);
    this.playButton.place(w / 2, h * 0.6);
    this.retryButton.place(w / 2 - 170, h * 0.6);
    this.menuButton.place(w / 2 + 170, h * 0.6);
    this.continueButton.place(w / 2, h * 0.62);
    this.skipButton.place(w / 2, h * 0.8);
    // Below Play / Retry.
    this.hangarButton.place(w / 2, h * 0.6 + 104);
    // Missions: a column at the left, clear of the rings (the widest ring reaches w / 2 - 275 - 12).
    this.missionPanel.position.set(Math.max(32, Math.min(44, w / 2 - 330 - 300)), 124);
    this.missionHead.position.set(0, 0);
    this.missionRows.forEach((t, i) => t.position.set(0, ROW0 + i * ROW_PITCH));
    this.hangar.layout(w, h);
    this.layoutEnd();
    const wasOpen = this.pauseMenu.visible;
    this.root.removeChild(this.pauseMenu.root);
    this.pauseMenu.root.destroy({ children: true });
    this.pauseMenu = new PauseMenu(theme, { w, h });
    this.root.addChildAt(this.pauseMenu.root, this.root.children.indexOf(this.muteButton.root));
    if (wasOpen) this.pauseMenu.show();
    this.continueButton.setVideoIcon(this.portal.hasAds);
  }

  private showOverlay(title: string, body: string): void {
    this.missionPanel.visible = false;
    this.end.hide();
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    this.overlay.visible = true;
  }

  /** Draws today's three missions with progress bars; the header says what the last run earned. */
  private showMissions(): void {
    const today = dayKey(new Date());
    const missions = missionsForDay(today);
    const day = missionDay(this.progress, today);
    const streak = liveStreak(this.progress, today);
    const res = this.missionRes;
    this.missionHead.text = res && res.reward > 0 ? `Mission done!  +◆ ${res.reward}` : streak > 0 ? `Missions  ·  ${streak} day streak` : "Today's missions";
    this.missionHead.style.fill = res && res.reward > 0 ? colors.positive : colors.primary;
    const g = this.missionBars.clear();
    drawPanel(g, theme, -16, -14, 328, ROW0 + 3 * ROW_PITCH + 6);
    missions.forEach((m, i) => {
      const done = day.done[i] === true;
      const got = Math.min(day.progress[i] ?? 0, m.target);
      const row = this.missionRows[i]!;
      row.text = `${done ? "✓ " : ""}${m.text}`;
      row.style.fill = done ? colors.positive : colors.text;
      row.alpha = done ? 0.8 : 1;
      const y = ROW0 + i * ROW_PITCH;
      // The count line sits right under however many lines the mission text wrapped to, then the bar.
      const ly = y + row.height + 2;
      this.missionLabels[i]!.position.set(0, ly);
      g.roundRect(0, ly + 36, 296, 10, 5).fill(colors.secondary);
      if (got > 0) g.roundRect(0, ly + 36, Math.max(10, (296 * got) / m.target), 10, 5).fill(done ? colors.positive : colors.primary);
      // Reward on the right of the bar's row.
      const label = `${Math.floor(got)} / ${m.target}   ◆ ${m.reward}`;
      const lab = this.missionLabels[i]!;
      lab.text = label;
      lab.style.fill = done ? colors.positive : colors.textMuted;
    });
    this.missionPanel.visible = true;
  }

  private showButtons(...visible: Button[]): void {
    for (const b of [this.playButton, this.retryButton, this.menuButton, this.continueButton, this.skipButton, this.hangarButton]) b.root.visible = visible.includes(b);
    // A badge when something new can be bought.
    this.hangarButton.setText(hasAffordableUnlock(this.progress) ? "Hangar  NEW" : "Hangar");
  }

  private pauseVisible(): boolean {
    return this.mode === "playing";
  }

  /** Mute works on every screen except while an ad has the game. */
  private muteVisible(): boolean {
    return this.mode !== "busy";
  }

  private onPause(p: { x: number; y: number }): boolean {
    const b = this.pauseRect;
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }

  /**
   * The first-run demo: a ghost hand taps (hop out), then holds (drop in), following the same two lessons as the
   * text hints under it. It sits on the free right side of the screen; the controls work anywhere.
   */
  private updateTeach(dt: number): void {
    if (this.mode !== "playing" || this.progress.tipsDone || this.teach.progress.taught) {
      this.teach.root.visible = false;
      return;
    }
    const kind = !this.learnedHop ? "tap" : !this.learnedDrop ? "hold" : null;
    if (!kind) {
      this.teach.markTaught();
      return;
    }
    const cur = this.teach.progress.step;
    if (!this.teach.active || !cur || cur.kind !== kind) this.teach.start([{ kind, at: { x: 1010, y: 470 } }]);
    this.teach.root.visible = true;
    this.teach.update(dt);
  }

  private updateHud(): void {
    const inRun = this.mode !== "title" && this.mode !== "busy";
    this.hud.visible = this.mode !== "title" && this.mode !== "hangar";
    setText(this.scoreText, `${score(this.state)}`);
    setText(this.bestText, `Best ${this.progress.best}`);
    setText(this.dustText, `◆ ${this.state.dustCollected}`);
    this.scoreText.visible = this.bestText.visible = this.dustText.visible = inRun;
    this.pauseButton.visible = this.pauseVisible();
    this.muteButton.root.visible = this.muteVisible();
    this.dustText.scale.set(1 + 0.35 * this.dustPulse);
    this.goalHint.visible = !this.progress.tipsDone && (this.mode === "ready" || this.mode === "playing");

    let hint = "";
    let sub = "";
    if (this.mode === "playing" && !this.progress.tipsDone) {
      // Controls stay up until the player has hopped out and dropped in once.
      hint = !this.learnedHop ? "Tap to hop out" : !this.learnedDrop ? "Hold to drop in" : "";
      sub = "Tap: out  ·  Hold: in";
    } else if (this.mode === "ready") {
      hint = "Tap to hop out";
      sub = "Hold to drop in  ·  ↑ / ↓ or Space on a keyboard";
    } else if (this.mode === "resuming") {
      hint = "Tap to continue";
    }
    setText(this.hint, hint);
    setText(this.subHint, sub);
    this.hint.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);

    // Arrow from the ship outwards on the ready screen.
    this.hopArrow.clear();
    if (this.mode === "ready") {
      const a = this.state.angle;
      const from = this.view.ringPoint(this.state.ring, a);
      const to = this.view.ringPoint(1, a);
      const bob = 6 * Math.sin(this.time * 6);
      const dx = Math.cos(a);
      const dy = -Math.sin(a);
      const tipX = to.x + dx * bob;
      const tipY = to.y + dy * bob;
      this.hopArrow
        .moveTo(from.x + dx * 22, from.y + dy * 22)
        .lineTo(tipX, tipY)
        .stroke({ color: colors.primary, width: 5 })
        .poly([tipX + dx * 14, tipY + dy * 14, tipX - dy * 10, tipY + dx * 10, tipX + dy * 10, tipY - dx * 10])
        .fill(colors.primary);
    }
  }
}

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
