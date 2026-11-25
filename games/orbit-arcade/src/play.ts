import { CommandBuffer } from "./cmd-buffer";
import { FixedStep, MuteButton, Scene, hashSeed, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { loadProgress, recordRun, saveProgress, type Progress } from "./progress";
import { WorldView } from "./render";
import { TapHold, initialState, revive, score, stepOrbit, type Command, type OrbitState } from "./sim/orbit";
import { Button, style } from "./ui";

/**
 * title     title screen with a Play button
 * ready     ship orbits, waiting for the first tap (which also hops out)
 * playing   simulation running
 * crashed   short pause showing the crash
 * offer     "Continue?" (rewarded, at most once per run, only after a decent run)
 * over      score screen with Retry and Menu (ad break on both)
 * paused    paused overlay, tap to resume
 * resuming  after an ad: frozen until the player taps
 * busy      waiting on an ad; ignores input
 */
type Mode = "title" | "ready" | "playing" | "crashed" | "offer" | "over" | "paused" | "resuming" | "busy";

const CRASH_PAUSE_S = 0.7;
/** playBreak() taking longer than this means an ad played, so the next tap must be a fresh one. */
const AD_GATE_MS = 250;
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
  private continued = false;
  private newBest = false;
  private pressOnButton = false;
  private sdkReady = false;

  private readonly hud = new Container();
  private readonly scoreText = new Text({ text: "", style: style(44) });
  private readonly bestText = new Text({ text: "", style: style(26, { fill: "#b9c3ff", fontWeight: "500" }) });
  private readonly dustText = new Text({ text: "", style: style(28, { fill: "#ffd166" }) });
  private readonly pauseButton = new Graphics();
  private pauseRect = { x: 0, y: 18, w: 60, h: 60 };
  private readonly hint = new Text({ text: "", style: style(36, { align: "center", stroke: { color: "#0b0f24", width: 6 } }) });
  private readonly subHint = new Text({ text: "", style: style(26, { fill: "#b9c3ff", fontWeight: "500", align: "center", stroke: { color: "#0b0f24", width: 5 } }) });
  private readonly hopArrow = new Graphics();

  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: style(72) });
  private readonly overlayBody = new Text({ text: "", style: style(32, { fontWeight: "500", align: "center" }) });
  /** Terms and privacy line, always on the overlay. No external link: nothing is collected or shared. */
  private readonly legal = new Text({ text: import.meta.env.VITE_PORTAL === "gamepix" ? "Terms & Privacy: Ringhop saves your best score, stats and recent runs in this browser through GamePix. No personal information is collected." : "Terms & Privacy: Ringhop saves your best score, stats and recent runs. On CrazyGames these save to your account; elsewhere they stay in your browser. No personal information is collected.",style: style(20, { fill: "#9aa6d6", fontWeight: "500", align: "center", wordWrap: true, wordWrapWidth: 1100 }) });
  private readonly playButton = new Button("Play", "#ffd166");
  private readonly retryButton = new Button("Retry", "#ffd166");
  private readonly menuButton = new Button("Menu", "#b9c3ff");
  private readonly continueButton = new Button("Continue", "#7cf3ff", 320);
  private readonly skipButton = new Button("No thanks", "#b9c3ff", 320);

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
    this.progress = loadProgress(game.storage);
    this.state = initialState(this.nextSeed());
    this.view = new WorldView(game.viewWidth, game.designHeight);
    this.muteButton = new MuteButton(audio);
    this.buildHud();
    this.root.addChild(this.view.root, this.hopArrow, this.hud, this.overlay);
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
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    let pauseTapped = false;
    // A new press (pointer or key) starts clean; only a pointer press can land on a button.
    if (input.pressed) this.pressOnButton = false;
    if (input.pointerPressed) {
      const onMute = this.pauseVisible() && this.muteButton.contains(p);
      if (onMute) this.muteButton.toggle();
      pauseTapped = this.pauseVisible() && this.onPause(p);
      this.pressOnButton = onMute || pauseTapped;
    }
    if (input.wasPressed("KeyM")) this.muteButton.toggle();
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && pauseTapped);
    const tap = input.pressed && !this.pressOnButton;
    const confirm = input.wasPressed("Enter") || input.wasPressed("Space");
    const auto = this.autopilot && this.modeTime > 1;

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((tap && this.playButton.contains(p)) || confirm || auto)) void this.play();
        break;

      case "ready": {
        const key = input.wasPressed("ArrowUp") || input.wasPressed("ArrowDown");
        if (tap || key || auto) {
          this.startRun();
          // The first tap is also the first hop: let TapHold see this press.
          this.tapHold.update(input.pressed, input.held, input.released, input.holdTime);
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
        let cmd: Command = this.pressOnButton ? 0 : this.tapHold.update(input.pressed, input.held, input.released, input.holdTime);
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

      case "over":
        if ((tap && this.retryButton.contains(p)) || confirm || (auto && this.modeTime > 1.5)) void this.retry();
        else if ((tap && this.menuButton.contains(p)) || input.wasPressed("Escape")) void this.menu();
        break;

      case "paused":
        if (tap || pausePressed || confirm) {
          this.overlay.visible = false;
          this.tapHold.cancel();
          this.toPlaying();
        }
        break;

      case "resuming":
        if (tap || confirm || auto) {
          this.tapHold.cancel();
          this.toPlaying();
        }
        break;

      case "busy":
        break;
    }

    const spin = this.mode === "title" || this.mode === "ready" ? Math.PI / 2 + this.time * 1.2 : undefined;
    if (spin !== undefined) this.state.angle = spin;
    this.view.draw(this.state, this.time, this.mode === "crashed" || this.mode === "offer" || this.mode === "over");
    this.updateHud();
  }

  // --- flow -------------------------------------------------------------

  private stepWith(first: Command, dt: number): void {
    const hopsBefore = this.state.hops;
    const dustBefore = this.state.dustCollected;
    // The buffer holds a command until a step consumes it (a frame can run zero steps).
    // Render interpolation (the returned alpha) is not used: render.ts draws the raw state.
    this.cmdBuffer.advance(this.fixed, first, dt, (cmd, step) => {
      const c = this.autopilot ? this.autopilot(this.state) : cmd;
      stepOrbit(this.state, c, step);
    });
    if (this.state.hops > hopsBefore) this.sfx("hop", "click", 0.4);
    if (this.state.dustCollected > dustBefore) this.sfx("stardust", "coin", 0.5);
    if (this.state.status === "crashed") {
      this.sfx("crash", "lose", 0.6);
      this.onCrash();
    }
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.modeTime = 0;
  }

  private toTitle(): void {
    this.setMode("title");
    this.state = initialState(this.nextSeed());
    this.showOverlay("Ringhop", "Hop between orbits. Dodge the debris.\nGrab stardust. Chase your best score.");
    this.overlayTitle.style.fill = "#ffd166";
    this.showButtons(this.playButton);
    if (!this.sdkReady) this.playButton.setText("Loading…");
  }

  private async play(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    // GameDistribution's mandatory pre-roll; nothing elsewhere. Then wait for a tap.
    const t0 = performance.now();
    await this.portal.playBreak();
    const adShown = performance.now() - t0 > AD_GATE_MS;
    this.toReady();
    if (!adShown) {
      // No pre-roll: the Play tap starts the run directly (ship orbiting, "Tap to hop out").
      this.startRun();
      this.tapHold.cancel(); // the Play press must not count as a hop or hold
    }
    // After an ad the next tap is required (fresh gesture), so stay in "ready".
  }

  private toReady(): void {
    this.state = initialState(this.nextSeed());
    this.continued = false;
    this.newBest = false;
    this.fixed.reset();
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
    this.showOverlay("Crashed!", `Score ${score(this.state)}`);
    this.overlayTitle.style.fill = "#ff8a5b";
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
    this.setMode("over");
    const head = this.newBest ? "New best!" : "Game over";
    this.showOverlay(head, `Score ${final}   ·   Best ${this.progress.best}\n${s.time.toFixed(1)} s   ·   ${s.dustCollected} stardust`);
    this.overlayTitle.style.fill = this.newBest ? "#ffd166" : "#ffffff";
    this.showButtons(this.retryButton, this.menuButton);
  }

  private async retry(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    await this.portal.commercialBreak();
    this.toReady();
  }

  private async menu(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    await this.portal.commercialBreak();
    this.toTitle();
  }

  private pause(): void {
    this.setMode("paused");
    this.portal.gameplayStop();
    this.showOverlay("Paused", "Tap to resume");
    this.overlayTitle.style.fill = "#ffffff";
    this.showButtons();
  }

  private nextSeed(): number {
    return hashSeed(`run-${this.progress.runs}-${this.runCount}-${Date.now()}`);
  }

  // --- HUD --------------------------------------------------------------

  private buildHud(): void {
    this.scoreText.position.set(28, 16);
    this.bestText.position.set(28, 70);
    this.dustText.position.set(28, 104);
    this.hint.anchor.set(0.5);
    this.subHint.anchor.set(0.5);
    this.hud.addChild(this.scoreText, this.bestText, this.dustText, this.pauseButton, this.muteButton.root, this.hint, this.subHint);

    this.overlayTitle.anchor.set(0.5);
    this.overlayBody.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayTitle, this.overlayBody, this.legal);
    this.legal.anchor.set(0.5);
    for (const b of [this.playButton, this.retryButton, this.menuButton, this.continueButton, this.skipButton]) this.overlay.addChild(b.root);
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.view.setViewWidth(w);
    const b = (this.pauseRect = { x: w - 84, y: 20, w: 60, h: 60 });
    this.pauseButton
      .clear()
      .roundRect(b.x, b.y, b.w, b.h, 14)
      .fill({ color: "#000000", alpha: 0.35 })
      .rect(b.x + 19, b.y + 16, 8, 28)
      .rect(b.x + 33, b.y + 16, 8, 28)
      .fill("#ffffff");
    this.muteButton.place(w - 156, 20);
    this.hint.position.set(w / 2, h - 76);
    this.subHint.position.set(w / 2, h - 34);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: "#05081a", alpha: 0.72 });
    this.overlayTitle.position.set(w / 2, h * 0.24);
    this.overlayBody.position.set(w / 2, h * 0.43);
    this.legal.position.set(w / 2, h - 48);
    this.playButton.place(w / 2, h * 0.68);
    this.retryButton.place(w / 2 - 170, h * 0.68);
    this.menuButton.place(w / 2 + 170, h * 0.68);
    this.continueButton.place(w / 2, h * 0.62);
    this.skipButton.place(w / 2, h * 0.8);
    this.continueButton.setVideoIcon(this.portal.hasAds);
  }

  private showOverlay(title: string, body: string): void {
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    this.overlay.visible = true;
  }

  private showButtons(...visible: Button[]): void {
    for (const b of [this.playButton, this.retryButton, this.menuButton, this.continueButton, this.skipButton]) b.root.visible = visible.includes(b);
  }

  private pauseVisible(): boolean {
    return this.mode === "playing";
  }

  private onPause(p: { x: number; y: number }): boolean {
    const b = this.pauseRect;
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }

  private updateHud(): void {
    const inRun = this.mode !== "title" && this.mode !== "busy";
    this.hud.visible = this.mode !== "title";
    setText(this.scoreText, `${score(this.state)}`);
    setText(this.bestText, `Best ${this.progress.best}`);
    setText(this.dustText, `◆ ${this.state.dustCollected}`);
    this.scoreText.visible = this.bestText.visible = this.dustText.visible = inRun;
    this.pauseButton.visible = this.pauseVisible();
    this.muteButton.root.visible = this.pauseVisible();

    let hint = "";
    let sub = "";
    if (this.mode === "playing" && this.state.hops === 0 && this.state.time < 6) {
      hint = "Tap to hop out";
      sub = "Tap: out  ·  Hold: in";
    } else if (this.mode === "ready") {
      hint = "Tap to hop out";
      sub = "Hold to drop in  ·  ↑ / ↓ or Space on a keyboard";
    } else if (this.mode === "resuming") {
      hint = "Tap to continue";
    } else if (this.mode === "playing" && this.state.time < 6 && this.state.hops < 3) {
      sub = "Tap: out  ·  Hold: in";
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
        .stroke({ color: "#ffd166", width: 5 })
        .poly([tipX + dx * 14, tipY + dy * 14, tipX - dy * 10, tipY + dx * 10, tipX + dy * 10, tipY - dx * 10])
        .fill("#ffd166");
    }
  }
}

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
