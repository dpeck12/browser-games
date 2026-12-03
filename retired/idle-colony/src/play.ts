import { Button, EndPanel, inkRect, MusicBed, MuteButton, Particles, PauseMenu, playtestEvent, Rng, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, hashSeed, itchLinks, openLink, themeCase, type Game, type GameAudio, type SoundName, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { ACHIEVEMENTS, awardNew } from "./achievements";
import { formatDuration, formatNumber } from "./format";
import { currentGoal, formatPercent, GOALS, isPurchaseMilestone, totalBuildings, visibleGoals } from "./goals";
import { bestTile, BOARD_AREA, explainTile, fullRule, geometryOf, inside, previewsFor, shortRule, tileAt, tileRect, type Rect, type TilePreview } from "./board";
import { loadColony, saveColony } from "./progress";
import { endGoal } from "./goal";
import { ColonyView, drawRocket, hexNum, KIND_COLORS, NO_MARKS, type BoardMarks } from "./render";
import {
  advance,
  BUILDINGS,
  buyMark,
  buyUpgrade,
  canAfford,
  canAffordUpgrade,
  canChooseDoctrine,
  canLaunch,
  canUndo,
  chooseDoctrine,
  collectGlint,
  colonyLaunchMultiplier,
  costOf,
  DOCTRINES,
  launch,
  launchMultiplier,
  markCost,
  machinesOwned,
  metalPerSecond,
  mine,
  moveCostAt,
  moveMachine,
  offlineSeconds,
  place,
  placeCost,
  ratePerSecond,
  refundAt,
  rockCapacity,
  rockLeft,
  sellAt,
  stepEvent,
  tap,
  undo,
  UPGRADES,
  upgradeBought,
  type ColonyEvent,
  type ColonyState,
} from "./sim/economy";
import { theme } from "./theme";

/**
 * title     title screen with a Play button (waits for the portal SDK)
 * welcome   "while you were away" screen: Collect, or Double via a rewarded ad
 * ready     waiting for a tap before play starts (after Play, an ad or a launch)
 * playing   colony screen active: gameplayStart has been sent
 * paused    shared pause menu: Resume and Home (the colony keeps mining)
 * launch    the rock is mined out and the colony has launched; tap for the new rock
 * upgrades  the metal upgrades and achievements screen
 * busy      waiting on an ad; ignores input
 *
 * The economy keeps running in every mode (it is wall-clock idle time), except
 * while an ad has the whole game paused.
 */
type Mode = "title" | "welcome" | "ready" | "playing" | "paused" | "launch" | "upgrades" | "busy";

const SAVE_EVERY_S = 10;
/** Shorter absences than this are credited silently, without the welcome screen. */
const WELCOME_MIN_S = 60;
/** HUD buttons are at least this big in design px (about 44 px on a phone). */
const BUTTON = 88;
/** Goal chips in the top strip: current goal plus the next two. */
const GOAL_CHIP = { x: 320, y: 14, w: 232, h: 74, gap: 8 };

const C = theme.colors;
const M = theme.materials;
const PANEL_R = theme.shape.panel;
/** Particle colours (the particle system takes numbers). */
const ORE_COLORS = [M.gold!, M.sand!, M.fire!, C.text].map(hexNum);
const CONFETTI_COLORS = [M.gold!, C.text, M.glow!, M.crystal!, M.fire!].map(hexNum);
const WHITE = hexNum(C.text);
/** Row fills: affordable, not affordable, bought. */
const FILL_OK = C.secondary;
const FILL_NO = C.surface;
const FILL_DONE = darken(C.positive, 0.65);

/** Shop column: one row per machine kind, with a Mark button inside the row. */
const SHOP = { x: 700, y: 108, w: 556, h: 88, step: 96, markW: 128 };
const shopRect = (i: number): Rect => ({ x: SHOP.x, y: SHOP.y + i * SHOP.step, w: SHOP.w, h: SHOP.h });
/** The part of a row that picks the kind (left of the Mark button). */
const pickRect = (i: number): Rect => ({ ...shopRect(i), w: SHOP.w - SHOP.markW - 8 });
const markRect = (i: number): Rect => ({ x: SHOP.x + SHOP.w - SHOP.markW, y: SHOP.y + i * SHOP.step + 8, w: SHOP.markW, h: SHOP.h - 16 });
/** The two action buttons under the shop: Mine and Undo, or (a machine selected) Sell and Move. */
const ACTION_A: Rect = { x: 700, y: 500, w: 270, h: 88 };
const ACTION_B: Rect = { x: 986, y: 500, w: 270, h: 88 };

export class PlayScene extends Scene {
  private state: ColonyState;
  private mode: Mode = "title";
  private time = 0;
  private saveTimer = 0;
  private sdkReady = false;
  /** Decides when a new rock is preceded by a mid-roll (every second launch, 90 s gap, never before the first). */
  private readonly breaks: RunBreaks;
  /** Offline earnings waiting for the welcome screen. */
  private away: { seconds: number; gained: number } | null = null;
  private hiddenAt: number | null = null;

  private readonly view = new ColonyView();
  /** Random source for ore events (live play only). */
  private readonly rng = new Rng(hashSeed(`colony-events-${Date.now()}`));
  private readonly metalText = new Text({ text: "", style: bodyStyle(theme, 31, { fill: M.metal! }) });
  private readonly eventText = new Text({ text: "", style: displayStyle(theme, 31, { stroke: { color: C.ink, width: 6 } }) });
  private readonly upgradesRect: Rect = { x: 700, y: 612, w: 220, h: 88 };
  private readonly upgradesBtn = new Button(theme, "Upgrades", "secondary", 220);
  private readonly upgradesBtnHot = new Button(theme, "Upgrades!", "primary", 220);
  // Upgrades and awards screen.
  private readonly upg = new Container();
  private readonly upgGfx = new Graphics();
  private readonly upgTitle = new Text({ text: "Colony upgrades", style: displayStyle(theme, theme.scale.heading) });
  private readonly upgMetal = new Text({ text: "", style: displayStyle(theme, 31, { fill: M.metal! }) });
  private readonly upgRows = UPGRADES.map(() => ({
    name: new Text({ text: "", style: displayStyle(theme, 31) }),
    desc: new Text({ text: "", style: bodyStyle(theme, 31, { fill: C.textMuted }) }),
    cost: new Text({ text: "", style: displayStyle(theme, 31, { fill: M.metal! }) }),
  }));
  private readonly upgRects: Rect[] = UPGRADES.map((_, i) => ({ x: 40, y: 130 + i * 98, w: 1200, h: 88 }));
  private readonly upgBack: Rect = { x: 40, y: 624, w: 260, h: 88 };
  private readonly upgBackBtn = new Button(theme, "Back", "primary", 260);
  /** 0 = flat upgrades, 1 = doctrine (choices that reset each launch), 2 = achievements. */
  private upgTab = 0;
  private readonly tabRects: Rect[] = [0, 1, 2].map((i) => ({ x: 40 + i * 260, y: 24, w: 250, h: 88 }));
  private readonly tabTexts = ["Upgrades", "Doctrine", "Achievements"].map((t) => new Text({ text: themeCase(theme, t), style: displayStyle(theme, 31) }));
  private readonly tierTexts = DOCTRINES.map(() => new Text({ text: "", style: displayStyle(theme, 31, { fill: C.accent }) }));
  /** Doctrine option boxes: three tiers of three, each box tall enough for a name and two lines of text. */
  private readonly doctrineRects: Rect[][] = DOCTRINES.map((t, ti) => t.options.map((_, oi) => ({ x: 40 + oi * 400, y: 160 + ti * 160, w: 380, h: 120 })));
  private readonly doctrineTexts = DOCTRINES.map((t) => t.options.map(() => ({ name: new Text({ text: "", style: displayStyle(theme, 31) }), desc: new Text({ text: "", style: bodyStyle(theme, 31, { fill: C.textMuted, wordWrap: true, wordWrapWidth: 340, lineHeight: 26 }) }) })));
  private readonly awardTitle = new Text({ text: "", style: displayStyle(theme, 31, { fill: C.accent }) });
  private readonly awardTexts = ACHIEVEMENTS.map(() => new Text({ text: "", style: bodyStyle(theme, 31, { lineHeight: 30 }) }));
  private readonly hud = new Container();
  private readonly oreText = new Text({ text: "", style: displayStyle(theme, 52) });
  private readonly rateText = new Text({ text: "", style: bodyStyle(theme, 31, { fill: C.textMuted }) });
  private readonly rockBar = new Graphics();
  private readonly rockText = new Text({ text: "", style: bodyStyle(theme, 31, { fill: C.textMuted }) });
  private readonly hint = new Text({ text: "", style: displayStyle(theme, 36, { align: "center", stroke: { color: C.ink, width: 6 } }) });
  private readonly pauseButton = new Graphics();
  private readonly pauseMenu = new PauseMenu(theme);
  private readonly pauseRect: Rect = { x: 1280 - 16 - BUTTON, y: 8, w: BUTTON, h: BUTTON };
  private readonly mute: MuteButton;
  /** Ghost-hand demo of the first tap on the rock; shown once per device. */
  private readonly teach: TeachOverlay;
  /** Background music: the shared `pebbleColony` preset, on while playing and on the upgrades screen. */
  private readonly music: MusicBed;
  /** Launch-screen extras: metal towards the next upgrade, and (itch only) Rate and More games links. */
  private readonly end: EndPanel;

  private readonly shop = new Graphics();
  private readonly shopTexts: { name: Text; info: Text; cost: Text }[] = [];
  /** The machine kind picked in the shop (-1 = none): tapping a tile places one. */
  private armed = -1;
  /** The tile whose machine is selected (for Sell and Move), and the tile a machine is being moved from. */
  private selected = -1;
  private moving = -1;
  private marks: BoardMarks = NO_MARKS;
  private readonly actionTexts = [0, 1].map(() => new Text({ text: "", style: displayStyle(theme, 34) }));
  private readonly markTexts = BUILDINGS.map(() => new Text({ text: "", style: displayStyle(theme, 31) }));
  private readonly goalGfx = new Graphics();
  private readonly goalTexts = [0, 1, 2].map((i) => new Text({ text: "", style: bodyStyle(theme, theme.scale.caption) }));
  private readonly goalToast = new Text({ text: "", style: displayStyle(theme, 40, { fill: C.accent, stroke: { color: C.ink, width: 6 } }) });
  private toastLife = 0;
  /** Index of the current goal as last seen, to celebrate when it moves forward. */
  private goalSeen = 0;
  private readonly fx = new Particles(300);
  private readonly shake = new Shake(14, 0.008, 1.8, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
  private readonly launchRect: Rect = { x: 936, y: 604, w: 320, h: 104 };
  private readonly launchText = new Text({ text: "", style: displayStyle(theme, 34) });
  private readonly launchSub = new Text({ text: "", style: bodyStyle(theme, 31, { fill: C.textMuted }) });

  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly rocket = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: displayStyle(theme, 72, { fill: C.accent }) });
  private readonly overlayBody = new Text({ text: "", style: bodyStyle(theme, 32, { align: "center", lineHeight: 42 }) });
  private readonly overlayPrompt = new Text({ text: "", style: displayStyle(theme, 36, { fill: C.accent }) });
  private readonly buttonA = new Button(theme, "", "primary", 400);
  private readonly buttonB = new Button(theme, "", "secondary", 400);
  private buttonALabel = "";
  private buttonBLabel = "";
  private readonly rectA: Rect = { x: 440, y: 470, w: 400, h: 88 };
  private readonly rectB: Rect = { x: 440, y: 590, w: 400, h: 88 };

  private readonly onVisibility = () => {
    if (document.hidden) {
      this.hiddenAt = Date.now();
      if (this.mode === "playing") this.pause();
      this.save();
    } else if (this.hiddenAt !== null) {
      // The loop stops while hidden: credit the time away with the same code as offline play.
      const secs = offlineSeconds(this.hiddenAt, Date.now());
      this.hiddenAt = null;
      const gained = advance(this.state, secs);
      if (this.mode === "paused" && gained > 0 && secs >= WELCOME_MIN_S) {
        this.overlayBody.text = `Your colony mined +${formatNumber(gained)} ore\nwhile you were away (${formatDuration(secs)})`;
      }
      this.save();
    }
  };
  private readonly onPageHide = () => this.save();

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev only: time multiplier for the economy (?speed=N). */
    private readonly speed = 1,
  ) {
    super(game);
    this.breaks = new RunBreaks(portal);
    const loaded = loadColony(game.storage);
    this.state = loaded.state;
    if (loaded.lastSeen !== null) {
      // Clock going backwards counts as zero; capped at 8 hours (TUNING.offlineCapSeconds).
      const seconds = offlineSeconds(loaded.lastSeen, Date.now());
      const gained = advance(this.state, seconds);
      if (gained > 0 && seconds >= WELCOME_MIN_S) this.away = { seconds, gained };
    }
    this.mute = new MuteButton(audio, BUTTON);
    this.music = MusicBed.forAudio(audio, "pebbleColony");
    this.end = new EndPanel(theme);
    this.teach = new TeachOverlay(game.storage, "first-mine", { color: C.text, textColor: C.text, panelColor: C.surface, fontFamily: displayFamily(theme) });
    this.buttonA.place(this.rectA.x + this.rectA.w / 2, this.rectA.y + this.rectA.h / 2);
    this.buttonB.place(this.rectB.x + this.rectB.w / 2, this.rectB.y + this.rectB.h / 2);
    this.goalSeen = currentGoal(this.state);
    this.buildHud();
    this.view.root.addChild(this.fx.root);
    // The mute button sits above the overlay so it stays visible and tappable on every screen.
    this.root.addChild(this.view.root, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
    // Save straight away so offline earnings already credited can't be credited twice.
    this.save();
    this.showTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    this.save();
  }

  /** Call once the portal SDK is initialised; enables the Play button. */
  markReady(): void {
    this.sdkReady = true;
    if (this.mode === "title") this.showTitle();
  }

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [];
    if (this.mode === "playing") {
      out.push({ ...this.pauseRect, label: "pause" });
      out.push({ ...ACTION_A, label: this.selected >= 0 ? "sell" : "mine" }, { ...ACTION_B, label: this.selected >= 0 ? "move" : "undo" });
      BUILDINGS.forEach((b, i) => out.push({ ...pickRect(i), label: `pick ${b.id}` }, { ...markRect(i), label: `mark ${b.id}` }));
      const geo = geometryOf(this.state);
      this.state.grid.forEach((_, i) => out.push({ ...tileRect(geo, i), label: `tile ${i}` }));
      out.push({ ...this.launchRect, label: "launch" });
      out.push({ ...this.upgradesRect, label: "upgrades" });
    }
    if (this.mode === "upgrades") {
      this.tabRects.forEach((r, i) => out.push({ ...r, label: `tab ${i + 1}` }));
      if (this.upgTab === 0) this.upgRects.forEach((r, i) => out.push({ ...r, label: `upgrade ${i + 1}` }));
      if (this.upgTab === 1) this.doctrineRects.flat().forEach((r, i) => out.push({ ...r, label: `doctrine ${i + 1}` }));
      out.push({ ...this.upgBack, label: "back" });
    }
    if (this.mode === "title" || this.mode === "welcome") out.push({ ...this.rectA, label: this.buttonALabel });
    if (this.mode === "welcome") out.push({ ...this.rectB, label: this.buttonBLabel });
    return out;
  }

  update(dt: number): void {
    this.music.update(this.mode === "playing" || this.mode === "upgrades");
    this.time += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    let click = input.pressed && !input.isDown("Space") ? p : null;
    // Mute button / M key: never counts as a mining tap, a "tap to resume" or an overlay button press.
    // Hit-tested on pointer presses only, so Space can't trigger it from a stale pointer position.
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      click = null;
    }
    // Skip on the tap demo: not a mining tap and not a "tap to begin".
    if (input.pointerPressed && this.teach.skipContains(p)) {
      this.teach.skip();
      click = null;
    }
    if (input.wasPressed("KeyM")) this.mute.toggle();
    const space = input.wasPressed("Space");
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (click !== null && inside(click, this.pauseRect));

    this.updateTeach(dt);
    if (this.mode !== "launch") advance(this.state, dt * this.speed);
    // Ore events happen only in live play, never while paused, away or on the upgrades screen.
    if (this.mode === "playing") {
      const started = stepEvent(this.state, dt, this.rng);
      if (started) this.onEventStart(started);
    }

    switch (this.mode) {
      case "title":
        if (this.sdkReady && click && inside(click, this.rectA)) void this.onPlay();
        break;

      case "welcome":
        if (click && inside(click, this.rectA)) this.startPlaying();
        else if (click && inside(click, this.rectB)) void this.doubleOffline();
        break;

      case "ready":
        if (click || space) {
          this.startPlaying();
          if (click) this.handlePlayClick(click);
        }
        break;

      case "playing":
        if (pausePressed) {
          this.pause();
          break;
        }
        if (space) this.mineTap(ACTION_A.x + ACTION_A.w / 2, ACTION_A.y);
        if (click) this.handlePlayClick(click);
        break;

      case "paused": {
        if (pausePressed || space) this.resumePlay();
        else if (click) {
          const choice = this.pauseMenu.tapAt(click);
          if (choice === "resume") this.resumePlay();
          else if (choice === "home") this.goHome();
        }
        break;
      }

      case "upgrades":
        if (pausePressed || (click && inside(click, this.upgBack))) this.closeUpgrades();
        else if (click) this.handleUpgradesClick(click);
        break;

      case "launch": {
        const link = click ? this.end.linkAt(click) : null;
        if (link) openLink(link);
        else if (click || space) void this.toNewRock();
        break;
      }

      case "busy":
        break;
    }

    this.saveTimer += dt;
    if (this.saveTimer >= SAVE_EVERY_S && this.mode !== "title") this.save();

    this.updateMarks();
    this.view.draw(this.state, this.time, dt, this.marks);
    this.view.drawEvent(this.state, this.mode === "playing" || this.mode === "upgrades" ? this.state.event : null, this.time);
    this.checkAchievements();
    this.fx.update(dt);
    this.shake.update(dt);
    this.shake.apply(this.view.root);
    this.checkGoals();
    if (this.toastLife > 0) {
      this.toastLife -= dt;
      this.goalToast.visible = this.toastLife > 0;
      this.goalToast.alpha = Math.min(1, this.toastLife * 2);
      this.goalToast.y = 150 - (1.6 - Math.max(0, this.toastLife)) * 12;
    }
    this.updateHud();
  }

  // --- flow -------------------------------------------------------------

  private async onPlay(): Promise<void> {
    this.mode = "busy";
    this.overlay.visible = false;
    // Play tap: GameDistribution's pre-roll (no-op elsewhere).
    await this.portal.playBreak();
    if (this.away) this.showWelcome();
    else this.showReady("Tap the rock: 10 ore buys a drone" + "\n" + "(or press Space)");
  }

  private startPlaying(): void {
    this.mode = "playing";
    this.overlay.visible = false;
    this.hint.visible = false;
    this.away = null;
    this.portal.gameplayStart();
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.save();
    this.pauseMenu.show("Your colony keeps mining.");
  }

  private resumePlay(): void {
    this.pauseMenu.hide();
    this.startPlaying();
  }

  /** Pause menu, Home: back to the title screen. The colony is saved and keeps mining on its own clock. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.showTitle();
  }

  private async doubleOffline(): Promise<void> {
    const away = this.away;
    if (!away) return;
    this.mode = "busy";
    this.overlay.visible = false;
    const granted = await this.portal.rewardedBreak();
    if (granted) mine(this.state, away.gained);
    this.away = null;
    this.save();
    // After any ad: wait for a tap before play resumes.
    this.showReady(granted ? `Doubled! +${formatNumber(away.gained)} more ore` : "Tap to continue");
  }

  /** Kenney Interface Sounds (CC0) with the synth sound as fallback if the file didn't load. */
  private sfx(name: string, fallback: SoundName, volume: number): void {
    if (!this.audio.playSample(name, volume)) this.audio.play(fallback);
  }

  private doLaunch(): void {
    const bonusBefore = launchMultiplier(this.state.launches);
    if (!launch(this.state)) return;
    this.breaks.runEnded();
    this.portal.gameplayStop();
    this.save();
    this.mode = "launch";
    this.sfx("launch", "win", 0.7);
    this.clearPicks();
    this.fx.burst(BOARD_AREA.x + BOARD_AREA.w / 2, BOARD_AREA.y + BOARD_AREA.h / 2, { count: 90, colors: CONFETTI_COLORS, speed: [200, 700], life: [0.7, 1.4], size: [4, 9], gravity: 350 });
    this.shake.add(1);
    this.showOverlay(
      "Colony launched!",
      `Permanent bonus: x${launchMultiplier(this.state.launches)} production (was x${bonusBefore})\nNext rock: ${formatNumber(rockCapacity(this.state))} ore`,
      "Tap to land on the new rock",
    );
    this.rocket.visible = true;
    // Goal bar under the result text; Rate / More games (itch only) in a column on the right, clear of the centred text.
    this.end.show(endGoal(this.state), import.meta.env.VITE_PORTAL === "itch" ? itchLinks("pebble-colony") : []);
    this.end.placeGoal(640, 390);
    this.end.placeLinks(1280 - 24 - 135, 300, "column");
  }

  private async toNewRock(): Promise<void> {
    this.mode = "busy";
    this.overlay.visible = false;
    // The one natural break in an idle game: between rocks, never during play. RunBreaks decides whether one is due.
    await this.breaks.beforeNextRun();
    this.showReady("A new rock! Tap to mine");
  }

  private clearPicks(): void {
    this.armed = -1;
    this.selected = -1;
    this.moving = -1;
  }

  private handlePlayClick(p: { x: number; y: number }): void {
    const s = this.state;
    if (inside(p, this.upgradesRect)) {
      this.openUpgrades();
      return;
    }
    // A glint sits beside the board, so it is checked before anything under it.
    const ev = s.event;
    if (ev?.kind === "glint") {
      const g = this.view.glintPosition(s, ev.angle);
      if ((p.x - g.x) ** 2 + (p.y - g.y) ** 2 <= 56 * 56) {
        const got = collectGlint(s);
        this.sfx("buy", "coin", 0.7);
        this.view.popAt(g.x, g.y, `+${formatNumber(got)}`);
        this.celebrate(`Ore glint! +${formatNumber(got)}`, 0.4, 24);
        return;
      }
    }
    // Action buttons: Mine and Undo, or Sell and Move while a machine is selected.
    if (inside(p, ACTION_A)) {
      if (this.selected >= 0) this.sellSelected();
      else this.mineTap(ACTION_A.x + ACTION_A.w / 2, ACTION_A.y + 10);
      return;
    }
    if (inside(p, ACTION_B)) {
      if (this.selected >= 0) {
        this.moving = this.selected;
        this.selected = -1;
        this.armed = -1;
        this.sfx("buy", "click", 0.4);
      } else if (undo(s)) {
        playtestEvent("undo");
        this.sfx("nobuy", "click", 0.5);
        this.save();
      } else this.sfx("nobuy", "lose", 0.5);
      return;
    }
    for (let i = 0; i < BUILDINGS.length; i++) {
      if (inside(p, markRect(i))) {
        if (buyMark(s, i)) {
          playtestEvent("mark", BUILDINGS[i]!.id);
          this.onMark(i);
        } else this.sfx("nobuy", "lose", 0.5);
        return;
      }
      if (inside(p, pickRect(i))) {
        this.armed = this.armed === i ? -1 : i;
        this.selected = -1;
        this.moving = -1;
        this.sfx("tap", "click", 0.3);
        return;
      }
    }
    const tile = tileAt(geometryOf(s), p);
    if (tile >= 0) {
      this.tileClick(tile);
      return;
    }
    if (inside(p, this.launchRect) && canLaunch(s)) {
      this.doLaunch();
      return;
    }
    // A tap on empty background puts everything down.
    this.clearPicks();
  }

  private tileClick(tile: number): void {
    const s = this.state;
    if (this.moving >= 0) {
      if (moveMachine(s, this.moving, tile)) {
        playtestEvent("move");
        this.sfx("buy", "click", 0.5);
        this.puffAt(tile, KIND_COLORS[s.grid[tile] ?? 0] ?? C.text);
        this.save();
        this.moving = -1;
      } else if ((s.grid[tile] ?? -1) >= 0) {
        this.moving = -1;
        this.selected = tile;
      } else this.sfx("nobuy", "lose", 0.5);
      return;
    }
    if (this.armed >= 0) {
      const kind = this.armed;
      if ((s.grid[tile] ?? -1) === kind) {
        this.selected = tile;
        this.armed = -1;
        return;
      }
      const before = totalBuildings(s);
      const wasBest = tile === this.marks.best;
      if (place(s, kind, tile)) {
        playtestEvent(wasBest ? "place_best" : "place_other", BUILDINGS[kind]!.id);
        this.onPlaced(kind, tile, before);
      } else this.sfx("nobuy", "lose", 0.5);
      return;
    }
    this.selected = (s.grid[tile] ?? -1) >= 0 && this.selected !== tile ? tile : -1;
    if (this.selected >= 0) this.sfx("tap", "click", 0.3);
  }

  private sellSelected(): void {
    const tile = this.selected;
    const kind = this.state.grid[tile] ?? -1;
    if (kind < 0) return;
    const got = sellAt(this.state, tile);
    playtestEvent("sell", BUILDINGS[kind]!.id);
    this.sfx("nobuy", "click", 0.5);
    this.view.popAt(...this.tileCentre(tile), `+${formatNumber(got)}`);
    this.selected = -1;
    this.save();
  }

  private tileCentre(tile: number): [number, number] {
    const r = tileRect(geometryOf(this.state), tile);
    return [r.x + r.w / 2, r.y + r.h / 2];
  }

  private puffAt(tile: number, color: string): void {
    const [x, y] = this.tileCentre(tile);
    this.fx.burst(x, y, { count: 10, colors: [hexNum(color), WHITE], speed: [90, 260], life: [0.3, 0.6], size: [3, 6], gravity: 300 });
  }

  private onPlaced(kind: number, tile: number, totalBefore: number): void {
    this.sfx("buy", "click", 0.6);
    this.puffAt(tile, KIND_COLORS[kind] ?? C.text);
    this.shake.add(0.2);
    this.selected = -1;
    this.save();
    const total = totalBuildings(this.state);
    if (total > totalBefore && isPurchaseMilestone(total)) {
      this.celebrate(`${total} machines!`, 0.55, 26);
      this.audio.play("win", { volume: 0.5 });
    }
  }

  private onMark(kind: number): void {
    this.sfx("buy", "click", 0.6);
    const r = shopRect(kind);
    this.fx.burst(r.x + r.w - 60, r.y + r.h / 2, { count: 10, colors: [hexNum(KIND_COLORS[kind] ?? C.text), WHITE], speed: [90, 260], life: [0.3, 0.6], size: [3, 6], gravity: 300 });
    this.shake.add(0.15);
    this.save();
  }

  /** What the board shows this frame: previews for the picked kind, the best tile, the selection. */
  private updateMarks(): void {
    const s = this.state;
    if (this.mode !== "playing" && this.mode !== "ready") {
      this.marks = NO_MARKS;
      return;
    }
    if (this.selected >= 0 && (s.grid[this.selected] ?? -1) < 0) this.selected = -1;
    if (this.moving >= 0 && (s.grid[this.moving] ?? -1) < 0) this.moving = -1;
    const previews: (TilePreview | null)[] = this.armed >= 0 ? previewsFor(s, this.armed) : [];
    const canPay = this.armed >= 0 && canAfford(s, this.armed);
    this.marks = { armed: this.armed, previews, best: bestTile(previews), selected: this.selected, moving: this.moving, canPay };
  }

  /** The first tap on Mine: a ghost hand taps it until the player does, or Skip. Never again after that. */
  private updateTeach(dt: number): void {
    if (this.teach.progress.taught) {
      this.teach.root.visible = false;
      return;
    }
    if (this.state.taps > 0) {
      this.teach.markTaught();
      return;
    }
    if (this.mode !== "ready" && this.mode !== "playing") {
      this.teach.root.visible = false;
      return;
    }
    const at = { x: ACTION_A.x + ACTION_A.w / 2, y: ACTION_A.y + ACTION_A.h / 2 };
    const cur = this.teach.progress.step;
    if (!this.teach.active || !cur || cur.kind !== "tap" || cur.at.x !== at.x || cur.at.y !== at.y) this.teach.start([{ kind: "tap", at }]);
    this.teach.root.visible = true;
    this.teach.update(dt);
  }

  private mineTap(x: number, y: number): void {
    const got = tap(this.state);
    this.sfx("tap", "click", 0.4);
    this.view.popAt(x, y, got > 0 ? `+${formatNumber(got)}` : "Mined out!");
    if (got > 0) this.fx.burst(x, y, { count: 6, colors: ORE_COLORS, speed: [70, 230], spread: Math.PI * 1.1, angle: -Math.PI / 2, life: [0.25, 0.5], size: [2.5, 5], gravity: 520 });
    this.shake.add(0.2);
  }

  private onEventStart(ev: ColonyEvent): void {
    this.audio.play(ev.kind === "glint" ? "coin" : "win", { volume: 0.4 });
    this.shake.add(0.25);
  }

  /** Awards any achievement now earned, with a toast; many at once (an older save) are summed up. */
  private checkAchievements(): void {
    if (this.mode === "title" || this.mode === "busy") return;
    const fresh = awardNew(this.state);
    if (fresh.length === 0) return;
    if (this.mode === "playing" || this.mode === "ready") {
      this.celebrate(fresh.length === 1 ? `Achievement: ${fresh[0]!.name}` : `${fresh.length} achievements unlocked`, 0.3, 16);
      this.audio.play("coin");
    }
    this.save();
  }

  // --- upgrades and achievements screen ---------------------------------

  private openUpgrades(): void {
    this.mode = "upgrades";
    this.upg.visible = true;
    this.upgTab = 0;
  }

  private closeUpgrades(): void {
    this.upg.visible = false;
    this.mode = "playing";
  }

  private handleUpgradesClick(p: { x: number; y: number }): void {
    for (let i = 0; i < this.tabRects.length; i++) {
      if (inside(p, this.tabRects[i]!)) {
        this.upgTab = i;
        return;
      }
    }
    if (this.upgTab === 1) {
      for (let t = 0; t < DOCTRINES.length; t++) {
        for (let o = 0; o < DOCTRINES[t]!.options.length; o++) {
          if (!inside(p, this.doctrineRects[t]![o]!)) continue;
          if (chooseDoctrine(this.state, t, o)) {
            this.sfx("buy", "click", 0.6);
            this.save();
          } else this.sfx("nobuy", "lose", 0.5);
          return;
        }
      }
      return;
    }
    if (this.upgTab !== 0) return;
    for (let i = 0; i < this.upgRects.length; i++) {
      if (!inside(p, this.upgRects[i]!)) continue;
      if (buyUpgrade(this.state, i)) {
        this.sfx("buy", "click", 0.6);
        this.save();
      } else if (!upgradeBought(this.state, i)) this.sfx("nobuy", "lose", 0.5);
      return;
    }
  }

  private drawUpgrades(): void {
    const s = this.state;
    const g = this.upgGfx.clear();
    g.rect(0, 0, 1280, 720).fill(C.bg);
    setText(this.upgMetal, `Metal ${formatNumber(s.metal)}  ·  +${formatNumber(metalPerSecond(s))}/s`);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
    // Tabs.
    this.tabRects.forEach((r, i) => {
      const on = i === this.upgTab;
      inkRect(g, theme, r.x, r.y, r.w, r.h, theme.shape.radius, on ? C.primary : C.surface, { hatch: on ? 12 : 0 });
      const label = this.tabTexts[i]!;
      label.style.fill = on ? C.onPrimary : C.text;
      label.alpha = on ? 1 : 0.8;
    });
    // Flat upgrades.
    UPGRADES.forEach((u, i) => {
      const r = this.upgRects[i]!;
      const t = this.upgRows[i]!;
      const show = this.upgTab === 0;
      t.name.visible = t.desc.visible = t.cost.visible = show;
      if (!show) return;
      const bought = upgradeBought(s, i);
      const ok = canAffordUpgrade(s, i);
      inkRect(g, theme, r.x, r.y, r.w, r.h, PANEL_R, bought ? FILL_DONE : ok ? FILL_OK : FILL_NO);
      if (ok) inkRect(g, theme, r.x, r.y, r.w, r.h, PANEL_R, C.accent, { wash: 0, width: 3 + pulse * 2 });
      setText(t.name, u.name);
      setText(t.desc, u.desc);
      setText(t.cost, bought ? "Bought" : `${formatNumber(u.cost)} metal`);
      t.name.alpha = t.desc.alpha = t.cost.alpha = bought || ok ? 1 : 0.6;
    });
    // Doctrine: three tiers of three exclusive options.
    DOCTRINES.forEach((tier, ti) => {
      const th = this.tierTexts[ti]!;
      th.visible = this.upgTab === 1;
      const picked = s.doctrine[ti] ?? -1;
      setText(th, `${tier.name}  ·  ${picked >= 0 ? "chosen" : `${formatNumber(tier.cost)} metal, pick one`}${ti === 0 ? "  ·  resets every launch" : ""}`);
      tier.options.forEach((o, oi) => {
        const t = this.doctrineTexts[ti]![oi]!;
        t.name.visible = t.desc.visible = this.upgTab === 1;
        if (this.upgTab !== 1) return;
        const r = this.doctrineRects[ti]![oi]!;
        const chosen = picked === oi;
        const closed = picked >= 0 && !chosen;
        const ok = canChooseDoctrine(s, ti, oi);
        inkRect(g, theme, r.x, r.y, r.w, r.h, PANEL_R, chosen ? FILL_DONE : ok ? FILL_OK : FILL_NO);
        if (ok) inkRect(g, theme, r.x, r.y, r.w, r.h, PANEL_R, C.accent, { wash: 0, width: 3 + pulse * 2 });
        setText(t.name, chosen ? `✓ ${o.name}` : o.name);
        setText(t.desc, o.desc);
        t.name.position.y = r.y + 8;
        t.desc.position.y = r.y + 46;
        t.name.alpha = t.desc.alpha = closed ? 0.35 : ok || chosen ? 1 : 0.6;
      });
    });
    // Achievements.
    const earned = s.achievements.length;
    this.awardTitle.visible = this.upgTab === 2;
    setText(this.awardTitle, `Achievements ${earned}/${ACHIEVEMENTS.length}`);
    ACHIEVEMENTS.forEach((a, i) => {
      const done = s.achievements.includes(a.id);
      const t = this.awardTexts[i]!;
      t.visible = this.upgTab === 2;
      setText(t, `${done ? "✓" : "·"} ${a.name}\n   ${a.desc}`);
      t.alpha = done ? 1 : 0.5;
      t.style.fill = done ? C.positive : C.text;
    });
  }

  /** A burst of confetti over the board, a shake and a toast line. */
  private celebrate(text: string, trauma: number, count: number): void {
    this.fx.burst(BOARD_AREA.x + BOARD_AREA.w / 2, BOARD_AREA.y + BOARD_AREA.h * 0.3, { count, colors: CONFETTI_COLORS, speed: [160, 460], life: [0.5, 1], size: [3, 7], gravity: 500 });
    this.shake.add(trauma);
    this.goalToast.text = text;
    this.toastLife = 1.6;
  }

  /** Celebrate when the current goal moves forward. Going back (after a launch) is silent. */
  private checkGoals(): void {
    const now = currentGoal(this.state);
    if (now > this.goalSeen && (this.mode === "playing" || this.mode === "ready")) {
      const done = GOALS[now - 1]!;
      this.celebrate(`Goal reached: ${done.label}`, 0.4, 20);
      this.audio.play("coin");
    }
    this.goalSeen = now;
  }

  private save(): void {
    this.saveTimer = 0;
    saveColony(this.game.storage, this.state, Date.now());
  }

  // --- screens -----------------------------------------------------------

  private showTitle(): void {
    this.mode = "title";
    this.showOverlay("Pebble Colony", "Tap a rock. Watch a colony light up on it.\nLaunch it to a bigger one.", "");
    this.setButtons(this.sdkReady ? "Play" : "Loading…", null);
    this.buttonA.setEnabled(this.sdkReady);
  }

  private showWelcome(): void {
    const away = this.away!;
    this.mode = "welcome";
    this.showOverlay(
      "Welcome back!",
      `While you were away (${formatDuration(away.seconds)})\nyour colony mined +${formatNumber(away.gained)} ore`,
      "",
    );
    // Rewarded is optional: on itch.io (no ads) the double is simply free.
    this.buttonA.setEnabled(true);
    this.setButtons("Collect", "Double it");
    this.buttonB.setVideoIcon(this.portal.hasAds);
  }

  private showReady(text: string): void {
    this.mode = "ready";
    this.overlay.visible = false;
    this.hint.text = text;
    this.hint.visible = true;
  }

  private showOverlay(title: string, body: string, prompt: string): void {
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    this.overlayPrompt.text = prompt;
    this.end.hide();
    this.rocket.visible = false;
    this.setButtons(null, null);
    this.overlay.visible = true;
    this.hint.visible = false;
  }

  private setButtons(a: string | null, b: string | null): void {
    this.buttonA.root.visible = a !== null;
    this.buttonB.root.visible = b !== null;
    if (a !== null) {
      this.buttonALabel = a;
      this.buttonA.setText(a);
    }
    if (b !== null) {
      this.buttonBLabel = b;
      this.buttonB.setText(b);
    }
  }

  // --- HUD --------------------------------------------------------------

  private buildHud(): void {
    this.oreText.position.set(40, 20);
    this.rateText.position.set(42, 82);
    this.rockText.position.set(24, 668);
    this.hint.anchor.set(0.5);
    this.hint.position.set(BOARD_AREA.x + BOARD_AREA.w / 2, 176);

    const r = this.pauseRect;
    const k = r.w / 56;
    this.pauseButton
      .roundRect(r.x, r.y, r.w, r.h, 12 * k)
      .fill({ color: "#000000", alpha: 0.3 })
      .rect(r.x + 18 * k, r.y + 15 * k, 7 * k, 26 * k)
      .rect(r.x + 31 * k, r.y + 15 * k, 7 * k, 26 * k)
      .fill(C.text);

    this.goalToast.anchor.set(0.5);
    this.goalToast.position.set(BOARD_AREA.x + BOARD_AREA.w / 2, 150);
    this.goalToast.visible = false;
    this.goalTexts.forEach((t, i) => {
      t.anchor.set(0, 0.5);
      t.position.set(GOAL_CHIP.x + i * (GOAL_CHIP.w + GOAL_CHIP.gap) + 22, GOAL_CHIP.y + GOAL_CHIP.h / 2 - 4);
    });
    this.metalText.position.set(42, 114);
    this.eventText.anchor.set(0.5);
    this.eventText.position.set(BOARD_AREA.x + BOARD_AREA.w / 2, 160);
    const ur = this.upgradesRect;
    this.upgradesBtn.place(ur.x + ur.w / 2, ur.y + ur.h / 2);
    this.upgradesBtnHot.place(ur.x + ur.w / 2, ur.y + ur.h / 2);
    this.hud.addChild(this.shop, this.goalGfx, ...this.goalTexts, this.rockBar, this.oreText, this.rateText, this.metalText, this.rockText, this.pauseButton, this.hint, this.goalToast, this.eventText, this.upgradesBtn.root, this.upgradesBtnHot.root, this.teach.root);

    // Upgrades and achievements screen (hidden until opened; above the HUD, below the mute button).
    this.upgTitle.visible = false;
    this.upgMetal.anchor.set(1, 0.5);
    this.upgMetal.position.set(1056, 68);
    this.awardTitle.position.set(40, 124);
    this.tabTexts.forEach((t, i) => {
      t.anchor.set(0.5);
      t.position.set(this.tabRects[i]!.x + this.tabRects[i]!.w / 2, this.tabRects[i]!.y + this.tabRects[i]!.h / 2);
    });
    this.upgBackBtn.place(this.upgBack.x + this.upgBack.w / 2, this.upgBack.y + this.upgBack.h / 2);
    this.upg.addChild(this.upgGfx, this.upgTitle, this.upgMetal, this.awardTitle, ...this.tabTexts);
    this.upgRows.forEach((t, i) => {
      const r = this.upgRects[i]!;
      t.name.position.set(r.x + 22, r.y + 10);
      t.desc.position.set(r.x + 22, r.y + 52);
      t.cost.anchor.set(1, 0.5);
      t.cost.position.set(r.x + r.w - 22, r.y + r.h / 2);
      this.upg.addChild(t.name, t.desc, t.cost);
    });
    this.awardTexts.forEach((t, i) => {
      // Two columns of six.
      t.position.set(40 + Math.floor(i / 6) * 610, 168 + (i % 6) * 74);
      this.upg.addChild(t);
    });
    this.tierTexts.forEach((t, ti) => {
      t.position.set(40, 124 + ti * 160);
      t.visible = false;
      this.upg.addChild(t);
    });
    this.doctrineTexts.forEach((row, ti) =>
      row.forEach((t, oi) => {
        const r = this.doctrineRects[ti]![oi]!;
        // Three description lines (26 px each) have to end inside the card: the longest wrap to three.
        t.name.position.set(r.x + 22, r.y + 4);
        t.desc.position.set(r.x + 22, r.y + 40);
        this.upg.addChild(t.name, t.desc);
      }),
    );
    this.upg.addChild(this.upgBackBtn.root);
    this.upg.visible = false;
    // Mute is added to the scene root (above the overlay) in the constructor; 12 px gap from pause.
    this.mute.place(this.pauseRect.x - BUTTON - 12, this.pauseRect.y);
    // The first-tap demo points at Mine; Skip sits on the empty board, clear of the hand.
    this.teach.placeSkip(290, 604, 108);
    for (let i = 0; i < BUILDINGS.length; i++) {
      const name = new Text({ text: "", style: displayStyle(theme, 31) });
      const info = new Text({ text: "", style: bodyStyle(theme, 31, { fill: C.textMuted }) });
      const cost = new Text({ text: "", style: displayStyle(theme, 34, { fill: M.gold! }) });
      cost.anchor.set(1, 0.5);
      const r = shopRect(i);
      name.position.set(r.x + 22, r.y + 8);
      info.position.set(r.x + 22, r.y + 46);
      cost.position.set(r.x + r.w - SHOP.markW - 24, r.y + 24);
      const mark = this.markTexts[i]!;
      mark.anchor.set(0.5);
      mark.position.set(markRect(i).x + markRect(i).w / 2, markRect(i).y + markRect(i).h / 2);
      this.hud.addChild(name, info, cost, mark);
      this.shopTexts.push({ name, info, cost });
    }
    this.actionTexts.forEach((t, i) => {
      t.anchor.set(0.5);
      const a = i === 0 ? ACTION_A : ACTION_B;
      t.position.set(a.x + a.w / 2, a.y + a.h / 2);
      this.hud.addChild(t);
    });
    this.launchText.anchor.set(0.5);
    this.launchText.position.set(this.launchRect.x + this.launchRect.w / 2, this.launchRect.y + 34);
    this.launchSub.anchor.set(0.5);
    this.launchSub.position.set(this.launchRect.x + this.launchRect.w / 2, this.launchRect.y + 72);
    this.hud.addChild(this.launchText, this.launchSub);
    // The upgrades screen goes last so it covers the shop texts.
    this.hud.addChild(this.upg);

    this.overlayDim.rect(0, 0, 1280, 720).fill({ color: C.overlay, alpha: 0.75 });
    for (const t of [this.overlayTitle, this.overlayBody, this.overlayPrompt]) t.anchor.set(0.5);
    this.overlayTitle.position.set(640, 170);
    this.overlayBody.position.set(640, 330);
    this.overlayPrompt.position.set(640, 640);
    this.overlay.addChild(this.overlayDim, this.rocket, this.overlayTitle, this.overlayBody, this.overlayPrompt, this.buttonA.root, this.buttonB.root, this.end.root);
    this.overlay.visible = false;
  }

  /** Top strip: the current goal (with a progress fill) and the next two. */
  private drawGoals(): void {
    const g = this.goalGfx.clear();
    const goals = visibleGoals(this.state);
    const c = GOAL_CHIP;
    this.goalTexts.forEach((text, i) => {
      const v = goals[i];
      text.visible = v !== undefined;
      if (!v) return;
      const x = c.x + i * (c.w + c.gap);
      const current = i === 0;
      inkRect(g, theme, x, c.y, c.w, c.h, PANEL_R, current ? FILL_OK : FILL_NO);
      if (current) {
        g.roundRect(x + 22, c.y + c.h - 18, c.w - 44, 8, 4).fill({ color: "#000000", alpha: 0.4 });
        g.roundRect(x + 22, c.y + c.h - 18, Math.max(8, (c.w - 44) * v.progress), 8, 4).fill(M.gold!);
        inkRect(g, theme, x, c.y, c.w, c.h, PANEL_R, C.accent, { wash: 0, width: 2.5 });
      }
      setText(text, v.goal.label);
      // A long label shrinks a little rather than spilling out of its chip.
      text.scale.set(1);
      text.scale.set(Math.min(1, (c.w - 44) / text.width));
      text.alpha = current ? 1 : 0.5;
    });
  }

  /** One line of advice above the board, from what is picked and how far the colony has got. */
  private coachLine(): string {
    const s = this.state;
    if (this.moving >= 0) return `Tap an empty tile to move it (fee ${formatNumber(moveCostAt(s, this.moving))})`;
    if (this.armed >= 0) {
      const p = this.marks.previews;
      const best = this.marks.best;
      return best >= 0 && p[best] ? `${BUILDINGS[this.armed]!.name}: ${fullRule(this.armed)}` : `${BUILDINGS[this.armed]!.name}: ${fullRule(this.armed)}`;
    }
    if (this.selected >= 0) return explainTile(s, this.selected);
    const owned = machinesOwned(s);
    if (owned === 0) return canAfford(s, 0) ? "Tap Drone, then a tile" : "Tap Mine to dig some ore";
    if (owned < 5) return "Pick a machine, then a tile: gold diamonds make x2";
    return "";
  }

  private updateHud(): void {
    const s = this.state;
    setText(this.oreText, `${formatNumber(s.ore)} ore`);
    const bonus = s.launches > 0 ? `  ·  launch bonus x${launchMultiplier(s.launches)}` : "";
    setText(this.rateText, `+${formatNumber(ratePerSecond(s))}/s${bonus}`);

    const frac = Math.min(1, s.mined / rockCapacity(s));
    const bw = 640;
    const bx = 24;
    this.rockBar
      .clear()
      .roundRect(bx, 650, bw, 12, 6)
      .fill({ color: "#000000", alpha: 0.4 })
      .roundRect(bx, 650, Math.max(12, bw * frac), 12, 6)
      .fill(M.gold!);
    // Progress line toward the first launch: percent mined (with a decimal while small) and a time left at the current rate.
    const rate = ratePerSecond(s);
    // No estimate while it is absurd (a rate of a few ore per second against a rock of billions).
    const eta = rate > 0 && rockLeft(s) > 0 && rockLeft(s) / rate < 100 * 3600 ? `  ·  about ${formatDuration(rockLeft(s) / rate)} to launch` : "";
    setText(this.rockText, canLaunch(s) ? "Rock mined out: launch!" : `Rock ${formatPercent(frac)} mined${eta}`);

    // Metal (shown once there is any), the running event and the Upgrades button with a badge when something is affordable.
    setText(this.metalText, s.metalTotal > 0 || (s.counts[BUILDINGS.findIndex((b) => b.id === "smelter")] ?? 0) > 0 ? `Metal ${formatNumber(s.metal)}  ·  +${formatNumber(metalPerSecond(s))}/s` : "");
    const ev = s.event;
    const evLabel = !ev ? "" : ev.kind === "glint" ? "Ore glint! Tap the glow" : `Meteor shower! Taps pay more · ${Math.ceil(ev.left)}s`;
    // The line above the board: the running event, or else a hint about what is picked.
    setText(this.eventText, this.mode === "playing" || this.mode === "ready" ? evLabel || this.coachLine() : "");
    this.eventText.scale.set(1);
    this.eventText.scale.set(Math.min(1, (BOARD_AREA.w - 8) / Math.max(1, this.eventText.width)));
    this.eventText.style.fill = ev?.kind === "glint" ? M.gold! : ev?.kind === "meteors" ? M.fire! : C.text;
    const upgAffordable = UPGRADES.some((_, i) => canAffordUpgrade(s, i)) || DOCTRINES.some((t, ti) => t.options.some((_, oi) => canChooseDoctrine(s, ti, oi)));
    const showUpg = this.mode === "playing" || this.mode === "ready";
    this.upgradesBtn.root.visible = showUpg && !upgAffordable;
    this.upgradesBtnHot.root.visible = showUpg && upgAffordable;
    if (this.mode === "upgrades") this.drawUpgrades();

    this.drawGoals();

    const g = this.shop.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
    BUILDINGS.forEach((b, i) => {
      const r = shopRect(i);
      const ok = canAfford(s, i);
      const owned = s.counts[i] ?? 0;
      inkRect(g, theme, r.x, r.y, r.w, r.h, PANEL_R, ok ? FILL_OK : FILL_NO);
      if (this.armed === i) inkRect(g, theme, r.x - 3, r.y - 3, r.w + 6, r.h + 6, PANEL_R, C.accent, { wash: 0, width: 5 });
      else if (ok && machinesOwned(s) === 0) inkRect(g, theme, r.x, r.y, r.w, r.h, PANEL_R, C.accent, { wash: 0, width: 3 + pulse * 3 });
      const t = this.shopTexts[i]!;
      setText(t.name, `${b.name}  ×${owned}  Mk${(s.mk[i] ?? 0) + 1}`);
      setText(t.info, shortRule(i));
      t.info.scale.set(1);
      t.info.scale.set(Math.min(1, (SHOP.w - SHOP.markW - 40) / Math.max(1, t.info.width)));
      setText(t.cost, formatNumber(costOf(s, i)));
      t.name.alpha = t.info.alpha = t.cost.alpha = ok || this.armed === i ? 1 : 0.55;
      // The Mark button: every machine of this kind makes more.
      const mr = markRect(i);
      const mc = markCost(s, i);
      const mok = mc !== null && s.ore >= mc;
      inkRect(g, theme, mr.x, mr.y, mr.w, mr.h, PANEL_R, mok ? C.primary : FILL_NO);
      if (mok) inkRect(g, theme, mr.x, mr.y, mr.w, mr.h, PANEL_R, C.accent, { wash: 0, width: 3 });
      const mt = this.markTexts[i]!;
      setText(mt, mc === null ? "Mk max" : `Mk${(s.mk[i] ?? 0) + 2}\n${formatNumber(mc)}`);
      mt.style.fill = mok ? C.onPrimary : C.text;
      mt.alpha = mok ? 1 : 0.6;
    });
    // Mine and Undo, or (a machine selected) Sell and Move.
    const sel = this.selected;
    const selKind = sel >= 0 ? (s.grid[sel] ?? -1) : -1;
    const labels = selKind >= 0 ? [`Sell +${formatNumber(refundAt(s, sel))}`, `Move -${formatNumber(moveCostAt(s, sel))}`] : ["Mine", canUndo(s) ? "Undo" : "Undo"];
    const enabled = selKind >= 0 ? [true, s.ore >= moveCostAt(s, sel)] : [true, canUndo(s)];
    [ACTION_A, ACTION_B].forEach((a, i) => {
      inkRect(g, theme, a.x, a.y, a.w, a.h, PANEL_R, enabled[i] ? (i === 0 && selKind < 0 ? C.primary : FILL_OK) : FILL_NO);
      const at = this.actionTexts[i]!;
      setText(at, labels[i]!);
      at.style.fill = enabled[i] && i === 0 && selKind < 0 ? C.onPrimary : C.text;
      at.alpha = enabled[i] ? 1 : 0.5;
    });

    const lr = this.launchRect;
    const ready = canLaunch(s);
    inkRect(g, theme, lr.x, lr.y, lr.w, lr.h, PANEL_R, ready ? C.primary : FILL_NO, { hatch: ready ? 14 : 0 });
    if (ready) inkRect(g, theme, lr.x, lr.y, lr.w, lr.h, PANEL_R, C.accent, { wash: 0, width: 2 + pulse * 3 });
    this.launchText.style.fill = ready ? C.onPrimary : C.text;
    this.launchSub.style.fill = ready ? C.onPrimary : C.textMuted;
    setText(this.launchText, ready ? "Launch colony" : "Launch");
    setText(this.launchSub, ready ? `Bonus → x${launchMultiplier(s.launches + 1)}` : "Mine out the rock");
    this.launchText.alpha = ready ? 1 : 0.55;

    if (this.hint.visible) this.hint.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);
    if (this.overlay.visible) this.overlayPrompt.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);
    if (this.rocket.visible) drawRocket(this.rocket, 640, 545 - ((this.time * 40) % 40), Math.abs(Math.sin(this.time * 20)));
  }
}

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
