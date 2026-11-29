import { Button, FixedStep, MusicBed, MuteButton, PauseMenu, Rng, Scene, TeachOverlay, bodyStyle, displayFamily, displayStyle, drawPanel, drawPixelDiamond, drawPixelDisc, fitFontSize, snapTo, themeCase, type Game, type GameAudio, type Meta, type TapTarget } from "@bg/core";
import type { Opponent } from "@bg/ai";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { createMeta, dailyRivalIndex, isReturning, nextTabard, recordMatch, saveTabard, savedTabard, streakLine, tabardName } from "./meta";
import { ArenaView, playerLook, rivalLook, type KnightLook } from "./render";
import { ACTIONS, RIVALS, createRivalAI, observe } from "./sim/ai";
import { Match, type Action } from "./sim/match";
import { playCue } from "./sfx";
import { teachShowing, teachSteps } from "./teach-steps";
import { theme } from "./theme";

/**
 * intro      rival card, tap to fight (first input → gameplayStart)
 * banner     "Round N" / "Fight!" for a moment, physics frozen
 * fighting   round in progress
 * decided    round won; physics plays the fall out, banner shows how
 * matchOver  victory/defeat overlay; tap continues (ad break here)
 * paused     shared pause menu: Resume / Home (Home abandons the match and shows the rival card again)
 * busy       waiting on an ad
 */
type Mode = "intro" | "banner" | "fighting" | "decided" | "matchOver" | "paused" | "busy";

/** Hold longer than this (without a swing in progress) to brace. */
const BRACE_HOLD_S = 0.2;
const BANNER_S = 1.1;

const C = theme.colors;
const OUT = theme.shape.outline;
/** Gap from a bar end to its name (the emblem sits in between). */
const NAME_INSET = 24 + 34;
/** Text drawn straight over the arena gets an ink outline so it stays readable on any backdrop. */
const outlined = (width: number) => ({ stroke: { color: C.ink, width } });

interface Progress {
  rival: number;
  wins: number;
}

export interface PlayOptions {
  /** Dev: start at this rival (0-based). */
  startRival?: number;
  /** Dev: the player's knight is driven by the hardest AI. */
  autoplay?: boolean;
}

