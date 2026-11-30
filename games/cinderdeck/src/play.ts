import {
  Button,
  EndPanel,
  MusicPlayer,
  MuteButton,
  Particles,
  PauseButton,
  type Meta,
  PauseMenu,
  Scene,
  Shake,
  TeachOverlay,
  bodyStyle,
  darken,
  displayFamily,
  displayStyle,
  drawHalftone,
  gameAudioHost,
  handPose,
  itchLinks,
  mix,
  openLink,
  shadowInk,
  themeCase,
  type AutoplayStep,
  type Game,
  type GameAudio,
  type TapTarget,
} from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { CARD_H, CARD_W, CardView, RAISE_SCALE } from "./card-view";
import { ACHIEVEMENTS, STAT, ashBalance, claimDaily, createMeta, decksUnlocked, heatUnlocked, nextVault, ownedCards, recordRun, shareDaily, titleLine, type RunResult } from "./meta";
import { CINDERDECK_MUSIC } from "./music";
import { clearRun, loadDailyLive, loadRun, saveDailyLive, saveRun } from "./run-save";
import { SFX } from "./sfx";
import { ENERGY, canPlay, incomingDamage, intentDamage, intentOf, livingEnemies, needsTarget, type EnemyState, type FightEvent } from "./sim/battle";
import { greedy } from "./sim/bots";
import { VAULT, cardDef, numbers, STARTER_DECKS, vaultCost, type CardInst, type DeckId } from "./sim/cards";
import { FIGHT_COUNT, MAX_HEAT, REST_AFTER, ZONE_NAMES, enemyDef, heatRules, zoneOf, type Intent } from "./sim/enemies";
import { act, beginEnemyTurn, enemyTurnStep, finishEnemyTurn, newRun, runScore, startFight, upgradable, type Action, type Run } from "./sim/run";
import { theme } from "./theme";

const T = theme.colors;
const S = theme.scale;
const M = theme.materials;
const H = 720;
const W = 1280;
/** Pixi particles take 0xRRGGBB numbers. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);
const setText = (t: Text, s: string): void => {
  if (t.text !== s) t.text = s;
};

/**
 * title     Play or Continue, Daily, Deck, Heat, Vault
 * fight     the player's turn, the enemy phase, then the result of the fight
 * reward    pick one of three cards or skip
 * rest      heal or upgrade a card
 * upgrade   pick the card to upgrade
 * paused    run frozen: the shared pause menu with Resume and Home
 * ready     the tap-to-play gate after an ad
 * downed    the player fell: revive once, or end the run
 * over      run summary
 * vault     cards and Ash progress, achievements
 */
type Mode = "title" | "fight" | "reward" | "rest" | "upgrade" | "paused" | "ready" | "downed" | "over" | "vault" | "busy";
type Turn = "player" | "enemy" | "result";

interface Settings {
  fast: boolean;
  calm: boolean;
  deck: DeckId;
  heat: number;
}

interface Floater {
  text: Text;
  x: number;
  y: number;
  life: number;
}

interface Flier {
  view: CardView;
  t: number;
  dur: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

const ENEMY_Y = 225;
const ENEMY_STEP = 235;
/** Left column: the player's HP, block and energy sit beside the enemies, so the band above the hand stays clear. */
const HP_Y = 140;
const BLOCK_Y = 218;
const ENERGY_Y = 268;
const PIPS_Y = 316;
const COL_X = 28;
/** Right column under pause and mute: Skip (first fight only), End Turn, the piles. */
const END_Y = 262;
const PILES_Y = 324;
const HAND_BOTTOM = 704;
const DRAW_PILE = { x: 90, y: 700 };

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private turn: Turn = "player";
  private modeTime = 0;
  private time = 0;
  private sdkReady = false;
  private run: Run | null = null;
  private saved: Run | null = null;
  private settings: Settings;
  private result: RunResult | null = null;
  private raised = -1;
  private target = 0;
  private timer = 0;
  private fastForward = false;
  private attacksThisTurn = 0;
  private hurtFlash = 0;
  private bannerTime = 0;
  private pauseKind: "menu" | "ready" = "menu";
  private pauseFrom: Mode = "fight";
  private pageNo = 0;
  private vaultPage: "vault" | "wins" = "vault";
  private botOn = false;
  private toastTime = 0;
  private liveNote = "";

