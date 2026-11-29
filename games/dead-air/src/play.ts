import {
  Button,
  EndPanel,
  Particles,
  Lives,
  MusicBed,
  MuteButton,
  PauseButton,
  PauseMenu,
  Rng,
  Scene,
  ScorePill,
  TeachOverlay,
  Tweens,
  bodyStyle,
  displayStyle,
  ease,
  goalFraction,
  itchLinks,
  openLink,
  themeCase,
  type AutoplayStep,
  type Game,
  type GameAudio,
  type Meta,
  type SoundSpec,
} from "@bg/core";
import type { Portal } from "@bg/portal";
import { RunBreaks } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { BANK } from "./sim/bank";
import { LIVE, Round, type Answered, type RoundMode } from "./sim/rounds";
import { CATEGORIES, categoryTitle, type CategoryId, type Question } from "./sim/questions";
import { STAKES, STAKE_ORDER, TIMING, rankFor, type Stake } from "./sim/scoring";
import { dailySet } from "./sim/daily";
import { hostLine, type HostKind } from "./sim/hosts";
import { SPECIALIST_PIPS, createMeta, lifetimePoints, loadProgress, markSeen, rank, recordAnswer, recordRoundEnd, saveProgress, stationRows, titleLine, type Progress, type RoundSummary } from "./meta";
import { LAYOUT, PadView, Studio, Waveform, drawMarks, drawPips, inRect, padRect, panel, type Rect } from "./render";
import { theme } from "./theme";

/**
 * title     one big Play button (Go live), plus Daily, Quick 10 and Stations once a round has been played
 * stations  the station wall (12 categories, pips), Relaxed and Reduced motion, Specialist rounds
 * card      the category card and the stake choice (4 s, then Safe)
 * question  the question, four pads and the waveform clock
 * reveal    right and wrong shown, points and Dot Quill's line
 * over      the result screen
 * paused    Resume and Home
 */
type Mode = "title" | "stations" | "card" | "question" | "reveal" | "over" | "paused";

const T = theme.colors;
const S = theme.scale;
/** Pixi particle colours are 0xRRGGBB numbers. */
const num = (c: string): number => Number.parseInt(c.replace("#", "").slice(0, 6), 16);
const fmt = (n: number): string => n.toLocaleString("en-GB");