export class PlayScene extends Scene {
  private readonly fixed = new FixedStep();
  private readonly view: ArenaView;
  private readonly rng = new Rng(Date.now() >>> 0);
  private match = new Match();
  private rivalIndex: number;
  private rival!: Opponent;
  private autopilot: Opponent | null = null;
  private progress: Progress;
  private mode: Mode = "intro";
  private modeTime = 0;
  private time = 0;
  private sdkReady = false;
  /** The press began on the pause or mute button, so it must not swing or resume. */
  private pressOnButton = false;
  private pressOnPause = false;
  private muteX = 0;
  private queuedSwing = false;
  private pauseRect = { x: 0, y: 8, w: 88, h: 88 };
  private resumeTo: Mode = "fighting";
  /** Built on each pause (the view width changes on resize); null when not paused. */
  private pauseMenu: PauseMenu | null = null;
  private readonly mute: MuteButton;
  /** Ad breaks: before every second match, never before the first, never on pause or resume. */
  private readonly breaks: RunBreaks;
  /** Background music: the shared floppyKnights preset, only while a round is being fought. */
  private readonly music: MusicBed;
  /** First-minute ghost-hand demo of the swing. */
  private readonly teach: TeachOverlay;
  private teachStarted = false;
  /** Return loop (#250): daily bout, streak, achievements and tabard colours. Shown only once the player has won a match. */
  private readonly meta: Meta;
  private daily = false;
  /** The rival the ladder is on, kept while a daily bout borrows `rivalIndex`. */
  private ladderIndex: number;
  private tabard: string;
  private readonly dailyButton = new Button(theme, "Daily bout", "secondary", 340);
  private readonly tabardButton = new Button(theme, "Colour: Teal", "secondary", 340);
  private readonly metaText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: C.textMuted, align: "center" }) });
  private tappedDaily = false;
  private tappedTabard = false;
  /** The streak and second result line sit under the overlay button. */
  private metaLine = "";

  private readonly hud = new Container();
  private readonly nameLeft = new Text({ text: themeCase(theme, "You"), style: displayStyle(theme, theme.scale.caption, { fill: C.text }) });
  private readonly nameRight = new Text({ text: "", style: displayStyle(theme, theme.scale.caption, { fill: C.text }) });
  private readonly bars = new Graphics();
  private readonly pauseButton = new Graphics();
  private readonly banner = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: C.text, ...outlined(10) }) });
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: C.text, ...outlined(OUT) }) });
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: C.accent }) });
  private readonly overlayBody = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: C.text, align: "center", wordWrap: true, wordWrapWidth: 700 }) });
  /** Call to action. The whole screen is still the tap target (unchanged); the button shows what a tap does. */
  private readonly overlayButton = new Button(theme, "Tap to fight", "primary", 440);

  private readonly onVisibility = () => {
    if (document.hidden && (this.mode === "fighting" || this.mode === "banner")) this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    private readonly options: PlayOptions = {},
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.breaks = new RunBreaks(portal);
    this.music = MusicBed.forAudio(audio, "floppyKnights");
    this.teach = new TeachOverlay(game.storage, "first-swing", { color: C.text, textColor: C.text, panelColor: C.surface, fontFamily: displayFamily(theme) });
    this.progress = game.storage.get<Progress>("progress-v1", { rival: 0, wins: 0 });
    // A save that already has a win has swung before: never demo it.
    if (this.progress.wins > 0) this.teach.markTaught();
    this.rivalIndex = clampRival(options.startRival ?? this.progress.rival);
    this.ladderIndex = this.rivalIndex;
    this.meta = createMeta(game.storage);
    this.tabard = savedTabard(this.meta, game.storage);
    this.view = new ArenaView(game.designHeight);
    this.buildHud();
    // Mute is the last child, so it is visible and tappable on every screen.
    this.root.addChild(this.view.root, this.hud, this.overlay, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.startMatch();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.sdkReady = true;
    if (this.mode === "intro") this.overlayButton.setText("Tap to fight");
  }

  update(dt: number): void {
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    this.tappedDaily = false;
    this.tappedTabard = false;
    if (this.game.blocked && (this.mode === "fighting" || this.mode === "banner")) this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    // Skip is a button press: it must never also swing. Mute and pause presses never complete the demo.
    const onSkip = input.pointerPressed && this.teach.skipContains(p);
    if (onSkip) this.teach.skip();
    if (input.pointerPressed && this.mute.contains(p)) this.mute.toggle();
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    if (input.pressed) {
      this.pressOnPause = this.pointerOnPauseButton();
      const onMute = this.mute.contains(p);
      const buttons = input.pointerPressed && !onSkip && !onMute && !this.pressOnPause && this.mode === "intro" && this.sdkReady;
      this.tappedDaily = buttons && this.dailyButton.root.visible && this.dailyButton.contains(p);
      this.tappedTabard = buttons && !this.tappedDaily && this.tabardButton.root.visible && this.tabardButton.contains(p);
      this.pressOnButton = this.pressOnPause || onMute || onSkip || this.tappedDaily || this.tappedTabard;
    }
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && this.pressOnPause);
    const tap = input.pressed && !this.pressOnButton;

    switch (this.mode) {
      case "intro":
        if (this.sdkReady && this.tappedDaily) this.onDailyButton();
        else if (this.sdkReady && this.tappedTabard) this.cycleTabard();
        else if (this.sdkReady && (tap || this.options.autoplay)) {
          this.overlay.visible = false;
          this.portal.gameplayStart();
          this.showBanner(`Round ${this.match.round}`);
          // Start of the first run only; a taught save makes start() a no-op.
          if (!this.teachStarted) {
            this.teachStarted = true;
            this.teach.start(teachSteps(this.game.viewWidth, this.game.designHeight));
          }
        }
        break;

      case "banner":
        if (pausePressed) return this.pause();
        if (this.modeTime > BANNER_S) {
          this.setMode("fighting");
          this.banner.visible = false;
        } else if (this.modeTime > BANNER_S * 0.55) {
          this.banner.text = themeCase(theme, "Fight!");
        }
        break;

      case "fighting":
      case "decided":
        if (pausePressed && this.mode === "fighting") return this.pause();
        if (tap && this.mode === "fighting") {
          this.queuedSwing = true;
          this.teach.complete();
        }
        this.fixed.advance(dt, (step) => this.stepMatch(step));
        if (this.mode === "fighting" && this.match.result) this.onRoundDecided();
        if (this.mode === "decided" && this.match.roundFinished) this.afterRound();
        break;

      case "matchOver":
        if (tap || (this.options.autoplay && this.modeTime > 2)) void this.continueAfterMatch();
        break;

      case "paused": {
        // Only the two buttons act; a stray tap does nothing. P, Esc and the pause button still resume.
        const choice = tap ? this.pauseMenu?.tapAt(p) : null;
        if (pausePressed || choice === "resume") void this.resume();
        else if (choice === "home") this.goHome();
        break;
      }

      case "busy":
        break;
    }

    // Real dt, and only while the demo can be seen (not paused, over an ad, or on a result screen).
    const showTeach = this.teach.active && teachShowing(this.mode);
    this.teach.root.visible = showTeach;
    if (showTeach) this.teach.update(dt);
    this.music.update(this.mode === "fighting");
    this.view.draw(this.match, [playerLook(this.tabard), this.rivalLook()], dt);
    this.updateHud();
    this.updateMetaUi();
  }

  /**
   * Rival card of a returning player: streak line, "Daily bout" (or "Back to ladder" while in it) and the colour button.
   * On the result screen the second result line sits here. A new save shows none of it.
   */
  private updateMetaUi(): void {
    const intro = this.mode === "intro" && this.sdkReady && isReturning(this.progress);
    const dailyShown = intro && (this.daily || !this.meta.daily().done);
    const tabardShown = intro && !this.daily && this.meta.collectionProgress().have > 1;
    const text = intro ? streakLine(this.meta) : this.mode === "matchOver" ? this.metaLine : "";
    if (this.metaText.text !== text) this.metaText.text = text;
    this.dailyButton.root.visible = dailyShown;
    this.tabardButton.root.visible = tabardShown;
    if (!intro) return;
    this.dailyButton.setText(this.daily ? "Back to ladder" : "Daily bout");
    this.tabardButton.setText(`Colour: ${tabardName(this.tabard)}`);
    const w = this.game.viewWidth;
    const y = this.game.designHeight - 62;
    const both = dailyShown && tabardShown;
    this.dailyButton.place(both ? w / 2 - 190 : w / 2, y);
    this.tabardButton.place(both ? w / 2 + 190 : w / 2, y);
  }

  // --- flow ------------------------------------------------------------------

  private startMatch(): void {
    const rival = RIVALS[this.rivalIndex]!;
    this.match = new Match();
    this.rival = createRivalAI(rival, this.rng.fork());
    this.autopilot = this.options.autoplay ? createRivalAI(RIVALS[RIVALS.length - 1]!, this.rng.fork()) : null;
    this.nameRight.text = rival.name;
    this.metaLine = "";
    this.showOverlay(
      `${rival.name}`,
      `${this.daily ? "Daily bout" : `Rival ${this.rivalIndex + 1} of ${RIVALS.length}`}\n“${rival.motto}”`,
      this.sdkReady ? "Tap to fight" : "Loading…",
    );
    this.hint.text = "Tap to swing · hold to brace";
    // A player who has won knows the controls, and the bottom row is for the daily and colour buttons.
    this.hint.visible = !isReturning(this.progress);
    this.setMode("intro");
  }

  private stepMatch(dt: number): void {
    const input = this.game.input;
    let player: Action = "idle";
    if (this.autopilot) {
      player = ACTIONS[this.autopilot.act(observe(this.match, 0))]!;
    } else if (this.mode === "fighting" && !this.pressOnButton) {
      // A tap is a one-frame flag but steps run at a fixed 60 Hz, so taps are
      // queued per frame and consumed by exactly one step (none lost on 144 Hz
      // screens, none doubled on slow ones).
      if (this.queuedSwing) player = "swing";
      else if (input.held && input.holdTime > BRACE_HOLD_S) player = "brace";
    }
    this.queuedSwing = false;
    const rival = ACTIONS[this.rival.act(observe(this.match, 1))]!;
    const [a, b] = this.match.fighters;
    const wasBracing: [boolean, boolean] = [a.bracing, b.bracing];
    const wasSwinging: [boolean, boolean] = [a.phase !== "none", b.phase !== "none"];
    this.match.step(dt, [player, rival]);
    this.playStepSounds(wasSwinging, wasBracing);
  }

  /** Sounds for what changed in the step that just ran: swings starting, your brace going up, hits landing. */
  private playStepSounds(wasSwinging: [boolean, boolean], wasBracing: [boolean, boolean]): void {
    this.match.fighters.forEach((f, i) => {
      if (!wasSwinging[i] && f.phase !== "none") playCue(this.audio, { kind: "swing", own: i === 0 });
      if (i === 0 && !wasBracing[i] && f.bracing) playCue(this.audio, { kind: "brace" });
    });
    for (const e of this.match.events) playCue(this.audio, { kind: "hit", head: e.head, blocked: e.blocked });
  }

  private onRoundDecided(): void {
    const r = this.match.result!;
    const youWon = r.winner === 0;
    playCue(this.audio, { kind: "round", won: youWon });
    const how = r.how === "ringout" ? "Ring out!" : r.how === "knockdown" ? "Knockout!" : "Time!";
    this.banner.text = themeCase(theme, how);
    this.banner.style.fill = youWon ? C.accent : C.danger;
    this.banner.visible = true;
    this.hint.visible = false;
    this.setMode("decided");
  }

  private afterRound(): void {
    this.banner.visible = false;
    this.banner.style.fill = C.text;
    const winner = this.match.winner;
    if (winner === null) {
      this.match.nextRound();
      this.showBanner(`Round ${this.match.round}`);
      return;
    }
    this.portal.gameplayStop();
    this.breaks.runEnded();
    const rival = RIVALS[this.rivalIndex]!;
    const [you, them] = this.match.score;
    const last = this.rivalIndex === RIVALS.length - 1;
    const rec = recordMatch(this.meta, { won: winner === 0, rounds: [you, them], daily: this.daily, lastRival: last });
    // First line goes under the result, the second (if any) under the button.
    const extra = rec.lines[0] ? `\n${rec.lines[0]}` : "";
    this.metaLine = rec.lines[1] ?? "";
    if (winner === 0 && this.daily) {
      this.progress.wins++;
      this.game.storage.set("progress-v1", this.progress);
      this.showOverlay("Victory!", `You beat ${rival.name} ${you}–${them}${extra}`, "Tap to go back to the ladder");
    } else if (winner === 0) {
      this.progress.wins++;
      this.progress.rival = last ? this.rivalIndex : this.rivalIndex + 1;
      this.game.storage.set("progress-v1", this.progress);
      this.showOverlay(
        last ? "Champion!" : "Victory!",
        `You beat ${rival.name} ${you}–${them}${extra}`,
        last ? "Tap to defend your title" : `Tap to face ${RIVALS[this.rivalIndex + 1]!.name}`,
      );
    } else {
      this.showOverlay("Flattened!", `${rival.name} wins ${them}–${you}${extra}`, this.daily ? "Tap to try again" : "Tap for a rematch");
    }
    this.setMode("matchOver");
  }

  private async continueAfterMatch(): Promise<void> {
    const won = this.match.winner === 0;
    this.setMode("busy");
    playCue(this.audio, { kind: "advance" });
    await this.breaks.beforeNextRun();
    if (this.daily) {
      // A won daily goes back to the ladder; a lost one is tried again (it did not use up the day).
      if (won) this.leaveDaily();
    } else if (won && this.rivalIndex < RIVALS.length - 1) {
      this.rivalIndex++;
      this.ladderIndex = this.rivalIndex;
    }
    this.startMatch();
  }

  /** Intro-card button: fight today's rival, or leave the daily for the ladder. */
  private onDailyButton(): void {
    if (this.daily) {
      this.leaveDaily();
    } else {
      this.daily = true;
      this.ladderIndex = this.rivalIndex;
      this.rivalIndex = dailyRivalIndex(this.meta, this.progress.rival, RIVALS.length);
    }
    this.startMatch();
  }

  private leaveDaily(): void {
    this.daily = false;
    this.rivalIndex = this.ladderIndex;
  }

  private cycleTabard(): void {
    this.tabard = nextTabard(this.meta, this.tabard).id;
    saveTabard(this.game.storage, this.tabard);
  }

  private showBanner(text: string): void {
    this.banner.text = themeCase(theme, text);
    this.banner.visible = true;
    this.fixed.reset();
    this.setMode("banner");
  }

  private pause(): void {
    if (this.mode !== "fighting" && this.mode !== "banner") return;
    this.resumeTo = this.mode;
    this.portal.gameplayStop();
    this.closePauseMenu();
    this.pauseMenu = new PauseMenu(theme, { w: this.game.viewWidth, h: this.game.designHeight });
    this.pauseMenu.show(`vs ${RIVALS[this.rivalIndex]!.name}`);
    // Above the HUD and the mute button's neighbours, below the mute button itself.
    this.root.addChildAt(this.pauseMenu.root, this.root.children.indexOf(this.mute.root));
    this.setMode("paused");
  }

  private closePauseMenu(): void {
    this.pauseMenu?.root.removeFromParent();
    this.pauseMenu = null;
  }

  /** Pause menu, Home: abandon this match and go back to the rival card ("Tap to fight"), the screen the game opens on. */
  private goHome(): void {
    this.closePauseMenu();
    this.banner.visible = false;
    this.banner.style.fill = C.text;
    if (this.daily) this.leaveDaily();
    this.startMatch();
  }

  private async resume(): Promise<void> {
    this.setMode("busy");
    this.closePauseMenu();
    // No ad on resume: a player could trigger one just by pressing pause.
    this.fixed.reset();
    this.portal.gameplayStart();
    this.setMode(this.resumeTo);
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.modeTime = 0;
  }

  // --- HUD ---------------------------------------------------------------------

  private buildHud(): void {
    this.nameLeft.position.set(NAME_INSET, 32);
    this.banner.anchor.set(0.5);
    this.banner.visible = false;
    this.hint.anchor.set(0.5);
    this.nameLeft.anchor.set(0, 0.5);
    this.nameRight.anchor.set(1, 0.5);
    this.hud.addChild(this.bars, this.nameLeft, this.nameRight, this.pauseButton, this.banner, this.hint, this.teach.root);
    for (const t of [this.overlayTitle, this.overlayBody]) t.anchor.set(0.5);
    this.metaText.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.overlayTitle, this.overlayBody, this.overlayButton.root, this.metaText, this.dailyButton.root, this.tabardButton.root);
    this.dailyButton.root.visible = false;
    this.tabardButton.root.visible = false;
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.view.setViewWidth(w);
    const b = (this.pauseRect = { x: w - 100, y: 8, w: 88, h: 88 });
    this.pauseButton
      .clear()
      .roundRect(b.x, b.y, b.w, b.h, theme.shape.radius)
      .fill({ color: C.surface, alpha: 0.9 })
      .roundRect(b.x, b.y, b.w, b.h, theme.shape.radius)
      .stroke({ color: C.ink, width: OUT })
      .rect(snapTo(theme, b.x + 28), snapTo(theme, b.y + 24), 12, 40)
      .rect(snapTo(theme, b.x + 48), snapTo(theme, b.y + 24), 12, 40)
      .fill(C.text);
    this.muteX = b.x - 12 - 88;
    this.mute.place(this.muteX, b.y);
    this.teach.place(w, h);
    this.nameRight.position.set(this.muteX - NAME_INSET, 32);
    this.banner.position.set(w / 2, h * 0.32);
    this.hint.position.set(w / 2, h * 0.9);
    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: C.overlay, alpha: 0.75 });
    const pw = 820;
    const ph = 430;
    this.overlayPanel.clear();
    drawPanel(this.overlayPanel, theme, w / 2 - pw / 2, h / 2 - ph / 2 - 10, pw, ph);
    this.overlayTitle.position.set(w / 2, h / 2 - 130);
    this.overlayBody.position.set(w / 2, h / 2 - 15);
    this.overlayButton.place(w / 2, h / 2 + 105);
    this.metaText.position.set(w / 2, h / 2 + 172);
  }

  private rivalLook(): KnightLook {
    return rivalLook(this.rivalIndex);
  }

  private showOverlay(title: string, body: string, prompt: string): void {
    this.overlayTitle.style.fontSize = theme.scale.title;
    this.overlayTitle.text = themeCase(theme, title);
    fitFontSize(this.overlayTitle, 700); // Press Start 2P is one em per glyph: a long title steps down to fit the panel
    this.overlayBody.text = body;
    this.overlayButton.setText(prompt);
    this.overlay.visible = true;
  }

  private updateHud(): void {
    const w = this.game.viewWidth;
    const [you, them] = this.match.fighters;
    const barW = snapTo(theme, Math.min(360, w * 0.3));
    const g = this.bars.clear();
    // Balance bars: drain on hits, refill over time. You: left, round emblem, teal. Rival: right, diamond emblem, own colour.
    // Pixel direction: square bars, every edge on the 4-unit grid.
    const drawBar = (x0: number, value: number, look: KnightLook, alignRight: boolean) => {
      const x = snapTo(theme, x0);
      const y = 60;
      const h = 24;
      g.rect(x, y, barW, h).fill({ color: C.ink, alpha: 0.55 });
      const fillW = Math.max(h, snapTo(theme, barW * value));
      g.rect(alignRight ? x + barW - fillW : x, y, fillW, h).fill(value < 0.3 ? C.danger : look.color);
      g.rect(x, y, barW, h).stroke({ color: C.ink, width: OUT, alignment: 1 });
      // Emblem beside the name, matching the one on the knight's tabard.
      const ex = snapTo(theme, alignRight ? x + barW - 12 : x + 12);
      const r = 12;
      if (look.emblem === "circle") drawPixelDisc(g, theme, ex, 32, r, look.color);
      else drawPixelDiamond(g, theme, ex, 32, r + 4, look.color);
    };
    drawBar(24, you.balance, playerLook(this.tabard), false);
    drawBar(this.muteX - 20 - barW, them.balance, this.rivalLook(), true);
    // Round pips.
    for (let i = 0; i < 2; i++) {
      drawPixelDisc(g, theme, snapTo(theme, w / 2 - 52 - i * 28), 40, 8, i < this.match.score[0] ? C.accent : C.ink, C.ink);
      drawPixelDisc(g, theme, snapTo(theme, w / 2 + 52 + i * 28), 40, 8, i < this.match.score[1] ? C.accent : C.ink, C.ink);
    }
    // The demo's caption says the same thing, so the text hint waits until it is done.
    if (this.hint.visible && this.teach.active) this.hint.alpha = 0;
    else if (this.hint.visible) this.hint.alpha = this.mode === "fighting" ? Math.max(0, 1 - this.modeTime / 6) : 0.85;
    if (this.overlay.visible) this.overlayButton.root.alpha = 0.8 + 0.2 * Math.sin(this.time * 4);
  }

  override tapTargets(): TapTarget[] {
    const mute: TapTarget = { x: this.muteX, y: this.pauseRect.y, w: 88, h: 88, label: "mute" };
    if (this.mode === "paused" || this.mode === "busy") return [mute];
    const targets: TapTarget[] = [{ ...this.pauseRect, label: "pause" }, mute];
    if (this.dailyButton.root.visible) targets.push({ ...this.dailyButton.bounds, label: "daily" });
    if (this.tabardButton.root.visible) targets.push({ ...this.tabardButton.bounds, label: "colour" });
    return targets;
  }

  private pointerOnPauseButton(): boolean {
    const p = this.game.toDesign(this.game.input.pointer.x, this.game.input.pointer.y);
    const b = this.pauseRect;
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }
}

function clampRival(i: number): number {
  return Math.max(0, Math.min(RIVALS.length - 1, Math.floor(i)));
}