  private readonly meta: Meta;
  private readonly mute: MuteButton;
  private readonly pauseButton = new PauseButton(T.text);
  private readonly teach: TeachOverlay;
  private readonly coachG = new Graphics();
  private readonly coachText = new Text({ text: "", style: displayStyle(theme, 34, { fill: T.text, align: "center", wordWrap: true, wordWrapWidth: 640 }) });
  private readonly music: MusicPlayer;
  private readonly breaks: RunBreaks;
  private readonly end = new EndPanel(theme);
  private readonly shake = new Shake(10, 0, 2.5);
  private readonly particles = new Particles(200);
  private readonly world = new Container();
  private readonly g = new Graphics();
  /** Static poster ground (halftone and the ember sun), redrawn only when the layout changes. */
  private readonly ground = new Graphics();
  private readonly ent = new Graphics();
  private readonly enemyTexts: Array<{ name: Text; hp: Text; intent: Text; status: Text }> = [];
  private readonly handLayer = new Container();
  private handViews: CardView[] = [];
  private viewPool: CardView[] = [];
  private readonly fliers: Flier[] = [];
  private readonly floaters: Floater[] = [];
  private readonly floatLayer = new Container();
  private readonly pickLayer = new Container();
  private readonly hud = new Container();
  private readonly hudG = new Graphics();
  private readonly fightText = new Text({ text: "", style: displayStyle(theme, 40, { fill: T.text, stroke: { color: T.ink, width: 5 } }) });
  private readonly ashText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, stroke: { color: T.ink, width: 4 } }) });
  private readonly hpText = new Text({ text: "", style: displayStyle(theme, 36, { fill: T.text, stroke: { color: T.ink, width: 4 } }) });
  private readonly blockText = new Text({ text: "", style: displayStyle(theme, 36, { fill: M.water ?? T.primary, stroke: { color: T.ink, width: 4 } }) });
  private readonly energyText = new Text({ text: "", style: displayStyle(theme, 36, { fill: T.accent, stroke: { color: T.ink, width: 4 } }) });
  private readonly pileText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, stroke: { color: T.ink, width: 4 } }) });
  private readonly bannerText = new Text({ text: "", style: displayStyle(theme, 56, { fill: T.danger, stroke: { color: T.ink, width: 6 } }) });
  private readonly detailText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.text, align: "center", stroke: { color: T.ink, width: 4 } }) });
  private readonly endTurnButton = new Button(theme, "End Turn", "primary", 240);
  private readonly pauseMenuHolder = new Container();
  private pauseMenu = new PauseMenu(theme, { w: W, h: H });
  private pauseMenuW = W;
  private readonly readyLayer = new Container();
  private readonly readyG = new Graphics();
  private readonly readyTitle = new Text({ text: "Ready?", style: displayStyle(theme, S.heading, { fill: T.accent, stroke: { color: T.ink, width: 6 } }) });
  private readonly readyHint = new Text({ text: "Tap to play", style: bodyStyle(theme, S.body, { align: "center", stroke: { color: T.ink, width: 4 } }) });

  // Screens other than the fight.
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, S.title, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly heading = new Text({ text: "", style: displayStyle(theme, S.heading, { fill: T.text, stroke: { color: T.ink, width: 5 } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 42, wordWrap: true, wordWrapWidth: 1100, stroke: { color: T.ink, width: 4 } }) });
  private readonly colA = new Text({ text: "", style: bodyStyle(theme, S.caption, { align: "left", lineHeight: 44, fill: T.text }) });
  private readonly colB = new Text({ text: "", style: bodyStyle(theme, S.caption, { align: "left", lineHeight: 44, fill: T.text }) });
  private readonly colC = new Text({ text: "", style: bodyStyle(theme, S.caption, { align: "left", lineHeight: 44, fill: T.text }) });
  private readonly toastText = new Text({ text: "", style: displayStyle(theme, S.button, { fill: T.accent, stroke: { color: T.ink, width: 5 } }) });
  private readonly playButton = new Button(theme, "Play", "primary", 320);
  private readonly dailyButton = new Button(theme, "Daily", "secondary", 320);
  private readonly deckButton = new Button(theme, "Deck", "secondary", 320);
  private readonly heatButton = new Button(theme, "Heat 0", "secondary", 320);
  private readonly vaultButton = new Button(theme, "Vault", "secondary", 320);
  private readonly fastButton = new Button(theme, "Fast: off", "secondary", 320);
  private readonly calmButton = new Button(theme, "Calm: off", "secondary", 320);
  private readonly newRunButton = new Button(theme, "New run", "primary", 300);
  private readonly dailyAgainButton = new Button(theme, "Daily", "secondary", 300);
  private readonly reviveButton = new Button(theme, "Revive", "primary", 420);
  private readonly giveUpButton = new Button(theme, "End run", "secondary", 300);
  private readonly shareButton = new Button(theme, "Share", "secondary", 300);
  private readonly homeButton = new Button(theme, "Home", "secondary", 300);
  private readonly skipButton = new Button(theme, "Skip", "secondary", 360);
  private readonly healButton = new Button(theme, "Heal", "primary", 360);
  private readonly upgradeButton = new Button(theme, "Upgrade a card", "secondary", 360);
  private readonly prevButton = new Button(theme, "Prev", "secondary", 200);
  private readonly nextButton = new Button(theme, "Next", "secondary", 200);
  private readonly backButton = new Button(theme, "Back", "secondary", 240);
  private readonly pageButton = new Button(theme, "Wins", "secondary", 300);
  private readonly allButtons: Button[];

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.teach = new TeachOverlay(game.storage, "first-fight", { color: T.text, textColor: T.text, panelColor: T.surface, fontFamily: displayFamily(theme), quietSkip: true });
    this.music = new MusicPlayer(gameAudioHost(audio));
    this.breaks = new RunBreaks(portal);
    this.meta = createMeta(game.storage);
    this.settings = this.loadSettings();
    this.allButtons = [this.playButton, this.dailyButton, this.deckButton, this.heatButton, this.vaultButton, this.fastButton, this.calmButton, this.newRunButton, this.dailyAgainButton, this.reviveButton, this.giveUpButton, this.shareButton, this.homeButton, this.skipButton, this.healButton, this.upgradeButton, this.prevButton, this.nextButton, this.backButton, this.pageButton];
    this.build();
  }

  // --- life cycle ----------------------------------------------------------

  private readonly onBlur = (): void => this.pauseRun();
  private readonly onVisibility = (): void => {
    if (document.hidden) this.pauseRun();
  };

  override enter(): void {
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.endLiveDaily();
    this.saved = loadRun(this.game.storage);
    // The daily reward is paid in Ash on the first visit of the day; it is shown on the title.
    const claim = claimDaily(this.meta);
    if (claim) this.liveNote = `Daily reward: +${claim.amount} Ash${claim.unlocked.length ? `  ·  Vault unlocked: ${claim.unlocked.map((id) => cardDef(id).name).join(", ")}` : ""}`;
    this.toTitle();
  }

  override exit(): void {
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.sdkReady = true;
    this.playButton.setEnabled(true);
    if (this.mode === "title") this.refreshTitle();
  }

  /** Dev only: the greedy bot plays, so a whole run can be watched. */
  enableBot(): void {
    this.botOn = true;
  }

  private loadSettings(): Settings {
    const raw = this.game.storage.get<Partial<Settings> | null>("settings", null) ?? {};
    return { fast: raw.fast === true, calm: raw.calm === true, deck: raw.deck === "ward" || raw.deck === "spark" ? raw.deck : "cinder", heat: Math.max(0, Math.min(MAX_HEAT, Math.floor(raw.heat ?? 0))) };
  }

  private saveSettings(): void {
    this.game.storage.set("settings", this.settings);
  }

  /** A daily run that was cut off by a reload ends with the score it had, so it cannot be rerolled. */
  private endLiveDaily(): void {
    const live = loadDailyLive(this.game.storage);
    if (!live) return;
    saveDailyLive(this.game.storage, null);
    const d = this.meta.daily();
    if (d.day === live.day && d.done) return;
    this.meta.submitDaily(live.score);
    this.liveNote = `Your last daily climb ended at ${live.fights} fights`;
  }

  // --- pause ---------------------------------------------------------------

  private pausable(): boolean {
    return this.mode === "fight" || this.mode === "reward" || this.mode === "rest" || this.mode === "upgrade";
  }

  private pauseRun(): void {
    if (!this.pausable()) return;
    this.pauseFrom = this.mode;
    this.mode = "paused";
    this.pauseKind = "menu";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.music.stop(0.3);
    this.pauseMenu.show(this.run ? `Fight ${this.run.fightNo} of ${FIGHT_COUNT}` : "");
    this.layout();
  }

  private resumeRun(): void {
    this.mode = this.pauseFrom;
    this.modeTime = 0;
    this.pauseMenu.hide();
    this.readyLayer.visible = false;
    this.portal.gameplayStart();
    this.startMusic();
  }

  private startMusic(): void {
    const f = this.run?.fight;
    const low = f ? 1 - f.hp / f.maxHp : 0;
    this.music.play(CINDERDECK_MUSIC, { energy: 0.25 + 0.5 * low });
  }

  /** Pause menu Home: abandon the run (Ash for the fights won is kept) and go to the title. */
  private abandon(): void {
    const run = this.run;
    this.pauseMenu.hide();
    if (run && run.phase !== "over" && run.stats.fightsWon > 0) {
      run.phase = "over";
      run.won = false;
      this.finishRun(run, false);
    }
    clearRun(this.game.storage);
    saveDailyLive(this.game.storage, null);
    this.run = null;
    this.saved = null;
    this.toTitle();
  }

  // --- frame ---------------------------------------------------------------

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [];
    if (this.mode === "fight" && this.run?.fight) {
      this.handViews.forEach((v) => out.push({ ...v.targetRect(), label: "card" }));
      livingEnemies(this.run.fight).forEach((e) => out.push({ ...this.enemyRect(e.uid), label: "enemy" }));
    }
    if (this.mode === "reward") this.pickViews().forEach((v) => out.push({ ...v.targetRect(), label: "card" }));
    return out;
  }

  update(dt: number): void {
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    let tap = input.pointerPressed;

    if (tap && this.mute.contains(p)) {
      this.mute.toggle();
      tap = false;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    if (tap && this.mode === "fight" && this.teach.skipContains(p)) {
      this.teach.skip();
      tap = false;
    }
    if (tap && this.pausable() && this.mode !== "upgrade" && this.pauseButton.contains(p)) {
      this.pauseRun();
      tap = false;
    }

    switch (this.mode) {
      case "title":
        if (tap) this.tapTitle(p);
        break;
      case "fight":
        if (this.game.blocked || input.wasPressed("KeyP")) this.pauseRun();
        else this.updateFight(dt, p, tap);
        break;
      case "reward":
        if (this.game.blocked || input.wasPressed("KeyP")) this.pauseRun();
        else if (tap && this.modeTime > 0.25) this.tapReward(p);
        break;
      case "rest":
        if (this.game.blocked || input.wasPressed("KeyP")) this.pauseRun();
        else if (tap && this.modeTime > 0.2) this.tapRest(p);
        break;
      case "upgrade":
        if (tap && this.modeTime > 0.2) this.tapUpgrade(p);
        break;
      case "paused":
        if (this.game.blocked || document.hidden || this.modeTime <= 0.3) break;
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resumeRun();
        else if (input.pointerPressed) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resumeRun();
          else if (choice === "home") this.abandon();
        }
        break;
      case "ready":
        if (tap && this.modeTime > 0.3 && !this.game.blocked) {
          this.mode = "fight";
          this.readyLayer.visible = false;
          this.portal.gameplayStart();
          this.startMusic();
        }
        break;
      case "downed":
        if (tap && this.modeTime > 0.5) this.tapDowned(p);
        break;
      case "over":
        if (tap && this.modeTime > 0.6) this.tapOver(p);
        break;
      case "vault":
        if (tap) this.tapVault(p);
        break;
    }

    this.teach.root.visible = this.teach.active && this.mode === "fight" && this.turn === "player" && !this.game.blocked;
    if (this.teach.root.visible) {
      this.teach.update(dt);
      this.drawCoach();
    }

    this.tickEffects(dt);
    this.draw();
  }

  override resize(): void {
    this.layout();
  }

  // --- title ---------------------------------------------------------------

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.music.stop(1);
    this.world.visible = false;
    this.hud.visible = false;
    this.pauseMenu.hide();
    this.readyLayer.visible = false;
    this.end.hide();
    this.clearPick();
    this.overlay.visible = true;
    this.refreshTitle();
  }

  private refreshTitle(): void {
    const decks = decksUnlocked(this.meta);
    if (!decks.includes(this.settings.deck)) this.settings.deck = "cinder";
    this.settings.heat = Math.min(this.settings.heat, heatUnlocked(this.meta));
    const deck = STARTER_DECKS.find((d) => d.id === this.settings.deck)!;
    this.title.text = themeCase(theme, "Cinderdeck");
    const best = this.meta.stat(STAT.bestFight);
    const lines = [titleLine(this.meta), best > 0 ? `Best: fight ${best} of ${FIGHT_COUNT}  ·  ${this.meta.stat(STAT.wins)} wins` : "Climb the Ashen Tower: 12 fights, one card after each."];
    if (this.liveNote) lines.push(this.liveNote);
    if (!this.game.storage.persistent) lines.push("Progress can't be saved in this browser");
    this.body.text = lines.join("\n");
    this.playButton.setText(this.saved ? "Continue" : "Play");
    this.playButton.setEnabled(this.sdkReady);
    const d = this.meta.daily();
    this.dailyButton.setText(d.done ? "Daily: done" : "Daily");
    this.deckButton.setText(`Deck: ${deck.name}`);
    this.heatButton.setText(`Heat ${this.settings.heat}`);
    this.fastButton.setText(`Fast: ${this.settings.fast ? "on" : "off"}`);
    this.calmButton.setText(`Calm: ${this.settings.calm ? "on" : "off"}`);
    this.showButtons([this.playButton, this.dailyButton, this.deckButton, this.heatButton, this.vaultButton, this.fastButton, this.calmButton]);
    this.setOverlayText({ title: true, body: true });
    this.layout();
  }

  private tapTitle(p: { x: number; y: number }): void {
    if (this.playButton.contains(p) && this.sdkReady) void this.startPlay();
    else if (this.dailyButton.contains(p)) {
      void this.startPlay(true);
    } else if (this.deckButton.contains(p)) {
      const decks = decksUnlocked(this.meta);
      this.settings.deck = decks[(decks.indexOf(this.settings.deck) + 1) % decks.length]!;
      this.saveSettings();
      this.refreshTitle();
    } else if (this.heatButton.contains(p)) {
      this.settings.heat = (this.settings.heat + 1) % (heatUnlocked(this.meta) + 1);
      this.saveSettings();
      this.refreshTitle();
    } else if (this.vaultButton.contains(p)) this.toVault();
    else if (this.fastButton.contains(p)) {
      this.settings.fast = !this.settings.fast;
      this.saveSettings();
      this.refreshTitle();
    } else if (this.calmButton.contains(p)) {
      this.settings.calm = !this.settings.calm;
      this.saveSettings();
      this.refreshTitle();
    }
  }

  // --- starting and ending a run -------------------------------------------

  private async startPlay(daily = false): Promise<void> {
    if (!daily && this.saved) {
      this.run = this.saved;
      this.saved = null;
      this.enterRun(this.run);
      return;
    }
    this.mode = "busy";
    const adRan = await this.breaks.beforeNextRun();
    const d = this.meta.daily();
    const seed = daily ? d.seed : (Math.random() * 4294967295) >>> 0;
    this.run = newRun({
      seed,
      deckId: daily ? "cinder" : this.settings.deck,
      heat: daily ? 0 : this.settings.heat,
      daily,
      owned: ownedCards(this.meta),
    });
    this.persist();
    this.enterRun(this.run);
    if (adRan) this.holdForTap();
  }

  /** After an ad: the fight is set up but frozen until a deliberate tap. */
  private holdForTap(): void {
    this.mode = "ready";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.music.stop(0.3);
    this.readyLayer.visible = true;
    this.layout();
  }

  private enterRun(run: Run): void {
    this.liveNote = "";
    this.overlay.visible = false;
    this.end.hide();
    this.world.visible = true;
    this.hud.visible = true;
    this.pauseMenu.hide();
    this.clearPick();
    this.portal.gameplayStart();
    this.startMusic();
    if (run.phase === "reward") this.showReward();
    else if (run.phase === "rest") this.showRest();
    else this.beginFight();
  }

  private persist(): void {
    if (this.run) saveRun(this.game.storage, this.run);
  }

  private beginFight(): void {
    const run = this.run!;
    if (!run.fight || run.fight.fightNo !== run.fightNo || run.fight.over) startFight(run);
    this.mode = "fight";
    this.turn = "player";
    this.modeTime = 0;
    this.raised = -1;
    this.target = 0;
    this.attacksThisTurn = 0;
    this.clearPick();
    this.releaseHand();
    this.overlay.visible = false;
    this.world.visible = true;
    this.hud.visible = true;
    this.syncHand(true);
    this.startMusic();
    this.persist();
    if (run.fightNo === REST_AFTER[0] || run.fightNo === 12) this.banner(run.fightNo === 12 ? "The Ashen Warden" : "Elite");
    // Fight 1 of a new save: the coach (see `coach`) names the one next action at each moment and points at it. The
    // overlay holds the Skip button and the "taught" flag; its own ghost hand is parked off screen.
    if (run.fightNo === 1 && !this.teach.progress.taught && !this.botOn) {
      this.teach.start([{ kind: "tap", at: { x: -2000, y: -2000 } }]);
    } else if (!this.teach.progress.taught && run.fightNo > 1) this.teach.markTaught();
  }

  /**
   * The one thing to do next, for fight 1 of a new save: a sentence and where to tap. It follows the state of the
   * fight, so it still makes sense if the player does things in another order.
   */
  private coach(): { text: string; at: { x: number; y: number } } | null {
    const f = this.run?.fight;
    if (!f || this.mode !== "fight" || this.turn !== "player") return null;
    const centre = (r: { x: number; y: number; w: number; h: number }): { x: number; y: number } => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    const alive = livingEnemies(f);
    const playable = f.hand.map((_, i) => i).filter((i) => canPlay(f, i));
    if (playable.length === 0 && this.raised < 0) return { text: "Out of energy. Tap End Turn.", at: centre(this.endTurnButton.bounds) };
    if (this.raised >= 0) {
      const v = this.handViews[this.raised];
      if (needsTarget(f, this.raised) || (alive.length > 0 && cardDef(f.hand[this.raised]!.id).target === "enemy")) {
        const en = alive.find((x) => x.uid === this.target) ?? alive[0];
        return en ? { text: "Now tap the enemy to play it.", at: this.enemyCenter(en.uid) } : null;
      }
      return v ? { text: "Tap the card again to play it.", at: centre(v.targetRect()) } : null;
    }
    const cardAt = (i: number): { x: number; y: number } => centre(this.handRect(i));
    const blockIdx = playable.find((i) => numbers(f.hand[i]!).block > 0);
    const incoming = Math.max(0, incomingDamage(f) - f.block);
    if (this.attacksThisTurn > 0 && incoming > 0 && blockIdx !== undefined) return { text: `It hits for ${incoming}. Block it with a Guard.`, at: cardAt(blockIdx) };
    const atkIdx = playable.find((i) => cardDef(f.hand[i]!.id).type === "attack");
    if (atkIdx !== undefined && alive.length > 0) return { text: "Tap a red attack card to pick it up.", at: cardAt(atkIdx) };
    return { text: "Tap a card to pick it up.", at: cardAt(playable[0]!) };
  }

  private drawCoach(): void {
    const c = this.coach();
    const g = this.coachG.clear();
    this.coachText.visible = c !== null;
    if (!c) return;
    const vw = this.game.viewWidth;
    setText(this.coachText, c.text);
    const w = Math.min(660, this.coachText.width + 56);
    g.roundRect(vw / 2 - w / 2, 36, w, 62, 18).fill({ color: T.surface, alpha: 0.94 }).stroke({ color: T.accent, width: 4 });
    this.coachText.position.set(vw / 2, 67);
    const pose = handPose({ kind: "tap", at: c.at }, this.time);
    const radius = pose.pressed ? 26 : 34;
    g.circle(pose.x, pose.y, radius).fill({ color: T.text, alpha: 0.85 * pose.alpha }).stroke({ color: T.ink, width: 4, alpha: 0.5 * pose.alpha });
    if (pose.pressed) g.circle(pose.x, pose.y, radius + 22).stroke({ color: T.text, width: 5, alpha: 0.7 * pose.alpha });
  }

  /** The run ended (won, lost or abandoned): record it and show the summary. */
  private finishRun(run: Run, show = true): void {
    this.portal.gameplayStop();
    this.music.stop(1);
    this.breaks.runEnded();
    this.result = recordRun(this.meta, run);
    clearRun(this.game.storage);
    saveDailyLive(this.game.storage, null);
    if (show) this.showOver(run);
  }

  private showOver(run: Run): void {
    const res = this.result!;
    this.mode = "over";
    this.modeTime = 0;
    this.world.visible = true;
    this.overlay.visible = true;
    this.clearPick();
    this.audio.play(run.won ? SFX.win : SFX.lose);
    this.title.text = themeCase(theme, run.won ? "Victory" : "Run over");
    const reached = run.won ? FIGHT_COUNT : Math.min(FIGHT_COUNT, run.fightNo);
    const lines = [`${run.won ? "The tower falls." : "The tower wins."} Fight ${reached} of ${FIGHT_COUNT}${run.daily ? `  ·  Daily score ${res.score}` : ""}`, `Ash +${res.ash}  ·  Ash now ${ashBalance(this.meta)}`];
    if (res.unlockedCards.length > 0) lines.push(`Vault unlocked: ${res.unlockedCards.map((c) => cardDef(c).name).join(", ")}`);
    lines.push(...res.lines);
    this.body.text = lines.slice(0, 5).join("\n");
    const next = nextVault(this.meta);
    this.end.show(next ? { label: `Next card: ${cardDef(next.id).name}  ${Math.min(next.have, next.cost)} / ${next.cost} Ash`, fraction: next.have / next.cost } : { label: "Vault complete", fraction: 1 }, itchLinks("cinderdeck"));
    this.shareButton.setText("Share");
    this.showButtons([this.newRunButton, ...(this.meta.daily().done ? [] : [this.dailyAgainButton]), ...(run.daily ? [this.shareButton] : []), this.homeButton]);
    this.setOverlayText({ title: true, body: true });
    this.layout();
  }

  /** The player fell. One revive per run at 20% HP, by ad where the portal has ads; nothing is recorded until they choose. */
  private showDowned(): void {
    const run = this.run!;
    this.mode = "downed";
    this.modeTime = 0;
    this.overlay.visible = true;
    this.audio.play(SFX.lose);
    this.title.text = themeCase(theme, "You fell");
    this.body.text = `Fight ${Math.min(FIGHT_COUNT, run.fightNo)} of ${FIGHT_COUNT}
Revive once at 20% HP and keep climbing.`;
    this.reviveButton.setText(this.portal.hasAds ? "Revive: watch an ad" : "Revive");
    this.showButtons([this.reviveButton, this.giveUpButton]);
    this.setOverlayText({ title: true, body: true });
    this.layout();
  }

  private tapDowned(p: { x: number; y: number }): void {
    if (this.reviveButton.contains(p)) void this.revive();
    else if (this.giveUpButton.contains(p)) this.finishRun(this.run!);
  }

  private tapOver(p: { x: number; y: number }): void {
    const link = this.end.linkAt(p);
    if (link) {
      openLink(link);
      return;
    }
    const run = this.run!;
    if (this.newRunButton.contains(p)) void this.startPlay();
    else if (this.dailyAgainButton.contains(p)) void this.startPlay(true);
    else if (this.shareButton.contains(p)) void this.share(run);
    else if (this.homeButton.contains(p)) {
      this.run = null;
      this.saved = null;
      this.toTitle();
    }
  }

  private async revive(): Promise<void> {
    const run = this.run!;
    this.mode = "busy";
    let granted = true;
    if (this.portal.hasAds) {
      try {
        granted = await this.portal.rewardedBreak();
      } catch {
        granted = false;
      }
    }
    if (!granted) {
      this.mode = "downed";
      this.toast("No ad available");
      return;
    }
    if (act(run, { t: "revive" }) === null) {
      this.mode = "downed";
      return;
    }
    this.enterRun(run);
  }

  private async share(run: Run): Promise<void> {
    const text = shareDaily(this.meta, run);
    try {
      await navigator.clipboard.writeText(text);
      this.toast("Copied");
    } catch {
      this.toast("Could not copy");
    }
  }

  private toast(text: string): void {
    this.toastText.text = text;
    this.toastTime = 2;
  }

  // --- vault ---------------------------------------------------------------

  private toVault(): void {
    this.mode = "vault";
    this.modeTime = 0;
    this.vaultPage = "vault";
    this.refreshVault();
  }

  private refreshVault(): void {
    const next = nextVault(this.meta);
    if (this.vaultPage === "vault") {
      this.title.text = themeCase(theme, "Vault");
      this.heading.text = next ? `Ash ${ashBalance(this.meta)}   ·   next: ${cardDef(next.id).name} (${next.cost})` : "Vault complete";
      const rows = VAULT.map((id, i) => `${this.meta.has(id) ? "[x]" : "[ ]"} ${cardDef(id).name}  ${this.meta.has(id) ? "" : vaultCost(i)}`);
      this.colA.text = rows.slice(0, 8).join("\n");
      this.colB.text = rows.slice(8, 16).join("\n");
      this.colC.text = rows.slice(16).join("\n");
      this.pageButton.setText("Wins");
    } else {
      this.title.text = themeCase(theme, "Wins");
      const got = this.meta.achievements();
      this.heading.text = `${got.filter((a) => a.unlocked).length} of ${got.length}`;
      const rows = ACHIEVEMENTS.map((a) => `${this.meta.hasAchievement(a.id) ? "[x]" : "[ ]"} ${a.title}`);
      this.colA.text = rows.slice(0, 6).join("\n");
      this.colB.text = rows.slice(6).join("\n");
      this.colC.text = "";
      this.pageButton.setText("Vault");
    }
    this.body.text = "";
    this.showButtons([this.backButton, this.pageButton]);
    this.setOverlayText({ title: true, heading: true, cols: true });
    this.layout();
  }

  private tapVault(p: { x: number; y: number }): void {
    if (this.backButton.contains(p)) this.toTitle();
    else if (this.pageButton.contains(p)) {
      this.vaultPage = this.vaultPage === "vault" ? "wins" : "vault";
      this.refreshVault();
    }
  }

  // --- the fight -----------------------------------------------------------

  private get fight() {
    return this.run!.fight!;
  }

  private enemyRect(i: number): { x: number; y: number; w: number; h: number } {
    const n = this.run?.fight?.enemies.length ?? 1;
    const cx = this.game.viewWidth / 2 + (i - (n - 1) / 2) * ENEMY_STEP;
    return { x: cx - 110, y: 100, w: 220, h: 300 };
  }

  private speed(): number {
    return (this.settings.fast ? 2 : 1) * (this.fastForward ? 3 : 1);
  }

  private updateFight(dt: number, p: { x: number; y: number }, tap: boolean): void {
    const run = this.run!;
    const f = run.fight!;
    if (this.turn === "enemy") {
      // A tap during the enemy turn runs it faster.
      this.fastForward = this.fastForward || tap;
      this.timer -= dt * this.speed();
      if (this.timer <= 0) this.enemyBeat();
      return;
    }
    if (this.turn === "result") {
      this.timer -= dt * (this.settings.fast ? 2 : 1);
      if (this.timer <= 0) this.afterFight();
      return;
    }
    if (this.botOn) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0.45;
        this.doAction(greedy(run));
      }
      return;
    }
    const input = this.game.input;
    // Keyboard: 1 to 8 raise a card, Left and Right pick a target, Enter plays, E ends the turn, Escape lowers or pauses.
    for (let i = 0; i < Math.min(8, this.handViews.length); i++) if (input.wasPressed(`Digit${i + 1}`)) this.raise(i);
    const alive = livingEnemies(f);
    if (input.wasPressed("ArrowRight") && alive.length > 0) this.target = alive[(Math.max(0, alive.findIndex((e) => e.uid === this.target)) + 1) % alive.length]!.uid;
    if (input.wasPressed("ArrowLeft") && alive.length > 0) this.target = alive[(Math.max(0, alive.findIndex((e) => e.uid === this.target)) + alive.length - 1) % alive.length]!.uid;
    if (input.wasPressed("Enter") && this.raised >= 0) this.playRaised(this.target);
    if (input.wasPressed("KeyE")) this.endPlayerTurn();
    if (input.wasPressed("Escape")) {
      if (this.raised >= 0) this.raise(-1);
      else this.pauseRun();
    }
    if (!tap) return;
    if (this.endTurnButton.contains(p)) {
      this.endPlayerTurn();
      return;
    }
    if (this.raised >= 0) {
      const v = this.handViews[this.raised];
      if (v && this.inRect(p, v.targetRect())) {
        this.playRaised(needsTarget(f, this.raised) ? -1 : alive[0]?.uid ?? 0);
        return;
      }
      const e = alive.find((en) => this.inRect(p, this.enemyRect(en.uid)));
      if (e) {
        this.playRaised(e.uid);
        return;
      }
    }
    // Pick a card: later cards sit on top of earlier ones.
    for (let i = this.handViews.length - 1; i >= 0; i--) {
      if (this.inRect(p, this.handRect(i))) {
        this.raise(i);
        return;
      }
    }
    if (this.raised >= 0) this.raise(-1);
  }

  private inRect(p: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }): boolean {
    return p.x >= r.x - 6 && p.x <= r.x + r.w + 6 && p.y >= r.y - 6 && p.y <= r.y + r.h + 6;
  }

  /** The resting rectangle of hand slot `i` when nothing is raised. */
  private handRect(i: number): { x: number; y: number; w: number; h: number } {
    const { cx } = this.handSlot(i);
    const step = this.handStep();
    // The visible strip of an overlapped card is its left `step` pixels; the last card shows whole.
    const last = i === this.handViews.length - 1;
    return { x: cx - CARD_W / 2, y: HAND_BOTTOM - CARD_H, w: last ? CARD_W : Math.min(CARD_W, step), h: CARD_H };
  }

  private handStep(): number {
    const n = this.handViews.length;
    if (n <= 1) return CARD_W + 14;
    return Math.min(CARD_W + 14, (this.game.viewWidth - 40 - CARD_W) / (n - 1));
  }

  private handSlot(i: number): { cx: number } {
    const n = this.handViews.length;
    const step = this.handStep();
    const total = CARD_W + step * (n - 1);
    return { cx: this.game.viewWidth / 2 - total / 2 + CARD_W / 2 + i * step };
  }

  private raise(i: number): void {
    if (i === this.raised) return;
    if (i >= 0 && i < this.handViews.length) {
      this.raised = i;
      this.audio.play(SFX.raise);
      const f = this.fight;
      const alive = livingEnemies(f);
      if (alive.length > 0 && !alive.some((e) => e.uid === this.target)) this.target = alive[0]!.uid;
    } else this.raised = -1;
  }

  private playRaised(target: number): void {
    const f = this.fight;
    const i = this.raised;
    if (i < 0) return;
    if (needsTarget(f, i) && target < 0) {
      // Several enemies and none chosen: the targets glow, wait for the tap on one.
      return;
    }
    if (!canPlay(f, i)) {
      const v = this.handViews[i]!;
      v.root.position.x += 8;
      return;
    }
    this.doAction({ t: "play", hand: i, target });
  }

  private endPlayerTurn(): void {
    if (this.turn !== "player" || this.mode !== "fight") return;
    this.raised = -1;
    this.doAction({ t: "end" });
  }

  /** Applies an action from the player (or the dev bot) and plays what happened. */
  private doAction(a: Action): void {
    const run = this.run!;
    const f = run.fight!;
    if (a.t === "end") {
      const events = beginEnemyTurn(run);
      this.handleEvents(events);
      // Every unplayed card slides to the discard.
      for (const v of this.handViews) this.flyTo(v, 70, 700, 0.3);
      this.handViews = [];
      this.turn = "enemy";
      this.stepsLeft = true;
      this.fastForward = false;
      this.timer = 0.4;
      this.audio.play(SFX.turn);
      return;
    }
    if (a.t !== "play") return;
    const view = this.handViews[a.hand];
    const events = act(run, a);
    if (events === null) return;
    this.raised = -1;
    if (view) {
      this.handViews.splice(a.hand, 1);
      const tgt = a.target >= 0 && cardDef(view.inst!.id).target !== "self" ? this.enemyCenter(a.target) : { x: this.game.viewWidth / 2, y: 520 };
      this.flyTo(view, tgt.x, tgt.y + 30, 0.25, true);
    }
    this.handleEvents(events);
    this.syncHand(false);
    if (run.phase !== "fight") this.fightEnded();
    else if (f.over) this.fightEnded();
  }

  private enemyCenter(i: number): { x: number; y: number } {
    const r = this.enemyRect(i);
    return { x: r.x + r.w / 2, y: ENEMY_Y };
  }

  /** One beat of the enemy phase: the next enemy acts, or the phase finishes. */
  private enemyBeat(): void {
    const run = this.run!;
    if (this.stepsLeft) {
      const r = enemyTurnStep(run);
      this.handleEvents(r.events);
      if (run.phase !== "fight") {
        this.fightEnded();
        return;
      }
      this.stepsLeft = r.more;
      this.timer = 0.5;
      return;
    }
    const events = finishEnemyTurn(run);
    this.handleEvents(events);
    if (run.phase !== "fight") {
      this.fightEnded();
      return;
    }
    this.turn = "player";
    this.attacksThisTurn = 0;
    this.syncHand(false);
    this.updateMusic();
  }

  private stepsLeft = true;

  private updateMusic(): void {
    const f = this.run?.fight;
    if (!f) return;
    const boss = this.run!.fightNo === FIGHT_COUNT ? 0.15 : 0;
    this.music.setEnergy(Math.min(1, 0.25 + 0.5 * (1 - f.hp / f.maxHp) + boss), 2);
  }

  private fightEnded(): void {
    const run = this.run!;
    this.turn = "result";
    if (this.teach.active) this.teach.markTaught();
    this.timer = run.phase === "over" && !run.won ? 1.0 : 0.9;
    this.raised = -1;
    this.persistAfterFight();
  }

  private persistAfterFight(): void {
    const run = this.run!;
    if (run.daily && run.phase !== "over") saveDailyLive(this.game.storage, { day: this.meta.daily().day, score: runScore(run), fights: run.stats.fightsWon });
    if (run.phase === "reward" || run.phase === "rest") this.persist();
  }

  private afterFight(): void {
    const run = this.run!;
    for (const v of this.handViews) v.root.visible = false;
    if (run.phase === "over") {
      if (!run.won && !run.reviveUsed && run.fight?.over === "lose") this.showDowned();
      else this.finishRun(run);
      return;
    }
    if (run.phase === "reward") this.showReward();
    else if (run.phase === "rest") this.showRest();
  }

  // --- hand ----------------------------------------------------------------

  private takeView(): CardView {
    const v = this.viewPool.pop() ?? new CardView();
    v.root.visible = true;
    v.root.alpha = 1;
    v.talpha = 1;
    this.handLayer.addChild(v.root);
    return v;
  }

  private giveView(v: CardView): void {
    v.root.visible = false;
    this.viewPool.push(v);
  }

  private releaseHand(): void {
    for (const v of this.handViews) this.giveView(v);
    this.handViews = [];
    for (const fl of this.fliers) this.giveView(fl.view);
    this.fliers.length = 0;
  }

  /** Makes the on-screen hand match the fight's hand: new cards fly in from the draw pile. */
  private syncHand(snap: boolean): void {
    const f = this.run?.fight;
    if (!f) return;
    while (this.handViews.length < f.hand.length) {
      const v = this.takeView();
      const inst = f.hand[this.handViews.length]!;
      v.setCard(inst, false);
      v.root.position.set(DRAW_PILE.x, DRAW_PILE.y);
      v.root.scale.set(0.5);
      v.root.alpha = 0;
      this.handViews.push(v);
    }
    this.handViews.forEach((v, i) => {
      const inst = f.hand[i]!;
      if (v.inst !== inst) v.setCard(inst, false);
    });
    if (snap) {
      this.layoutHand();
      for (const v of this.handViews) {
        v.snap();
        v.root.alpha = 1;
      }
    }
  }

  private layoutHand(): void {
    this.handViews.forEach((v, i) => {
      const { cx } = this.handSlot(i);
      const up = i === this.raised;
      v.tx = cx;
      v.ty = up ? HAND_BOTTOM - 6 : HAND_BOTTOM;
      v.tscale = up ? RAISE_SCALE : 1;
      v.talpha = 1;
    });
  }

  private flyTo(v: CardView, x: number, y: number, dur: number, fade = false): void {
    this.fliers.push({ view: v, t: 0, dur: this.settings.calm ? 0.01 : dur, fromX: v.root.position.x, fromY: v.root.position.y, toX: x, toY: y });
    if (fade) v.talpha = 0;
  }

  // --- reward, rest, upgrade ----------------------------------------------

  private pickList: CardView[] = [];

  private pickViews(): CardView[] {
    return this.pickList;
  }

  private clearPick(): void {
    for (const v of this.pickList) this.giveView(v);
    this.pickList = [];
  }

  private showCardsRow(cards: CardInst[], y: number): void {
    this.clearPick();
    const vw = this.game.viewWidth;
    const step = CARD_W * RAISE_SCALE + 30;
    cards.forEach((inst, i) => {
      const v = this.takeView();
      v.setCard(inst, true);
      v.tx = vw / 2 - ((cards.length - 1) * step) / 2 + i * step;
      v.ty = y;
      v.tscale = RAISE_SCALE;
      v.snap();
      this.pickLayer.addChild(v.root);
      this.pickList.push(v);
    });
  }

  private showReward(): void {
    const run = this.run!;
    this.mode = "reward";
    this.modeTime = 0;
    this.world.visible = true;
    this.hud.visible = true;
    this.releaseHand();
    this.overlay.visible = true;
    const heal = heatRules(run.heat).skipHeal;
    this.title.text = "";
    this.heading.text = "Tap a card to add it to your deck";
    this.body.text = "";
    this.skipButton.setText(heal > 0 ? `Skip (heal ${heal})` : "Skip");
    this.showButtons([this.skipButton]);
    this.setOverlayText({ heading: true });
    this.showCardsRow(run.offers.map((id) => ({ id, up: false })), 520);
    this.layout();
  }

  private tapReward(p: { x: number; y: number }): void {
    if (this.skipButton.contains(p)) {
      this.doPhaseAction({ t: "skip" });
      return;
    }
    const i = this.pickList.findIndex((v) => this.inRect(p, v.targetRect()));
    if (i >= 0) {
      this.audio.play(SFX.pick);
      this.doPhaseAction({ t: "pick", index: i });
    }
  }

  private doPhaseAction(a: Action): void {
    const run = this.run!;
    const before = run.hp;
    if (act(run, a) === null) return;
    if (a.t === "skip" && run.hp > before) {
      this.audio.play(SFX.heal);
    }
    this.clearPick();
    this.persist();
    if (run.phase === "rest") this.showRest();
    else this.beginFight();
  }

  private showRest(): void {
    const run = this.run!;
    this.mode = "rest";
    this.modeTime = 0;
    this.overlay.visible = true;
    this.world.visible = true;
    this.clearPick();
    this.title.text = "";
    this.heading.text = "Rest";
    this.body.text = `HP ${run.hp} of ${run.maxHp}\nHeal 30% or sharpen a card (+30%)`;
    const amount = Math.round(run.maxHp * 0.3);
    this.healButton.setText(`Heal ${Math.min(amount, run.maxHp - run.hp)}`);
    this.upgradeButton.setEnabled(upgradable(run).length > 0);
    this.showButtons([this.healButton, this.upgradeButton]);
    this.setOverlayText({ heading: true, body: true });
    this.layout();
  }

  private tapRest(p: { x: number; y: number }): void {
    if (this.healButton.contains(p)) {
      this.audio.play(SFX.heal);
      this.doPhaseAction({ t: "heal" });
    } else if (this.upgradeButton.contains(p)) this.showUpgrade(0);
  }

  private showUpgrade(page: number): void {
    const run = this.run!;
    this.mode = "upgrade";
    this.modeTime = 0;
    const list = upgradable(run);
    const per = 4;
    this.pageNo = Math.max(0, Math.min(page, Math.ceil(list.length / per) - 1));
    const slice = list.slice(this.pageNo * per, this.pageNo * per + per);
    this.heading.text = "Pick a card to sharpen";
    this.body.text = "";
    this.prevButton.setEnabled(this.pageNo > 0);
    this.nextButton.setEnabled((this.pageNo + 1) * per < list.length);
    this.showButtons([this.prevButton, this.nextButton, this.backButton]);
    this.setOverlayText({ heading: true });
    this.showCardsRow(slice.map((i) => ({ ...run.deck[i]!, up: true })), 480);
    this.upgradeSlice = slice;
    this.layout();
  }

  private upgradeSlice: number[] = [];

  private tapUpgrade(p: { x: number; y: number }): void {
    if (this.backButton.contains(p)) {
      this.showRest();
      return;
    }
    if (this.prevButton.contains(p)) this.showUpgrade(this.pageNo - 1);
    else if (this.nextButton.contains(p)) this.showUpgrade(this.pageNo + 1);
    else {
      const i = this.pickList.findIndex((v) => this.inRect(p, v.targetRect()));
      if (i >= 0) {
        this.audio.play(SFX.pick);
        this.doPhaseAction({ t: "upgrade", card: this.upgradeSlice[i]! });
      }
    }
  }

  // --- events: sound, numbers and particles ---------------------------------

  private handleEvents(events: FightEvent[]): void {
    const vw = this.game.viewWidth;
    const calm = this.settings.calm;
    for (const e of events) {
      switch (e.t) {
        case "play": {
          const def = cardDef(e.card);
          if (def.type === "attack") {
            this.attacksThisTurn++;
            this.audio.play(SFX.strike, { pitch: 1.0595 ** Math.min(5, this.attacksThisTurn - 1) });
          }
          break;
        }
        case "hit": {
          const c = this.enemyCenter(e.target);
          if (e.amount > 0 || e.blocked > 0) this.flash[e.target] = 0.12;
          if (e.amount > 0) {
            this.float(`${e.amount}`, c.x, ENEMY_Y - 20, T.text);
            if (!calm) this.shake.add(0.1);
          } else if (e.blocked > 0) this.float("blocked", c.x, ENEMY_Y - 20, M.water ?? T.primary);
          if (e.blocked > 0 && e.amount > 0) this.audio.play(SFX.crack, { volume: 0.5 });
          break;
        }
        case "burn": {
          const c = this.enemyCenter(e.target);
          this.audio.play(SFX.burn);
          if (!calm) this.particles.burst(c.x, ENEMY_Y + 20, { count: 8, colors: [num(M.fire ?? T.danger), num(T.accent)], speed: [30, 120], size: [2, 5], life: [0.3, 0.6], gravity: -80 });
          break;
        }
        case "block":
          this.float(`+${e.amount} block`, 170, BLOCK_Y - 36, M.water ?? T.primary);
          this.audio.play(SFX.block);
          break;
        case "thorns":
          this.float(`+${e.amount} thorns`, 170, BLOCK_Y - 36, T.accent);
          this.audio.play(SFX.block);
          break;
        case "heal":
          if (e.amount > 0) {
            this.float(`+${e.amount}`, 120, HP_Y - 40, T.positive);
            this.audio.play(SFX.heal);
          }
          break;
        case "hurt":
          if (e.amount > 0) {
            this.hurtFlash = calm ? 0 : 0.25;
            this.float(`-${e.amount}`, 120, HP_Y - 40, T.danger);
            this.audio.play(SFX.hurt);
            this.music.duck(0.6, 0.2, 0.5);
            if (!calm) this.shake.add(0.5);
          } else this.audio.play(SFX.guarded);
          break;
        case "break":
          this.audio.play(SFX.crack);
          if (!calm) this.shake.add(0.3);
          break;
        case "kill": {
          const c = this.enemyCenter(e.target);
          this.audio.play(SFX.kill);
          if (!calm) {
            this.particles.burst(c.x, ENEMY_Y, { count: 26, colors: [num(M.fire ?? T.danger), num(T.accent), num(T.text)], speed: [60, 260], size: [2, 6], life: [0.3, 0.8], gravity: 120 });
            this.shake.add(0.4);
          }
          break;
        }
        case "junk":
          this.audio.play(SFX.junk);
          this.float(`+${e.n} Ash`, vw / 2, 520, T.textMuted);
          break;
        case "phase":
          this.banner("Phase change");
          break;
        case "enemy":
          this.lunge(e.idx);
          break;
        default:
          break;
      }
    }
  }

  private readonly flash = [0, 0, 0];
  private lungeUid = -1;
  private lungeT = 0;
  private lunge(uid: number): void {
    this.lungeUid = uid;
    this.lungeT = 0.3;
  }

  private float(text: string, x: number, y: number, colour: string): void {
    const fl = this.floaters.find((f) => f.life <= 0);
    if (!fl) return;
    fl.text.text = text;
    fl.text.style.fill = colour;
    fl.x = x;
    fl.y = y;
    fl.life = this.settings.calm ? 0.9 : 0.6;
    fl.text.visible = true;
  }

  private banner(text: string): void {
    this.bannerText.text = themeCase(theme, text);
    this.bannerTime = 1.6;
  }

  // --- per-frame effects ----------------------------------------------------

  private tickEffects(dt: number): void {
    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.bannerTime = Math.max(0, this.bannerTime - dt);
    this.toastTime = Math.max(0, this.toastTime - dt);
    this.lungeT = Math.max(0, this.lungeT - dt);
    for (let i = 0; i < this.flash.length; i++) this.flash[i] = Math.max(0, this.flash[i]! - dt);
    this.toastText.visible = this.toastTime > 0;
    this.bannerText.visible = this.bannerTime > 0 && this.hud.visible;
    this.bannerText.alpha = Math.min(1, this.bannerTime * 2);
    for (const fl of this.floaters) {
      if (fl.life <= 0) {
        fl.text.visible = false;
        continue;
      }
      fl.life -= dt;
      fl.text.position.set(fl.x, fl.y - (0.6 - Math.max(0, fl.life)) * 90);
      fl.text.alpha = Math.min(1, fl.life * 3);
    }
    const rate = this.settings.calm ? 60 : 14;
    if (this.mode === "fight") this.layoutHand();
    for (const v of this.handViews) v.step(dt, rate);
    if (this.mode === "fight" || this.mode === "paused") {
      const f = this.run?.fight;
      this.handViews.forEach((v, i) => {
        const inst = f?.hand[i];
        if (inst) v.setCard(inst, i === this.raised, !!f && cardDef(inst.id).cost > f.energy);
      });
      // Raised on top.
      if (this.raised >= 0 && this.handViews[this.raised]) this.handLayer.addChild(this.handViews[this.raised]!.root);
    }
    for (let i = this.fliers.length - 1; i >= 0; i--) {
      const fl = this.fliers[i]!;
      fl.t += dt * (this.fastForward ? 3 : 1);
      const k = Math.min(1, fl.t / fl.dur);
      const e = 1 - (1 - k) ** 3;
      fl.view.root.position.set(fl.fromX + (fl.toX - fl.fromX) * e, fl.fromY + (fl.toY - fl.fromY) * e);
      fl.view.root.scale.set(1 - 0.5 * e);
      fl.view.root.alpha = 1 - 0.8 * e;
      if (k >= 1) {
        this.giveView(fl.view);
        this.fliers.splice(i, 1);
      }
    }
    for (const v of this.pickList) v.step(dt, rate);
  }

  // --- layout and drawing --------------------------------------------------

  private build(): void {
    this.world.addChild(this.ground, this.g, this.ent, this.particles.root);
    for (let i = 0; i < 3; i++) {
      const name = new Text({ text: "", style: displayStyle(theme, 34, { fill: T.text, stroke: { color: T.ink, width: 4 }, align: "center" }) });
      const hp = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.text, stroke: { color: T.ink, width: 4 } }) });
      const intent = new Text({ text: "", style: displayStyle(theme, 42, { fill: T.text, stroke: { color: T.ink, width: 5 } }) });
      const status = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, stroke: { color: T.ink, width: 4 }, align: "center" }) });
      for (const t of [name, hp, status]) t.anchor.set(0.5);
      intent.anchor.set(0, 0.5);
      this.enemyTexts.push({ name, hp, intent, status });
      this.world.addChild(name, hp, intent, status);
    }
    for (let i = 0; i < 14; i++) {
      const text = new Text({ text: "", style: displayStyle(theme, 44, { fill: T.text, stroke: { color: T.ink, width: 5 } }) });
      text.anchor.set(0.5);
      text.visible = false;
      this.floatLayer.addChild(text);
      this.floaters.push({ text, x: 0, y: 0, life: 0 });
    }
    for (const t of [this.hpText, this.blockText, this.energyText]) t.anchor.set(0, 0.5);
    this.pileText.anchor.set(1, 0.5);
    this.fightText.anchor.set(0, 0);
    this.ashText.anchor.set(0, 0);
    this.bannerText.anchor.set(0.5);
    this.detailText.anchor.set(0.5);
    this.hud.addChild(this.hudG, this.fightText, this.ashText, this.hpText, this.blockText, this.energyText, this.pileText, this.bannerText, this.endTurnButton.root, this.pauseButton.root);
    this.handLayer.sortableChildren = false;
    this.coachText.anchor.set(0.5);
    this.teach.root.addChild(this.coachG, this.coachText);
    this.title.anchor.set(0.5);
    this.heading.anchor.set(0.5);
    this.body.anchor.set(0.5);
    this.toastText.anchor.set(0.5);
    for (const c of [this.colA, this.colB, this.colC]) c.anchor.set(0, 0);
    this.overlay.addChild(this.overlayDim, this.title, this.heading, this.body, this.colA, this.colB, this.colC, this.end.root);
    for (const b of this.allButtons) this.overlay.addChild(b.root);
    this.readyLayer.addChild(this.readyG, this.readyTitle, this.readyHint);
    this.readyTitle.anchor.set(0.5);
    this.readyHint.anchor.set(0.5);
    this.readyLayer.visible = false;
    this.pauseMenuHolder.addChild(this.pauseMenu.root);
    // Draw order: world, hand, floating numbers, HUD, teach, overlay screens, ready gate, pause menu, mute and toast on top.
    this.root.addChild(this.world, this.hud, this.handLayer, this.floatLayer, this.teach.root, this.overlay, this.pickLayer, this.readyLayer, this.pauseMenuHolder, this.mute.root, this.toastText);
  }

  private showButtons(show: Button[]): void {
    for (const b of this.allButtons) b.root.visible = show.includes(b);
  }

  private setOverlayText(which: { title?: boolean; heading?: boolean; body?: boolean; cols?: boolean }): void {
    this.title.visible = which.title === true;
    this.heading.visible = which.heading === true;
    this.body.visible = which.body === true;
    this.colA.visible = this.colB.visible = this.colC.visible = which.cols === true;
    this.end.root.visible = this.mode === "over" && this.end.visible;
  }

  private layout(): void {
    const vw = this.game.viewWidth;
    // Poster ground: halftone dots thicken toward the floor; the ember sun is a flat disc with a halftone rim.
    this.ground.clear().rect(-640, 0, vw + 1280, H).fill(T.bg);
    drawHalftone(this.ground, -640, 405, vw + 1280, H - 405, mix(T.bg, M.fire ?? T.danger, 0.3), { pitch: 22, maxRadius: 10, heavy: "bottom", maxDots: 900 });
    this.ground.circle(vw / 2, 250, 250).fill(mix(T.bg, M.fire ?? T.danger, 0.22));
    drawHalftone(this.ground, vw / 2 - 330, 60, 660, 380, mix(T.bg, M.fire ?? T.danger, 0.4), { pitch: 20, maxRadius: 8, heavy: "edges", maxDots: 500 });
    if (vw !== this.pauseMenuW) {
      // The menu is sized when built, so a changed view width needs a new one in the same place.
      const old = this.pauseMenu;
      const was = old.visible;
      this.pauseMenu = new PauseMenu(theme, { w: vw, h: H });
      this.pauseMenuW = vw;
      this.pauseMenuHolder.addChild(this.pauseMenu.root);
      this.pauseMenuHolder.removeChild(old.root);
      old.root.destroy({ children: true });
      if (was) this.pauseMenu.show(this.run ? `Fight ${this.run.fightNo} of ${FIGHT_COUNT}` : "");
    }
    const solid = this.mode === "title" || this.mode === "vault";
    const od = this.overlayDim.clear().rect(-640, 0, vw + 1280, H).fill(solid ? T.bg : { color: T.overlay, alpha: this.mode === "over" ? 0.85 : 0.78 });
    // Poster screens: the ember sun and a halftone floor behind the title and menus.
    if (solid) {
      od.circle(vw / 2, 250, 250).fill(mix(T.bg, M.fire ?? T.danger, 0.22));
      drawHalftone(od, -640, 405, vw + 1280, H - 405, mix(T.bg, M.fire ?? T.danger, 0.3), { pitch: 22, maxRadius: 10, heavy: "bottom", maxDots: 900 });
    }
    this.title.position.set(vw / 2, this.mode === "over" ? 56 : this.mode === "vault" ? 66 : 120);
    this.heading.position.set(vw / 2, this.mode === "vault" ? 140 : this.mode === "reward" || this.mode === "upgrade" ? 80 : 130);
    this.body.position.set(vw / 2, this.mode === "over" ? 222 : this.mode === "rest" ? 260 : 262);
    this.colA.position.set(vw / 2 - 600, 200);
    this.colB.position.set(vw / 2 - 200, 200);
    this.colC.position.set(vw / 2 + 200, 200);
    this.toastText.position.set(vw / 2, 684);
    // Title buttons.
    this.playButton.place(vw / 2 - 170, 420);
    this.dailyButton.place(vw / 2 + 170, 420);
    this.deckButton.place(vw / 2 - 340, 530);
    this.heatButton.place(vw / 2, 530);
    this.vaultButton.place(vw / 2 + 340, 530);
    this.fastButton.place(vw / 2 - 170, 636);
    this.calmButton.place(vw / 2 + 170, 636);
    // End of run.
    const afterEnd = this.end.place(vw / 2, 350);
    const y2 = afterEnd + 24 + 44;
    const row = [this.newRunButton, this.dailyAgainButton, this.shareButton, this.homeButton].filter((b) => b.root.visible);
    const widths = 300;
    row.forEach((b, i) => b.place(vw / 2 - ((row.length - 1) * (widths + 24)) / 2 + i * (widths + 24), y2));
    this.reviveButton.place(vw / 2, 470);
    this.giveUpButton.place(vw / 2, 590);
    this.skipButton.place(vw / 2, 640);
    this.healButton.place(vw / 2 - 210, 450);
    this.upgradeButton.place(vw / 2 + 210, 450);
    this.prevButton.place(vw / 2 - 480, 640);
    this.nextButton.place(vw / 2 + 480, 640);
    this.backButton.place(this.mode === "upgrade" ? vw / 2 : vw / 2 - 170, 640);
    this.pageButton.place(vw / 2 + 170, 640);
    // HUD.
    this.fightText.position.set(24, 14);
    this.ashText.position.set(24, 58);
    this.bannerText.position.set(vw / 2, 150);
    this.hpText.position.set(COL_X, HP_Y);
    this.blockText.position.set(COL_X, BLOCK_Y);
    this.energyText.position.set(COL_X, ENERGY_Y);
    this.pileText.position.set(vw - 30, PILES_Y);
    this.endTurnButton.place(vw - 150, END_Y);
    this.mute.place(vw - 104, 12);
    this.pauseButton.place(vw - 204, 12);
    this.teach.placeSkip(vw - 166, 104);
    this.readyG.clear().rect(-640, 0, vw + 1280, H).fill({ color: T.overlay, alpha: 0.78 });
    this.readyTitle.position.set(vw / 2, H / 2 - 40);
    this.readyHint.position.set(vw / 2, H / 2 + 30);
    if (this.mode === "fight") this.layoutHand();
  }

  private draw(): void {
    const vw = this.game.viewWidth;
    const g = this.g.clear();
    const e = this.ent.clear();
    const run = this.run;
    const f = run?.fight ?? null;
    const showWorld = this.world.visible;
    if (showWorld) {
      // The room's light is the player's HP: warm and bright near full, dim and cold when low.
      const ratio = f ? Math.max(0, f.hp / f.maxHp) : 1;
      // A flat disc in the middle of the sun: brighter while the player is healthy (no gradient, no blur).
      g.circle(vw / 2, 250, 150).fill({ color: mix(T.bg, M.gold ?? T.accent, 0.45), alpha: 0.12 + 0.2 * ratio });
      // Tower windows: a row of lit slits, more lit the more fights are won.
      const won = run?.stats.fightsWon ?? 0;
      for (let i = 0; i < FIGHT_COUNT; i++) {
        const x = vw / 2 - 11 * 24 + i * 48;
        g.roundRect(x, 108 - 98, 14, 24, 6).fill({ color: i < won ? (M.gold ?? T.accent) : darken(T.surface, 0.4), alpha: i < won ? 0.85 : 0.6 });
      }
      g.rect(-640, 405, vw + 1280, 2).fill({ color: T.secondary, alpha: 0.6 });
      if (this.hurtFlash > 0) g.rect(-640, 0, vw + 1280, H).fill({ color: T.danger, alpha: this.hurtFlash * 0.7 });
    }
    // Enemies.
    const hudOn = this.hud.visible && f !== null && (this.mode === "fight" || this.mode === "paused" || this.mode === "ready");
    for (let i = 0; i < 3; i++) {
      const tx = this.enemyTexts[i]!;
      const en = hudOn ? f!.enemies[i] : undefined;
      tx.name.visible = tx.hp.visible = tx.intent.visible = tx.status.visible = !!en;
      if (!en || !f) continue;
      this.drawEnemy(e, tx, en, f);
    }
    // HUD.
    const h = this.hudG.clear();
    if (this.hud.visible && run) {
      setText(this.fightText, `Fight ${run.fightNo} / ${FIGHT_COUNT}  ${ZONE_NAMES[zoneOf(run.fightNo)]}${run.heat > 0 ? `  Heat ${run.heat}` : ""}`);
      setText(this.ashText, `Ash ${run.ash}${run.daily ? "  ·  Daily" : ""}`);
      const inFight = f !== null && (this.mode === "fight" || this.mode === "paused" || this.mode === "ready");
      for (const t of [this.hpText, this.blockText, this.energyText, this.pileText]) t.visible = inFight;
      this.endTurnButton.root.visible = inFight && this.turn === "player";
      this.pauseButton.root.visible = this.pausable() && this.mode !== "upgrade";
      if (inFight && f) {
        setText(this.hpText, `HP ${f.hp}/${f.maxHp}`);
        setText(this.blockText, `Block ${f.block}${f.thorns > 0 ? `  Thorns ${f.thorns}` : ""}`);
        setText(this.energyText, `Energy ${f.energy}/${ENERGY}`);
        setText(this.pileText, `Draw ${f.drawPile.length}  Discard ${f.discard.length}`);
        const incoming = this.turn === "player" ? Math.max(0, incomingDamage(f) - f.block) : 0;
        // HP bar under the HP text.
        const BAR = 240;
        h.roundRect(COL_X, HP_Y + 28, BAR, 14, 7).fill({ color: T.ink, alpha: 0.7 });
        h.roundRect(COL_X, HP_Y + 28, BAR * Math.max(0, f.hp / f.maxHp), 14, 7).fill(f.hp / f.maxHp > 0.35 ? T.positive : T.danger);
        if (incoming > 0) h.roundRect(COL_X + BAR * Math.max(0, (f.hp - incoming) / f.maxHp), HP_Y + 28, (BAR * Math.min(f.hp, incoming)) / f.maxHp, 14, 7).fill({ color: T.danger, alpha: 0.75 });
        for (let i = 0; i < ENERGY; i++) {
          const cx = COL_X + 22 + i * 56;
          h.circle(cx, PIPS_Y, 21).fill(i < f.energy ? T.accent : { color: T.ink, alpha: 0.6 }).stroke({ color: T.accent, width: 3 });
        }
        // Nothing left to play: End Turn pulses, so the next action is obvious.
        if (this.turn === "player" && this.mode === "fight" && !this.botOn && this.raised < 0 && !f.hand.some((_, i) => canPlay(f, i))) {
          const eb = this.endTurnButton.bounds;
          h.roundRect(eb.x - 10, eb.y - 10, eb.w + 20, eb.h + 20, 24).stroke({ color: T.accent, width: 6, alpha: 0.45 + 0.4 * Math.sin(this.time * 6) });
        }
      }
    }
  }

  private drawEnemy(e: Graphics, tx: { name: Text; hp: Text; intent: Text; status: Text }, en: EnemyState, f: NonNullable<Run["fight"]>): void {
    const r = this.enemyRect(en.uid);
    const cx = r.x + r.w / 2;
    const def = enemyDef(en.def);
    const col = theme.entities[hashIndex(def.id) % 4]!;
    const scale = def.kind === "boss" ? 1.35 : def.kind === "elite" ? 1.2 : 1;
    const lunge = this.lungeUid === en.uid && this.lungeT > 0 && !this.settings.calm ? Math.sin((this.lungeT / 0.3) * Math.PI) * 22 : 0;
    const by = ENEMY_Y + lunge;
    const rad = 56 * scale;
    const alpha = en.dead ? 0.25 : 1;
    const flash = this.flash[en.uid]! > 0;
    // Angular body: a jagged shape, different per enemy, with eyes.
    const n = 6 + (hashIndex(def.id) % 3);
    const pts: number[] = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? rad : rad * 0.72;
      pts.push(cx + Math.cos(a) * rr, by + Math.sin(a) * rr * 0.9);
    }
    e.poly(pts.map((v, i) => v + (i % 2 ? 8 : 8))).fill({ color: shadowInk(theme), alpha });
    e.poly(pts).fill({ color: flash ? T.text : col, alpha }).stroke({ color: T.ink, width: 5, alpha });
    if (def.kind === "elite" || def.kind === "boss") e.circle(cx, by, rad + 10).stroke({ color: M.gold ?? T.accent, width: 4, alpha: 0.8 * alpha });
    if (!en.dead) {
      e.circle(cx - rad * 0.28, by - rad * 0.1, 7).fill(T.ink).circle(cx + rad * 0.28, by - rad * 0.1, 7).fill(T.ink);
      e.circle(cx - rad * 0.28, by - rad * 0.1, 3).fill(T.text).circle(cx + rad * 0.28, by - rad * 0.1, 3).fill(T.text);
    }
    // Target glow while a raised card wants an enemy.
    const raisedCard = this.raised >= 0 ? f.hand[this.raised] : undefined;
    const wantsTarget = !en.dead && raisedCard && cardDef(raisedCard.id).target === "enemy" && this.turn === "player" && this.mode === "fight";
    if (wantsTarget) {
      const sel = en.uid === this.target;
      e.roundRect(r.x + 4, 112, r.w - 8, 262, 20).stroke({ color: T.accent, width: sel ? 6 : 3, alpha: sel ? 1 : 0.6 + 0.25 * Math.sin(this.time * 8) });
    }
    // Intent above the body.
    const intent = intentOf(f, en);
    tx.intent.visible = !en.dead;
    if (!en.dead) {
      setText(tx.intent, intentLabel(en, intent));
      // Icon and words as one centred group, so "Attack 5" reads as a sentence about the next move.
      const gw = 44 + tx.intent.width;
      tx.intent.position.set(cx - gw / 2 + 44, 134);
      this.drawIntentIcon(e, intent, cx - gw / 2 + 18, 134);
      tx.intent.style.fill = intent.k === "atk" || (intent.k === "junk" && intent.dmg) ? T.danger : T.text;
    }
    setText(tx.name, themeCase(theme, def.name));
    tx.name.position.set(cx, 306);
    const bits: string[] = [];
    if (en.block > 0) bits.push(`Block ${en.block}`);
    if (en.burn > 0) bits.push(`Burn ${en.burn}`);
    if (en.strength > 0) bits.push(`Str ${en.strength}`);
    setText(tx.status, bits.join("  "));
    tx.status.position.set(cx, 392);
    tx.status.visible = !en.dead && bits.length > 0;
    // HP bar with the numbers on it.
    const bw = 200;
    const bx = cx - bw / 2;
    e.roundRect(bx, 338, bw, 32, 10).fill({ color: T.ink, alpha: 0.75 * alpha });
    if (en.hp > 0) e.roundRect(bx, 338, Math.max(8, (bw * en.hp) / en.maxHp), 32, 10).fill({ color: T.danger, alpha });
    if (en.burn > 0 && en.hp > 0) e.roundRect(bx, 366, Math.min(bw, (bw * Math.min(en.burn, en.hp)) / en.maxHp), 4, 2).fill(M.fire ?? T.accent);
    setText(tx.hp, `${en.hp}/${en.maxHp}`);
    tx.hp.position.set(cx, 354);
    tx.hp.visible = !en.dead;
    tx.name.alpha = alpha;
  }

  private drawIntentIcon(e: Graphics, i: Intent, x: number, y: number): void {
    const c = i.k === "atk" || (i.k === "junk" && i.dmg) ? T.danger : T.text;
    switch (i.k) {
      case "atk":
        // A blade.
        e.poly([x - 4, y + 18, x - 14, y + 8, x + 10, y - 16, x + 16, y - 10]).fill(c);
        e.rect(x - 18, y + 6, 12, 6).fill(c);
        break;
      case "blk":
      case "shield":
        e.poly([x - 16, y - 14, x + 16, y - 14, x + 16, y + 4, x, y + 18, x - 16, y + 4]).fill(M.water ?? T.primary);
        break;
      case "buff":
        e.poly([x, y - 16, x + 16, y + 4, x + 6, y + 4, x + 6, y + 16, x - 6, y + 16, x - 6, y + 4, x - 16, y + 4]).fill(T.accent);
        break;
      case "junk":
        e.rect(x - 14, y - 14, 28, 28).fill(T.textMuted);
        break;
    }
  }

  // --- the dev bot and the autoplay test hook ------------------------------

  /** Autoplay test hook: where a sensible player taps next, in design pixels. */
  override autoplayStep(): AutoplayStep | null {
    const p = (r: { x: number; y: number; w: number; h: number }): AutoplayStep => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    const run = this.run;
    switch (this.mode) {
      case "title":
        return p(this.sdkReady ? this.playButton.bounds : this.playButton.bounds);
      case "over":
        return p(this.newRunButton.bounds);
      case "ready":
        return { x: this.game.viewWidth / 2, y: 360 };
      case "reward": {
        const i = this.pickList.length > 0 ? 0 : -1;
        return i >= 0 ? p(this.pickList[0]!.targetRect()) : p(this.skipButton.bounds);
      }
      case "rest":
        return p(this.healButton.bounds);
      case "fight": {
        if (!run?.fight || this.turn !== "player") return null;
        const f = run.fight;
        const a = greedy(run);
        if (a.t === "end") return p(this.endTurnButton.bounds);
        if (a.t !== "play") return null;
        if (this.raised !== a.hand) return p(this.handRect(a.hand));
        if (needsTarget(f, a.hand) && a.target >= 0) return p(this.enemyRect(a.target));
        return p(this.handViews[a.hand]!.targetRect());
      }
      default:
        return null;
    }
  }
}

function hashIndex(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

function intentLabel(e: EnemyState, i: Intent): string {
  const d = intentDamage(e, i);
  switch (i.k) {
    case "atk":
      return d.hits > 1 ? `Attack ${d.per}x${d.hits}` : `Attack ${d.per}`;
    case "blk":
      return `Block ${i.n}`;
    case "buff":
      return `Stronger +${i.str}`;
    case "junk":
      return i.dmg ? `Attack ${d.per} +Ash` : `Adds ${i.n} Ash`;
    case "shield":
      return `Shields all ${i.n}`;
  }
}