const HISS: SoundSpec = { wave: "sine", from: 180, to: 160, duration: 0.6, volume: 0.18, noise: 0.95, attack: 0.05 };
const TICK: SoundSpec = { wave: "square", from: 1200, to: 1000, duration: 0.03, volume: 0.15 };
const THUMP: SoundSpec = { wave: "sine", from: 140, to: 80, duration: 0.09, volume: 0.35 };
const CHIME: SoundSpec = { wave: "triangle", from: 660, to: 880, duration: 0.3, volume: 0.32 };
const BUZZ: SoundSpec = { wave: "sawtooth", from: 150, to: 110, duration: 0.3, volume: 0.25, noise: 0.2 };
const BELL: SoundSpec = { wave: "sine", from: 1320, to: 1320, duration: 0.6, volume: 0.25 };

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private time = 0;
  private sdkReady = false;
  private busy = false;
  private readonly meta: Meta;
  private readonly progress: Progress;
  private readonly breaks: RunBreaks;
  private readonly music: MusicBed;
  private readonly mute: MuteButton;
  private readonly pauseButton: PauseButton;
  private readonly teach: TeachOverlay;
  private readonly end = new EndPanel(theme);
  private readonly tweens = new Tweens();
  private readonly particles = new Particles(160);
  private readonly hostRng = new Rng((Date.now() >>> 0) ^ 0x5eed);
  private readonly bot = new Rng(7);
  private readonly content = new Container();

  // Round state.
  private round: Round | null = null;
  private practice = false;
  private dailyNumberShown = 0;
  private clock = 0;
  private cardTime = 0;
  private pausedFrom: Mode = "question";
  private last: Answered | null = null;
  private roundPips = new Map<CategoryId, number>();
  private stationsWon: string[] = [];
  private summary: RoundSummary | null = null;
  private banked = 0;
  private secondChanceUsed = false;
  private sessionSecondChance = false;
  private newBest = false;
  private deadAirPlayed = false;
  private reducedMotion: boolean;

  // Display.
  private readonly studio = new Studio();
  private readonly wave = new Waveform();
  private readonly titleLayer = new Container();
  private readonly stationsLayer = new Container();
  private readonly cardLayer = new Container();
  private readonly playLayer = new Container();
  private readonly hud = new Container();
  private readonly overLayer = new Container();
  private readonly pauseMenu = new PauseMenu(theme);
  private readonly scorePill = new ScorePill(theme, "star", 250);
  private readonly lives = new Lives(theme, LIVE.maxLives);
  private readonly stationTitle = new Text({ text: themeCase(theme, "Station 7 FM"), style: displayStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly counter = new Text({ text: "", style: displayStyle(theme, S.caption, { fill: T.text }) });
  private readonly pads = [0, 1, 2, 3].map((i) => new PadView(i));
  private readonly questionText = new Text({ text: "", style: bodyStyle(theme, 36, { align: "center", wordWrap: true, wordWrapWidth: 1080, lineHeight: 46 }) });
  private readonly catChip = new Text({ text: "", style: displayStyle(theme, S.caption, { fill: T.primary }) });
  private readonly stakeChip = new Text({ text: "", style: displayStyle(theme, S.caption, { fill: T.text }) });
  private readonly streakChip = new Text({ text: "", style: displayStyle(theme, S.caption, { fill: T.accent }) });
  private readonly hostBg = new Graphics();
  private readonly hostText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.text, align: "center" }) });
  private readonly floatText = new Text({ text: "", style: displayStyle(theme, 52, { fill: T.positive, stroke: { color: T.ink, width: theme.shape.outline } }) });
  private floatT = 1;

  // Card.
  private readonly cardPanel = new Graphics();
  private readonly cardCat = new Text({ text: "", style: displayStyle(theme, 64, { fill: T.primary, stroke: { color: T.ink, width: theme.shape.outline }, align: "center" }) });
  private readonly cardCount = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly cardHost = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.text, align: "center" }) });
  private readonly ring = new Graphics();
  private readonly stakeButtons = STAKE_ORDER.map((s) => new Button(theme, `${STAKES[s].name}  x${STAKES[s].mult}`, s === "safe" ? "primary" : "secondary", LAYOUT.stake.w));
  private readonly stakeCaptions = STAKE_ORDER.map((s) => new Text({ text: `x${STAKES[s].mult} points\nmiss costs ${STAKES[s].miss}`, style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center", lineHeight: 34 }) }));

  // Title.
  private readonly titleText = new Text({ text: themeCase(theme, "Dead Air"), style: displayStyle(theme, S.title, { fill: T.primary, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly subtitle = new Text({ text: "Beat the clock on Station 7 FM. Bet on what you know.", style: bodyStyle(theme, S.body, { align: "center", wordWrap: true, wordWrapWidth: 1100 }) });
  private readonly titleMeta = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center" }) });
  private readonly playHint = new Text({ text: "Mode: Go live · three lives, no limit", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center" }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 360);
  private readonly dailyButton = new Button(theme, "Daily Broadcast", "secondary", 380);
  private readonly quickButton = new Button(theme, "Quick 10", "secondary", 260);
  private readonly stationsButton = new Button(theme, "Stations", "secondary", 260);

  // Stations.
  private readonly wallGfx = new Graphics();
  private readonly wallTexts: Text[] = CATEGORIES.map((c) => new Text({ text: c.short, style: bodyStyle(theme, S.caption, { fill: T.text }) }));
  private readonly wallHeader = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center" }) });
  private readonly wallHint = new Text({ text: "A station with 5 pips opens a Specialist round: tap it.", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center" }) });
  private readonly relaxedButton = new Button(theme, "Relaxed: off", "secondary", 380);
  private readonly motionButton = new Button(theme, "Motion: full", "secondary", 380);
  private readonly backButton = new Button(theme, "Back", "primary", 260);
  private readonly wallRects: Rect[] = CATEGORIES.map((_, i) => ({ x: 70 + (i % 4) * 290, y: 150 + Math.floor(i / 4) * 124, w: 270, h: 112 }));

  // Result.
  private readonly overPanel = new Graphics();
  private readonly overTitle = new Text({ text: "", style: displayStyle(theme, S.heading, { fill: T.accent }) });
  private readonly overScore = new Text({ text: "", style: displayStyle(theme, 64, { fill: T.primary, stroke: { color: T.ink, width: theme.shape.outline } }) });
  private readonly overSummary = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center" }) });
  private readonly overLines = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center", lineHeight: 34, wordWrap: true, wordWrapWidth: 820 }) });
  private readonly marks = new Graphics();
  private readonly againButton = new Button(theme, "Play again", "primary", 300);
  private readonly shareButton = new Button(theme, "Share", "secondary", 240);
  private readonly homeButton = new Button(theme, "Home", "secondary", 240);
  private readonly secondButton = new Button(theme, "Second chance", "primary", 440);
  private shareText = "";
  private shareNote = "";

  private readonly onVisibility = (): void => {
    if (document.hidden && (this.mode === "card" || this.mode === "question" || this.mode === "reveal")) this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.meta = createMeta(game.storage);
    this.progress = loadProgress(game.storage);
    this.breaks = new RunBreaks(portal);
    this.music = MusicBed.forAudio(audio, "deadAir");
    this.mute = new MuteButton(audio, 88);
    this.pauseButton = new PauseButton(T.text, 88);
    this.teach = new TeachOverlay(game.storage, "first-question", { color: T.text, textColor: T.text, panelColor: T.overlay });
    this.reducedMotion = this.progress.reducedMotion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.build();
    this.exposeState();
  }

  // ---- Life cycle ----------------------------------------------------------------

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  override resize(): void {
    const w = this.game.viewWidth;
    this.content.x = (w - 1280) / 2;
    this.studio.draw(w);
  }

  /** Call once the portal SDK is initialised; enables the Play button. */
  markReady(): void {
    this.sdkReady = true;
    this.playButton.setText("Play");
    this.refreshTitle();
  }

  // ---- Build ---------------------------------------------------------------------

  private build(): void {
    const c = this.content;
    this.root.addChild(c);

    // Title.
    this.titleText.anchor.set(0.5);
    this.titleText.position.set(640, 200);
    this.subtitle.anchor.set(0.5);
    this.subtitle.position.set(640, 290);
    this.titleMeta.anchor.set(0.5);
    this.titleMeta.position.set(640, 350);
    this.playHint.anchor.set(0.5);
    this.playHint.position.set(640, 510);
    this.playButton.place(640, 440);
    this.dailyButton.place(350, 600);
    this.quickButton.place(700, 600);
    this.stationsButton.place(990, 600);
    this.titleLayer.addChild(this.titleText, this.subtitle, this.titleMeta, this.playHint, this.playButton.root, this.dailyButton.root, this.quickButton.root, this.stationsButton.root);

    // Stations.
    this.wallHeader.anchor.set(0.5, 0);
    this.wallHeader.position.set(640, 100);
    this.wallHint.anchor.set(0.5, 0);
    this.wallHint.position.set(640, 524);
    this.relaxedButton.place(340, 630);
    this.motionButton.place(740, 630);
    this.backButton.place(1090, 630);
    this.stationsLayer.addChild(this.wallGfx, this.wallHeader, this.wallHint, ...this.wallTexts, this.relaxedButton.root, this.motionButton.root, this.backButton.root);
    this.wallTexts.forEach((t, i) => t.position.set(this.wallRects[i]!.x + 16, this.wallRects[i]!.y + 12));

    // Card.
    panel(this.cardPanel, LAYOUT.panel);
    this.cardCat.anchor.set(0.5);
    this.cardCat.position.set(640, 235);
    this.cardHost.anchor.set(0.5);
    this.cardHost.position.set(640, 300);
    this.cardCount.position.set(LAYOUT.panel.x + 30, LAYOUT.panel.y + 22);
    this.cardLayer.addChild(this.cardPanel, this.cardCat, this.cardHost, this.cardCount, this.ring);
    this.stakeButtons.forEach((b, i) => {
      b.place(LAYOUT.stake.xs[i]!, LAYOUT.stake.cy);
      const cap = this.stakeCaptions[i]!;
      cap.anchor.set(0.5, 0);
      cap.position.set(LAYOUT.stake.xs[i]!, LAYOUT.stake.cy + 56);
      this.cardLayer.addChild(b.root, cap);
    });

    // Play layer: chips, question, pads.
    this.catChip.position.set(80, 118);
    this.streakChip.anchor.set(0.5, 0);
    this.streakChip.position.set(640, 118);
    this.stakeChip.anchor.set(1, 0);
    this.stakeChip.position.set(1200, 118);
    this.questionText.anchor.set(0.5);
    this.questionText.position.set(640, 225);
    this.hostText.anchor.set(0.5);
    this.hostText.position.set(640, 345);
    this.floatText.anchor.set(0.5);
    this.floatText.position.set(640, 345);
    this.playLayer.addChild(this.catChip, this.streakChip, this.stakeChip, this.questionText, ...this.pads.map((p) => p.root), this.hostBg, this.hostText, this.floatText, this.particles.root);

    // HUD.
    this.scorePill.place(196, 16);
    this.stationTitle.anchor.set(0.5, 0);
    this.stationTitle.position.set(640, 30);
    this.lives.root.position.set(780, 28);
    this.counter.anchor.set(0, 0);
    this.counter.position.set(780, 30);
    this.hud.addChild(this.scorePill.root, this.stationTitle, this.lives.root, this.counter);
    this.teach.placeSkip(24, 296);

    // Result.
    panel(this.overPanel, { x: 180, y: 96, w: 920, h: 600 });
    this.overTitle.anchor.set(0.5);
    this.overTitle.position.set(640, 150);
    this.overScore.anchor.set(0.5);
    this.overScore.position.set(640, 222);
    this.overSummary.anchor.set(0.5);
    this.overSummary.position.set(640, 285);
    this.overLines.anchor.set(0.5, 0);
    this.overLines.position.set(640, 365);
    this.overLayer.addChild(this.overPanel, this.overTitle, this.overScore, this.overSummary, this.marks, this.overLines, this.end.root, this.againButton.root, this.shareButton.root, this.homeButton.root, this.secondButton.root);

    this.pauseButton.place(1076, 12);
    this.mute.place(1176, 12);
    c.addChild(this.studio.root, this.wave.root, this.titleLayer, this.stationsLayer, this.cardLayer, this.playLayer, this.hud, this.overLayer, this.teach.root, this.pauseMenu.root, this.pauseButton.root, this.mute.root);
  }

  // ---- Input helpers ---------------------------------------------------------------

  /** The pointer in content space (the 1280 x 720 design area, centred in the view). */
  private pointer(): { x: number; y: number } {
    const d = this.game.toDesign(this.game.input.pointer.x, this.game.input.pointer.y);
    return { x: d.x - this.content.x, y: d.y };
  }

  private layerFor(mode: Mode): void {
    this.titleLayer.visible = mode === "title";
    this.stationsLayer.visible = mode === "stations";
    this.cardLayer.visible = mode === "card";
    this.playLayer.visible = mode === "question" || mode === "reveal" || mode === "card";
    // Pads, question and chips are hidden while the card shows; the host text and floating points can stay.
    const playing = mode === "question" || mode === "reveal";
    for (const p of this.pads) p.root.visible = playing;
    this.questionText.visible = playing;
    this.catChip.visible = playing;
    this.stakeChip.visible = playing;
    this.streakChip.visible = playing;
    this.hud.visible = mode === "card" || mode === "question" || mode === "reveal";
    this.overLayer.visible = mode === "over";
    this.pauseButton.root.visible = mode === "card" || mode === "question" || mode === "reveal";
  }

  // ---- Update ---------------------------------------------------------------------

  update(dt: number): void {
    this.modeTime += dt;
    this.time += dt;
    this.frameDt = dt;
    const input = this.game.input;
    const p = this.pointer();
    let press = input.pointerPressed;
    if (this.game.blocked && (this.mode === "card" || this.mode === "question" || this.mode === "reveal")) this.pause();

    if (press && this.teach.skipContains(p)) {
      this.teach.skip();
      press = false;
    } else if (press && this.mute.contains(p)) {
      this.mute.toggle();
      press = false;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    const confirm = input.wasPressed("Enter") || input.wasPressed("Space");
    const escape = input.wasPressed("Escape") || input.wasPressed("KeyP");
    if (!this.busy) this.handle(p, press, confirm, escape);

    // Music only while a round is on, quiet on dead air and under ads.
    const musicOn = (this.mode === "card" || this.mode === "question" || this.mode === "reveal") && !this.game.blocked && !(this.mode === "reveal" && this.last?.deadAir);
    this.music.update(musicOn);

    this.tweens.update(dt);
    this.particles.update(dt);
    this.scorePill.update(dt);
    this.animate(dt);
    const showTeach = this.teach.active && (this.mode === "card" || this.mode === "question") && !this.game.blocked;
    this.teach.root.visible = showTeach;
    if (showTeach) this.teach.update(dt);
  }

  private handle(p: { x: number; y: number }, press: boolean, confirm: boolean, escape: boolean): void {
    const input = this.game.input;
    switch (this.mode) {
      case "title":
        if (press) {
          if (this.playButton.contains(p)) void this.startRound("live");
          else if (this.unlocked() && this.dailyButton.contains(p)) void this.startRound("daily");
          else if (this.unlocked() && this.quickButton.contains(p)) void this.startRound("quick");
          else if (this.unlocked() && this.stationsButton.contains(p)) this.toStations();
        } else if (confirm) void this.startRound("live");
        break;

      case "stations":
        if (press) {
          if (this.backButton.contains(p)) this.toTitle();
          else if (this.relaxedButton.contains(p)) this.toggleRelaxed();
          else if (this.motionButton.contains(p)) this.toggleMotion();
          else {
            const i = this.wallRects.findIndex((r) => inRect(p, r));
            const cat = CATEGORIES[i]?.id;
            if (cat && stationRows(this.meta)[i]?.specialist) void this.startRound("specialist", cat);
          }
        } else if (escape) this.toTitle();
        break;

      case "card": {
        if (escape || (press && this.pauseButton.contains(p))) {
          this.pause();
          break;
        }
        this.cardTime += this.frameDt;
        let choice: Stake | null = null;
        if (press) STAKE_ORDER.forEach((s, i) => (this.stakeButtons[i]!.contains(p) ? (choice = s) : undefined));
        STAKE_ORDER.forEach((s, i) => {
          if (input.wasPressed(`Digit${i + 1}`) || input.wasPressed(`Numpad${i + 1}`)) choice = s;
        });
        if (choice === null && this.cardTime >= TIMING.stake) choice = "safe";
        if (choice !== null) this.chooseStake(choice);
        break;
      }

      case "question": {
        if (escape || (press && this.pauseButton.contains(p))) {
          this.pause();
          break;
        }
        let pad = -1;
        if (press) pad = this.pads.findIndex((v) => inRect(p, v.rect));
        for (let i = 0; i < 4; i++) if (input.wasPressed(`Digit${i + 1}`) || input.wasPressed(`Numpad${i + 1}`)) pad = i;
        if (pad >= 0) {
          this.resolve(pad);
          break;
        }
        this.clock -= this.frameDt;
        if (this.clock <= 0) this.resolve(null);
        break;
      }

      case "reveal": {
        if (escape || (press && this.pauseButton.contains(p))) {
          this.pause();
          break;
        }
        const need = this.last?.correct ? TIMING.revealHit : TIMING.revealMiss;
        if (this.modeTime >= need || (this.modeTime > 0.5 && (press || confirm))) this.afterReveal();
        break;
      }

      case "over":
        if (this.modeTime < 0.4) break;
        if (press) {
          if (this.secondButton.root.visible && this.secondButton.contains(p)) void this.takeSecondChance();
          else if (this.againButton.contains(p)) void this.playAgain();
          else if (this.shareButton.root.visible && this.shareButton.contains(p)) this.copyShare();
          else if (this.homeButton.contains(p)) this.toTitle();
          else if (this.end.visible) {
            const link = this.end.linkAt(p);
            if (link) openLink(link);
          }
        } else if (confirm) void this.playAgain();
        break;

      case "paused":
        if (escape || confirm) this.resume();
        else if (press) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
    }
  }

  /** The frame time, kept for the clocks that run inside `handle`. */
  private frameDt = 0;

  // ---- Per-frame visuals ---------------------------------------------------------

  private animate(dt: number): void {
    const r = this.round;
    // Waveform: live in a question, flat at dead air, gently moving on the menus.
    if (this.mode === "question" && r) {
      const f = Math.max(0, this.clock / r.allowed);
      this.wave.draw(f, Math.max(0, this.clock), this.time, this.reducedMotion);
      this.studio.setLight(f);
      this.studio.setOnAir(f > 0);
    } else if (this.mode === "reveal" && this.last) {
      const f = this.last.deadAir ? 0 : Math.max(0, this.last.secondsLeft / (r?.allowed ?? TIMING.question));
      this.wave.draw(f, this.last.secondsLeft, this.time, true);
      this.studio.setLight(this.last.deadAir ? 0 : 1);
      this.studio.setOnAir(!this.last.deadAir);
    } else if (this.mode === "card") {
      this.wave.draw(1, r?.allowed ?? TIMING.question, this.time, this.reducedMotion);
      this.studio.setLight(1);
      this.studio.setOnAir(true);
      this.drawRing();
    } else if (this.mode === "title" || this.mode === "stations") {
      this.wave.draw(0.45, 0, this.time, this.reducedMotion, false);
      this.wave.root.visible = true;
      this.studio.setLight(1);
      this.studio.setOnAir(false);
    }
    if (this.mode === "over") {
      this.wave.clear();
      this.studio.setLight(1);
      this.studio.setOnAir(false);
    }
    if (this.floatT < 1) {
      this.floatT = Math.min(1, this.floatT + dt / 1.1);
      this.floatText.y = 345 - 40 * this.floatT;
      this.floatText.alpha = 1 - this.floatT * this.floatT;
    } else this.floatText.alpha = 0;
    if (this.mode === "paused") this.wave.clear();
  }

  private drawRing(): void {
    const frac = Math.max(0, 1 - this.cardTime / TIMING.stake);
    const cx = LAYOUT.panel.x + LAYOUT.panel.w - 70;
    const cy = LAYOUT.panel.y + 66;
    const g = this.ring.clear();
    g.circle(cx, cy, 34).stroke({ color: T.ink, width: 10, alpha: 0.4 });
    if (frac > 0) {
      g.moveTo(cx, cy - 34).arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac).stroke({ color: T.primary, width: 10 });
    }
  }

  // ---- Screens -------------------------------------------------------------------

  private unlocked(): boolean {
    return this.meta.history().length > 0 || lifetimePoints(this.meta) > 0;
  }

  private refreshTitle(): void {
    const open = this.unlocked();
    this.dailyButton.root.visible = open;
    this.quickButton.root.visible = open;
    this.stationsButton.root.visible = open;
    // A new player sees one button and nothing else; the streak and daily line comes with the other modes.
    this.titleMeta.text = open ? titleLine(this.meta) : "";
    const d = this.meta.daily();
    this.dailyButton.setText(d.done ? "Daily: practice" : "Daily Broadcast");
    if (this.progress.relaxed) this.playHint.text = "Mode: Go live (Relaxed) · 18 s a question";
    else this.playHint.text = "Mode: Go live · three lives, no limit";
    if (!this.game.storage.persistent) this.titleMeta.text = `${this.titleMeta.text}\nProgress can't be saved in this browser`;
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.round = null;
    this.busy = false;
    this.portal.gameplayStop();
    this.pauseMenu.hide();
    this.teach.root.visible = false;
    this.refreshTitle();
    this.layerFor("title");
    this.playButton.setText(this.sdkReady ? "Play" : "Loading…");
    this.floatText.alpha = 0;
  }

  private toStations(): void {
    this.mode = "stations";
    this.modeTime = 0;
    this.layerFor("stations");
    this.drawStations();
  }

  private drawStations(): void {
    const rows = stationRows(this.meta);
    const g = this.wallGfx.clear();
    rows.forEach((row, i) => {
      const r = this.wallRects[i]!;
      const open = row.specialist;
      g.roundRect(r.x, r.y, r.w, r.h, theme.shape.panel).fill(open ? T.secondary : T.surface);
      g.roundRect(r.x, r.y, r.w, r.h, theme.shape.panel).stroke({ color: open ? T.primary : T.ink, width: open ? 4 : theme.shape.outline });
      drawPips(g, row.pips, r.x + 24, r.y + 78, row.collected ? T.positive : T.primary);
      this.wallTexts[i]!.text = row.collected ? `${CATEGORIES[i]!.short}  ★` : CATEGORIES[i]!.short;
    });
    const rk = rankFor(lifetimePoints(this.meta));
    this.wallHeader.text = `Rank ${rk.name}  ·  ${fmt(lifetimePoints(this.meta))} points${rk.next ? `  ·  next: ${rk.next.name} at ${fmt(rk.next.points)}` : ""}`;
    this.relaxedButton.setText(`Relaxed: ${this.progress.relaxed ? "on" : "off"}`);
    this.motionButton.setText(`Motion: ${this.reducedMotion ? "reduced" : "full"}`);
  }

  private toggleRelaxed(): void {
    this.progress.relaxed = !this.progress.relaxed;
    saveProgress(this.game.storage, this.progress);
    this.drawStations();
  }

  private toggleMotion(): void {
    this.reducedMotion = !this.reducedMotion;
    this.progress.reducedMotion = this.reducedMotion;
    saveProgress(this.game.storage, this.progress);
    this.drawStations();
  }

  // ---- Rounds --------------------------------------------------------------------

  private async startRound(mode: RoundMode, category?: CategoryId): Promise<void> {
    if (!this.sdkReady || this.busy) return;
    this.busy = true;
    try {
      const gated = await this.portal.playBreak();
      if (gated) return; // An ad ran: the player needs a fresh tap.
    } finally {
      this.busy = false;
    }
    this.beginRound(mode, category);
  }

  private beginRound(mode: RoundMode, category?: CategoryId): void {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const today = this.meta.today();
    this.practice = false;
    let daily: { questions: readonly Question[]; key: string } | undefined;
    if (mode === "daily") {
      const set = dailySet(BANK, today);
      daily = { questions: set.questions, key: set.key };
      this.dailyNumberShown = set.number;
      this.practice = this.meta.daily().done;
    }
    this.round = new Round({ mode, bank: BANK, seed, relaxed: this.progress.relaxed, category, seen: new Set(this.progress.seen), daily });
    this.roundPips = new Map();
    this.stationsWon = [];
    this.summary = null;
    this.banked = 0;
    this.secondChanceUsed = false;
    this.newBest = false;
    this.last = null;
    this.deadAirPlayed = false;
    this.shareNote = "";
    this.stationTitle.text = themeCase(theme, this.practice ? "Practice" : mode === "daily" ? `Daily #${this.dailyNumberShown}` : mode === "specialist" ? "Specialist" : "Station 7 FM");
    this.scorePill.setValue(0);
    this.updateHud();
    this.teach.start([
      { kind: "tap", at: { x: LAYOUT.stake.xs[0]!, y: LAYOUT.stake.cy }, label: "Pick how sure you are" },
      { kind: "tap", at: { x: padRect(1).x + 270, y: padRect(1).y + 50 }, label: "Then pick an answer" },
    ]);
    this.portal.gameplayStart();
    this.beginCard();
  }

  private beginCard(): void {
    const r = this.round!;
    const p = r.begin();
    if (!p) return this.finishRound();
    this.mode = "card";
    this.modeTime = 0;
    this.cardTime = 0;
    this.layerFor("card");
    const n = r.count + 1;
    this.cardCat.text = themeCase(theme, categoryTitle(p.question.cat));
    this.cardCount.text = r.length ? `Question ${n} of ${r.length}` : `Question ${n}`;
    this.cardHost.text = hostLine(n === 1 ? "intro" : "stake", this.hostRng);
    // Pre-select Safe's look for the first three questions of a new player.
    this.studio.setOnAir(true);
    if (!this.reducedMotion) {
      this.cardLayer.alpha = 0;
      this.cardLayer.y = 36;
      this.tweens.add(0.28, (v) => {
        this.cardLayer.alpha = Math.min(1, v * 1.4);
        this.cardLayer.y = 36 * (1 - v);
      }, ease.outBack, () => {
        this.cardLayer.alpha = 1;
        this.cardLayer.y = 0;
      });
    } else {
      this.cardLayer.alpha = 1;
      this.cardLayer.y = 0;
    }
    this.hostBg.clear();
    this.hostText.text = "";
    this.audio.play(TICK);
    this.updateHud();
  }

  private chooseStake(stake: Stake): void {
    const r = this.round!;
    r.setStake(stake);
    this.audio.play(stake === "wild" ? THUMP : TICK);
    if (this.teach.active) this.teach.complete();
    const p = r.currentQuestion!;
    this.mode = "question";
    this.modeTime = 0;
    this.clock = r.allowed;
    this.layerFor("question");
    this.questionText.text = p.question.q;
    this.catChip.text = themeCase(theme, categoryTitle(p.question.cat));
    this.stakeChip.text = `${STAKES[stake].name} x${STAKES[stake].mult}`;
    this.streakChip.text = r.streak >= 2 ? `Streak ${r.streak}` : "";
    p.options.forEach((o, i) => {
      this.pads[i]!.setText(o);
      this.pads[i]!.setState("idle");
    });
    this.hostBg.clear();
    this.hostText.text = "";
    this.floatText.alpha = 0;
    this.deadAirPlayed = false;
    this.updateHud();
  }

  private resolve(choice: number | null): void {
    const r = this.round!;
    const left = Math.max(0, this.clock);
    const correctPad = r.currentQuestion?.correct ?? 0;
    const a = r.answer(choice, left);
    this.last = a;
    const rec = recordAnswer(this.meta, a, this.practice);
    if (rec.pip) this.roundPips.set(a.question.cat, (this.roundPips.get(a.question.cat) ?? 0) + 1);
    if (rec.station) this.stationsWon.push(categoryTitle(a.question.cat));
    markSeen(this.progress, [a.question.id], BANK.all.length);
    saveProgress(this.game.storage, this.progress);
    if (this.teach.active) this.teach.complete();
    else if (!this.teach.progress.taught) this.teach.markTaught();

    this.pads.forEach((v, i) => {
      if (i === correctPad) v.setState("right");
      else if (i === choice) v.setState("wrong");
      else v.setState("dim");
    });
    if (a.correct) {
      this.scorePill.setValue(r.score);
      this.floatText.text = `+${fmt(a.won)}`;
      this.floatText.style.fill = T.positive;
      const pr = this.pads[correctPad]!.rect;
      if (!this.reducedMotion) this.particles.burst(pr.x + pr.w - 50, pr.y + pr.h / 2, { count: 14, colors: [num(T.positive), num(T.primary), num(T.text)], speed: [120, 320], angle: -Math.PI / 2, spread: Math.PI * 1.2, gravity: 700, size: [3, 7] });
      this.audio.play(CHIME, { pitch: 1 + Math.min(5, a.streakAfter) * 0.12 });
      if (a.streakAfter === 5) this.audio.play(BELL);
    } else {
      this.scorePill.setValue(r.score);
      this.floatText.text = a.lost > 0 ? `-${fmt(a.lost)}` : "Missed";
      this.floatText.style.fill = T.danger;
      this.audio.play(a.deadAir ? HISS : BUZZ);
    }
    this.floatT = 0;
    this.floatText.alpha = 1;
    this.floatText.y = 345;
    this.streakChip.text = a.streakAfter >= 2 ? `Streak ${a.streakAfter}` : "";
    const kind: HostKind = a.deadAir ? "deadAir" : a.correct ? (a.streakAfter >= 3 ? "streak" : "hit") : "miss";
    this.setHost(hostLine(kind, this.hostRng));
    this.updateHud();
    this.mode = "reveal";
    this.modeTime = 0;
    this.layerFor("reveal");
    // The host line sits where the floating points start; offset the points to the right of it.
    this.floatText.x = 640;
  }

  private setHost(line: string): void {
    this.hostText.text = line;
    const w = this.hostText.width + 48;
    this.hostBg.clear().roundRect(640 - w / 2, 345 - 28, w, 56, 28).fill({ color: T.overlay, alpha: 0.7 });
    this.hostBg.visible = true;
  }

  private afterReveal(): void {
    const r = this.round!;
    this.hostBg.clear();
    this.hostText.text = "";
    if (r.over) this.finishRound();
    else this.beginCard();
  }

  private finishRound(): void {
    const r = this.round!;
    this.portal.gameplayStop();
    this.breaks.runEnded();
    const best = r.mode === "live" ? r.count : r.score;
    this.newBest = false;
    if (!this.practice) {
      if (r.mode === "live" && best > this.progress.bestLive) {
        this.progress.bestLive = best;
        this.newBest = true;
      } else if (r.mode !== "live" && best > this.progress.bestQuick) {
        this.progress.bestQuick = best;
        this.newBest = true;
      }
    }
    saveProgress(this.game.storage, this.progress);
    const wasLive = r.mode === "live";
    this.summary = recordRoundEnd(this.meta, r, this.meta.today(), wasLive ? this.banked : 0);
    this.banked = wasLive ? r.score : 0;
    this.shareText = this.summary.share;
    this.showResult();
  }

  private showResult(): void {
    const r = this.round!;
    const s = this.summary!;
    this.mode = "over";
    this.modeTime = 0;
    this.layerFor("over");
    this.pauseButton.root.visible = false;
    const itch = import.meta.env.VITE_PORTAL === "itch";
    this.overTitle.text = themeCase(theme, r.mode === "live" ? "Off air" : "Shift over");
    this.overScore.text = `${fmt(r.score)} points`;
    const right = r.correctCount;
    this.overSummary.text = r.mode === "live" ? `${r.count} questions live  ·  best streak ${r.bestStreak}  ·  ${s.rank}` : `${right} of ${r.count} right  ·  best streak ${r.bestStreak}  ·  ${s.rank}`;
    drawMarks(this.marks, r.history.map((h) => h.correct), 640, 332);
    this.marks.visible = !itch;
    const lines: string[] = [];
    for (const [cat, n] of this.roundPips) lines.push(`${categoryTitle(cat)} +${n} pip${n === 1 ? "" : "s"}`);
    for (const st of this.stationsWon) lines.push(`Station complete: ${st}`);
    if (this.newBest) lines.push(r.mode === "live" ? `New best: ${r.count} questions` : `New best score: ${fmt(r.score)}`);
    lines.push(...s.lines);
    if (this.shareNote) lines.push(this.shareNote);
    this.overLines.text = lines.slice(0, itch ? 2 : 4).join("\n");
    this.overLines.position.y = itch ? 345 : 365;

    const rk = rankFor(lifetimePoints(this.meta));
    const goal = rk.next
      ? { label: `Next rank: ${rk.next.name}`, fraction: goalFraction(lifetimePoints(this.meta) - rankStart(rk.name), rk.next.points - rankStart(rk.name)) }
      : { label: "Top of the dial: Station Manager", fraction: 1 };
    const canSecond = r.mode === "live" && this.portal.hasAds && !this.secondChanceUsed && !this.sessionSecondChance;
    this.secondButton.root.visible = canSecond;
    this.secondButton.setVideoIcon(canSecond);
    this.end.show(canSecond ? null : goal, itch ? itchLinks("dead-air") : []);
    let y = this.overLines.position.y + Math.max(1, Math.min(lines.length, itch ? 2 : 4)) * 34 + 14;
    if (canSecond) {
      this.secondButton.place(640, y + 44);
      y += 100;
    } else {
      y = this.end.place(640, y);
    }
    const by = Math.min(Math.max(y + 56, 560), 664);
    const hasShare = this.shareText.length > 0;
    this.shareButton.root.visible = hasShare;
    if (hasShare) {
      this.againButton.place(340, by);
      this.shareButton.place(640, by);
      this.homeButton.place(940, by);
    } else {
      this.againButton.place(500, by);
      this.homeButton.place(800, by);
    }
    this.audio.play(r.mode === "live" ? "lose" : "win");
  }

  private async playAgain(): Promise<void> {
    const r = this.round;
    if (!r || this.busy) return;
    this.busy = true;
    let gated = false;
    try {
      gated = await this.breaks.beforeNextRun();
    } finally {
      this.busy = false;
    }
    // An ad ran: stay on the result so the player taps Play again afresh.
    if (gated) return;
    this.beginRound(r.mode, r.category);
  }

  private async takeSecondChance(): Promise<void> {
    const r = this.round;
    if (!r || this.busy) return;
    this.busy = true;
    this.secondChanceUsed = true;
    this.sessionSecondChance = true;
    let ok = false;
    try {
      ok = await this.portal.rewardedBreak();
    } catch {
      ok = false;
    } finally {
      this.busy = false;
    }
    if (ok && r.grantSecondChance()) {
      this.portal.gameplayStart();
      this.beginCard();
    } else {
      // The ad failed or was cancelled: the run ends as it was.
      this.shareNote = "";
      this.showResult();
    }
  }

  private copyShare(): void {
    const text = this.shareText;
    try {
      void navigator.clipboard?.writeText(text).then(
        () => {
          this.shareNote = "Result copied";
          if (this.mode === "over") this.showResult();
        },
        () => undefined,
      );
    } catch {
      // No clipboard in this frame: nothing to do.
    }
  }

  // ---- Pause ---------------------------------------------------------------------

  private pause(): void {
    if (this.mode === "paused") return;
    this.pausedFrom = this.mode;
    this.mode = "paused";
    this.portal.gameplayStop();
    this.pauseMenu.show(this.practice ? "Practice" : this.round?.mode === "daily" ? `Daily #${this.dailyNumberShown}` : "Dead Air");
  }

  private resume(): void {
    this.mode = this.pausedFrom;
    this.modeTime = 0;
    this.pauseMenu.hide();
    this.portal.gameplayStart();
  }

  /** Pause menu, Home: abandon the round (pips already earned are saved) and go back to the title. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  private updateHud(): void {
    const r = this.round;
    if (!r) return;
    const live = r.mode === "live";
    this.lives.root.visible = live;
    this.counter.visible = !live;
    if (live) this.lives.set(r.lives);
    else this.counter.text = `Question ${Math.min(r.count + 1, r.length ?? 10)} of ${r.length ?? 10}`;
    this.scorePill.setValue(r.score);
  }

  // ---- Test and bot hooks --------------------------------------------------------

  /** A bot for the autoplay test: where it would press next, in view design units. */
  override autoplayStep(): AutoplayStep | null {
    const ox = this.content.x;
    const at = (x: number, y: number): AutoplayStep => ({ x: x + ox, y });
    const b = (btn: Button): AutoplayStep => at(btn.bounds.x + btn.bounds.w / 2, btn.bounds.y + btn.bounds.h / 2);
    switch (this.mode) {
      case "title":
        return this.sdkReady && this.modeTime > 0.5 ? b(this.playButton) : null;
      case "card":
        return this.cardTime > 0.2 ? b(this.stakeButtons[0]!) : null;
      case "question": {
        if (this.modeTime < 0.3 || !this.round?.currentQuestion) return null;
        const right = this.bot.chance(0.45);
        const cur = this.round.currentQuestion.correct;
        const pad = right ? cur : (cur + 1) % 4;
        const r = padRect(pad);
        return at(r.x + r.w / 2, r.y + r.h / 2);
      }
      case "reveal":
        // Tap through the reveal (a tap after half a second moves on).
        return this.modeTime > 0.6 ? at(640, 345) : null;
      case "over":
        return this.modeTime > 1 ? b(this.againButton) : null;
      case "paused":
        return b(this.pauseMenu.resumeButton);
      case "stations":
        return b(this.backButton);
      default:
        return null;
    }
  }

  /** Dev and test builds only: lets the e2e spec read the round and play it perfectly. */
  private exposeState(): void {
    if (import.meta.env.VITE_PORTAL) return;
    (window as unknown as { __deadAir?: unknown }).__deadAir = {
      mode: (): Mode => this.mode,
      /** Pad index of the right answer for the question showing, or -1. */
      correctPad: (): number => this.round?.currentQuestion?.correct ?? -1,
      score: (): number => this.round?.score ?? 0,
      count: (): number => this.round?.count ?? 0,
      lives: (): number => this.round?.lives ?? 0,
      relaxed: (): boolean => this.round?.relaxed ?? false,
      rank: (): string => rank(this.meta),
      specialistPips: (): number => SPECIALIST_PIPS,
    };
  }
}

/** Lifetime points at which a rank starts, for the progress bar. */
function rankStart(name: string): number {
  const order: Record<string, number> = { Intern: 0, Caller: 2000, Producer: 10000, Host: 30000, "Station Manager": 80000 };
  return order[name] ?? 0;
}
