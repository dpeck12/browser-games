import {
  Button,
  EndPanel,
  MuteButton,
  Particles,
  PauseButton,
  PauseMenu,
  Rng,
  Scene,
  Shake,
  HitStop,
  TeachOverlay,
  bodyStyle,
  displayFamily,
  displayStyle,
  drawIcon,
  itchLinks,
  materialOf,
  mix,
  type AutoplayStep,
  type Game,
  type GameAudio,
  type Meta,
  type TapTarget,
} from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { CHAIN_BASE_HZ, CHAIN_WORDS, chainFx, chainHz } from "./combo";
import { ComboFx } from "./combo-fx";
import { drawDecor } from "./decor-draw";
import { missInfo } from "./end-info";
import { COMBO_SFX } from "./sfx-combo";
import { DECOR, placeLucky, type Decor } from "./sim/rewards";
import { Container, Graphics, Text } from "pixi.js";
import { BUILDINGS, LEVELS_PER_BUILDING, LEVEL_COUNT, buildingOf, dailyLevel, goalText, levelOf } from "./levels";
import { BOOSTER_COST, STAT, createMeta, dailyShare, kindling, luckyFor, recordDaily, recordLoss, recordRewards, recordWin as recordMetaWin, spend, titleLine, type Booster } from "./meta";
import { Presenter, type PresenterEvent } from "./presenter";
import { buildingStage, buildingPerfect, clearedCount, nextLevel, normalise, recordWin as recordProgressWin, totalStars, unlocked, type Progress } from "./progress";
import { SFX } from "./sfx";
import { CELLS, COLS, LUCKY_KINDLING, LUCKY_MOVES, LUCKY_MOVES_KIND, ROWS, addMoves, adjacent, applyMallet, applyShuffle, applySwap, idx, isTile, newLevel, quickClear, starsFor, validSwaps, xOf, yOf, type MoveResult, type State, type Step } from "./sim/board";
import { greedy } from "./sim/bots";
import { TileLayer } from "./tile-layer";
import { glow } from "./tile-fx";
import { PALETTE, theme } from "./palette-theme";
import { drawAmbient } from "./ambient";
import { drawBoardFrame, drawPopPanel } from "./board-frame";
import { JuiceFx } from "./juice-fx";
import { LandFx } from "./land-fx";
import { drawBackdrop } from "./scenery";
import { L, LANDSCAPE_H, boardRect, cellAt, cellCentre, layoutKey } from "./layout";
import { drawMap, type MapRect } from "./map-draw";
import { burstColours, chainRingsAndPop, tileHex } from "./chain-juice";
import { MEND_HINT, STARS_HINT, STARS_LABEL, mendedLine, repairStage, showHints, upNextLine } from "./mend";
import { buildingName, drawBuilding } from "./village";
import { VillagePanel } from "./village-panel";

/**
 * title      village, Play or Continue, daily board, levels, reward
 * map        the 36 levels by building
 * playing    a level or the daily board (input open when the presenter is idle)
 * paused     the shared pause menu
 * end        win, fail or daily result
 * busy       waiting for an ad break to finish
 */
type Mode = "title" | "map" | "playing" | "paused" | "end" | "busy";

/** The repair after a level: wait, then fill the new layer in over 1.2 s (design doc 4.2); the "n of 4 mended" line follows. */
const REPAIR_DELAY_S = 0.25;
const REPAIR_S = 1.2;
const TOAST_AFTER_S = 0.5;
const TOAST_FADE_S = 0.3;
const DRAG_START = 30;
const HINT_AFTER = 6;
const FIRST_AD_AFTER_MS = 5 * 60_000;
const T = theme.colors;
const S = theme.scale;

/** One lesson per new idea: shown once, then remembered in the save. */
const LESSONS: Record<number, { id: string; text: string }> = {
  1: { id: "swap", text: "Swap two tiles to line up three" },
  3: { id: "rope", text: "Line up four to make a rope" },
  5: { id: "bell", text: "An L of five makes a bell" },
  7: { id: "frost", text: "Matches next to frost thaw it" },
  11: { id: "hearth", text: "Five in a row makes a hearth" },
  12: { id: "combo", text: "Rope plus bell: huge blast" },
};

interface RunTotals {
  matches: number;
  bestCascade: number;
  ropes: number;
  bells: number;
  hearths: number;
}

const freshTotals = (): RunTotals => ({ matches: 0, bestCascade: 0, ropes: 0, bells: 0, hearths: 0 });

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private sdkReady = false;
  private time = 0;
  private modeTime = 0;
  private progress: Progress;
  private meta: Meta;
  private st: State;
  private levelNo = 1;
  private isDaily = false;
  private readonly pres = new Presenter();
  private selected = -1;
  private cursor = idx(3, 3);
  private keysUsed = false;
  private down: { cell: number; x: number; y: number } | null = null;
  private queued: [number, number] | null = null;
  private armedMallet = false;
  private idle = 0;
  private hint: [number, number] | null = null;
  private fails = new Map<number, number>();
  private freeUsed = new Set<number>();
  private run: RunTotals = freshTotals();
  private endTimer = -1;
  private endT = 0;
  private endBuilding = -1;
  private endStageBefore = 0;
  private endLines: string[] = [];
  private notice = "";
  private noticeUntil = 0;
  private tapConsumed = false;
  private readonly sessionStart = Date.now();
  private lessonId = "";
  /** Left edge of the design area, set by layout(): x values in layout.ts are measured from it. */
  private ox = 0;
  private pauseMenuW = 0;
  private pauseMenuH = 0;
  private cleanup: Array<() => void> = [];

  private readonly teaches = new Map<string, TeachOverlay>();
  private readonly mute: MuteButton;
  private pauseMenu = new PauseMenu(theme);
  /** The pause menu is designed for 720 high: in portrait it is moved down to the stage centre and this dims the rest of the stage. */
  private readonly pauseDim = new Graphics();
  private readonly pauseButton = new PauseButton(T.text);
  private readonly breaks: RunBreaks;
  private readonly shake = new Shake(7, 0, 2.5);
  private readonly fx = new ComboFx(theme, () => this.progress.reducedMotion);
  /** This run has a lucky tile on the board; the decoration a win dropped (shown on the end panel); owned decoration ids. */
  private luckyOn = false;
  private endDecor: Decor | null = null;
  private endNext = -1;
  private decorOwned: string[] = [];
  private readonly hitStop = new HitStop();
  private readonly particles = new Particles(160);
  private readonly endPanel = new EndPanel(theme);

  private readonly backG = new Graphics();
  private readonly ambientG = new Graphics();
  private readonly juice = new JuiceFx(theme, () => this.progress.reducedMotion);
  private readonly land = new LandFx();
  private readonly world = new Container();
  private readonly boardG = new Graphics();
  private readonly tiles = new TileLayer(theme, CELLS);
  private readonly overlayG = new Graphics();
  private readonly panel = new VillagePanel(theme);
  private readonly hud = new Container();
  private readonly titleLayer = new Container();
  private readonly mapLayer = new Container();
  private readonly endLayer = new Container();
  private readonly endG = new Graphics();
  private readonly mapG = new Graphics();
  private readonly starsG = new Graphics();
  private readonly mapLabels: Text[] = [];
  private readonly mapNumbers: Text[] = [];
  private mapRects: MapRect[] = [];
  /** The stage shape the scene is laid out for (see `layoutKey`). */
  private laidOut = layoutKey(L);

  private readonly titleText = new Text({ text: "Hearthwick", style: displayStyle(theme, S.title, { fill: T.accent }) });
  private readonly tagline = new Text({ text: MEND_HINT, style: bodyStyle(theme, S.body, { wordWrap: true, wordWrapWidth: L.WRAP }) });
  private readonly streakText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, wordWrap: true, wordWrapWidth: L.WRAP }) });
  private readonly kindlingText = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.text }) });
  private readonly saveNote = new Text({ text: "Progress can't be saved in this browser", style: bodyStyle(theme, S.caption, { fill: T.danger }) });
  private readonly levelText = new Text({ text: "", style: displayStyle(theme, S.button, { fill: T.text }) });
  private readonly movesText = new Text({ text: "", style: displayStyle(theme, S.heading, { fill: T.accent }) });
  private readonly goalLines = new Text({ text: "", style: bodyStyle(theme, S.body, { lineHeight: 40 }) });
  private readonly scoreText = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.text }) });
  private readonly hintText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, wordWrap: true, wordWrapWidth: L.WRAP }) });
  private readonly starsLabel = new Text({ text: STARS_LABEL, style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "right" }) });
  private readonly mendToast = new Text({ text: "", style: displayStyle(theme, S.button, { fill: T.accent, align: "center" }) });
  private readonly noticeText = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.accent, align: "center" }) });
  private readonly boosterPrices: Text[] = [];
  private readonly mapTitle = new Text({ text: "Levels", style: displayStyle(theme, S.heading, { fill: T.accent }) });
  private readonly mapStars = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.textMuted }) });
  private readonly endTitle = new Text({ text: "", style: displayStyle(theme, S.heading, { fill: T.accent }) });
  private readonly endBody = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 40, wordWrap: true, wordWrapWidth: 560 }) });

  private readonly playButton = new Button(theme, "Play", "primary", 400);
  private readonly levelsButton = new Button(theme, "Levels", "secondary", 400);
  private readonly dailyButton = new Button(theme, "Daily board", "secondary", 400);
  private readonly rewardButton = new Button(theme, "Claim Kindling", "secondary", 400);
  private readonly motionButton = new Button(theme, "Reduced motion: off", "secondary", 400);
  private readonly backButton = new Button(theme, "Back", "secondary", 220);
  private readonly mallet = new Button(theme, "Mallet", "secondary", 172);
  private readonly shuffle = new Button(theme, "Shuffle", "secondary", 172);
  private readonly extra = new Button(theme, "+3 moves", "secondary", 172);
  private readonly nextButton = new Button(theme, "Next level", "primary", 300);
  private readonly againButton = new Button(theme, "Try again", "primary", 270);
  private readonly replayButton = new Button(theme, "Replay", "secondary", 240);
  private readonly bonusButton = new Button(theme, "+3 moves", "secondary", 320);
  private readonly shareButton = new Button(theme, "Share", "secondary", 240);
  private readonly homeButton = new Button(theme, "Home", "secondary", 180);

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.breaks = new RunBreaks(portal, 3, 120_000);
    this.progress = normalise(game.storage.get<unknown>("progress", null));
    this.meta = createMeta(game.storage);
    this.st = newLevel(levelOf(nextLevel(this.progress)));
    this.pres.instant = this.progress.reducedMotion;
    this.pres.sync(this.st);
    for (const l of Object.values(LESSONS)) this.teaches.set(l.id, new TeachOverlay(game.storage, `hw-${l.id}`, { color: T.text, textColor: T.text, panelColor: T.surface, fontFamily: displayFamily(theme) }));
    this.refreshDecor();
    this.build();
  }

  override enter(): void {
    const onVis = (): void => {
      if (document.hidden && this.mode === "playing") this.pause();
    };
    document.addEventListener("visibilitychange", onVis);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", onVis));
    this.toTitle();
  }

  override exit(): void {
    for (const f of this.cleanup) f();
    this.cleanup = [];
  }

  /** Call once the portal SDK is ready; saves may now come from the portal's own backend. */
  markReady(): void {
    this.progress = normalise(this.game.storage.get<unknown>("progress", null));
    this.meta = createMeta(this.game.storage);
    this.refreshDecor();
    this.pres.instant = this.progress.reducedMotion;
    this.sdkReady = true;
    if (this.mode === "title") this.refreshTitle();
  }

  // --- input surface for tests -----------------------------------------------------------------------------------------

  override tapTargets(): TapTarget[] {
    if (this.mode === "playing") return [{ ...this.boardRect(), label: "board" }];
    if (this.mode === "map") return this.mapRects.filter((r) => unlocked(this.progress, r.n)).map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, label: `Level ${r.n}` }));
    return [];
  }

  /** The bot press for the autoplay test: select the greedy swap's first tile, then its second. */
  override autoplayStep(): AutoplayStep | null {
    if (this.mode !== "playing") return null;
    const idleSpot = L.portrait ? { x: this.ox + L.W / 2, y: L.BY - 22 } : { x: this.ox + L.BX + L.BOARD + 22, y: 300 };
    if (this.pres.busy || this.st.status !== "playing") return idleSpot;
    const move = this.plannedMove();
    if (!move) return idleSpot;
    const cell = this.selected === move[0] ? move[1] : move[0];
    const c = this.cellCentre(cell);
    return { x: c.x, y: c.y };
  }

  private plannedMove(): [number, number] | null {
    return greedy(this.st, new Rng(1));
  }

  // --- frame -----------------------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.mode !== "paused") {
      this.time += dt;
      this.modeTime += dt;
    }
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    this.tapConsumed = false;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.tapConsumed = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    const lesson = this.teaches.get(this.lessonId);
    if (lesson && input.pointerPressed && lesson.skipContains(p)) {
      lesson.skip();
      this.tapConsumed = true;
    }
    const onPause = input.pointerPressed && this.mode === "playing" && this.pauseButton.contains(p);
    if (onPause) this.tapConsumed = true;
    let justPaused = false;
    if (this.mode === "playing" && (onPause || input.wasPressed("Escape") || input.wasPressed("KeyP") || this.game.blocked)) {
      this.pause();
      justPaused = true;
    }
    this.pauseButton.root.visible = this.mode === "playing";
    const tap = input.pointerPressed && !this.tapConsumed;

    switch (this.mode) {
      case "paused":
        if (!justPaused) {
          if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
          else if (input.pointerPressed && !this.tapConsumed) {
            const choice = this.pauseMenu.tapAt({ x: p.x, y: p.y - this.pauseMenu.root.y });
            if (choice === "resume") this.resume();
            else if (choice === "home") this.goHome();
          }
        }
        this.draw();
        return;
      case "title":
        if (tap) this.titleTap(p);
        break;
      case "map":
        if (tap) this.mapTap(p);
        break;
      case "playing":
        this.updatePlaying(dt, p, tap);
        break;
      case "end":
        if (tap && this.modeTime > 0.4) this.endTap(p);
        break;
      case "busy":
        break;
    }
    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.juice.update(dt);
    this.fx.update(dt);
    drawAmbient(this.ambientG, this.progress.reducedMotion ? 0 : this.time, this.game.viewWidth, this.progress.reducedMotion, L.H);
    this.draw();
  }

  private refreshDecor(): void {
    this.decorOwned = DECOR.filter((d) => this.meta.has(d.id)).map((d) => d.id);
  }

  override resize(): void {
    if (layoutKey(L) !== this.laidOut) this.relayout();
    else this.layout();
  }

  private updatePlaying(dt: number, p: { x: number; y: number }, tap: boolean): void {
    const input = this.game.input;
    const stop = this.hitStop.scale(dt);
    const real = dt * stop * this.fx.timeScale(dt);
    for (const ev of this.pres.update(real)) this.onPresenter(ev);
    const free = !this.pres.busy && this.endTimer < 0 && this.st.status === "playing";
    if (this.endTimer >= 0) {
      this.endTimer -= dt;
      if (this.endTimer < 0) this.showEnd();
      return;
    }
    // Boosters and the board.
    if (tap) {
      if (free && this.boosterTap(p)) return;
      this.boardPress(p, free);
    } else if (input.released) this.down = null;
    else if (this.down) this.dragMove(p);
    this.keyboard(free);
    // Hint: after HINT_AFTER seconds of waiting, or at once for a lesson.
    if (free) {
      this.idle += dt;
      const lesson = this.teaches.get(this.lessonId);
      if (!this.hint && (this.idle > HINT_AFTER || lesson?.active)) this.hint = this.bestHint();
    }
    const lesson = this.teaches.get(this.lessonId);
    if (lesson) {
      lesson.root.visible = lesson.active && free;
      if (lesson.root.visible) lesson.update(dt);
    }
    // A queued second tap runs when the board is still.
    if (free && this.queued) {
      const [a, b] = this.queued;
      this.queued = null;
      this.trySwap(a, b);
    }
    if (this.time > this.noticeUntil) this.noticeText.text = "";
  }

  private onPresenter(ev: PresenterEvent): void {
    switch (ev.type) {
      case "swap":
        this.audio.play(SFX.swap);
        break;
      case "invalid":
        this.audio.play(SFX.invalid);
        break;
      case "pop": {
        const s = ev.step;
        if (s.cascade === 0) {
          this.audio.play(SFX.lantern);
          for (const c of s.cleared) this.burst(c, materialOf(theme, "gold"), 10);
          break;
        }
        this.chainFeedback(s);
        if (s.fired.length > 0) {
          this.audio.play(SFX.whoosh);
          if (!this.progress.reducedMotion) {
            this.shake.add(0.6);
            this.hitStop.trigger(0.04);
          }
          if (typeof navigator !== "undefined" && "vibrate" in navigator && !this.audio.muted) navigator.vibrate(10);
        }
        if (s.made.length > 0) this.audio.play(SFX.chime);
        if (s.frostHit.length > 0) this.audio.play(SFX.thaw);
        break;
      }
      case "shuffle":
        this.say("Shuffling");
        break;
      case "done":
        this.onSettled();
        break;
      case "fall":
        this.land.fall(ev.step, this.time);
        break;
    }
  }

  /** Sound, particles, shake, flash, slow-mo and words for one step of a chain (combo.ts holds the numbers). */
  private chainFeedback(s: Step): void {
    const fx = chainFx(s.cascade, this.progress.reducedMotion);
    this.audio.play(COMBO_SFX.note, { pitch: chainHz(s.cascade) / CHAIN_BASE_HZ });
    const each = Math.max(3, Math.min(Math.round(fx.perTile * 1.6), Math.floor(130 / Math.max(1, s.cleared.length))));
    for (const c of s.cleared) this.burst(c, this.pres.vis[c] ? tileHex(this.pres.vis[c]!.kind) : T.accent, each, fx.sizeMax, s.cascade);
    chainRingsAndPop(this.juice, s, L.CELL, (i) => this.cellCentre(i), (i) => this.pres.vis[i]?.kind);
    if (fx.label) this.fx.show(fx.label);
    if (CHAIN_WORDS.some((w) => w.from === s.cascade)) this.audio.play(COMBO_SFX.word);
    this.shake.add(fx.shake);
    this.hitStop.trigger(fx.pause);
    // A warm glow over the board for a chain of 4 and up (chainFx) and whenever a special tile is made or goes off.
    this.fx.flash(Math.max(fx.flash, s.fired.length > 0 ? 0.32 : s.made.length > 0 ? 0.22 : 0));
    this.fx.slow(fx.slow);
    if (s.combo) {
      this.audio.play(COMBO_SFX.combo);
      this.fx.show(s.combo);
    }
    for (const l of s.lucky) {
      this.audio.play(COMBO_SFX.lucky);
      this.fx.show("Lucky!", l.reward === LUCKY_MOVES_KIND ? `+${LUCKY_MOVES} moves` : `+${LUCKY_KINDLING} Kindling`);
      this.burst(l.i, materialOf(theme, "gold"), 18, 10, 4);
      const c = this.cellCentre(l.i);
      this.juice.pop(c.x, c.y - 20, l.reward === LUCKY_MOVES_KIND ? `+${LUCKY_MOVES} moves` : `+${LUCKY_KINDLING} Kindling`, 1.4, PALETTE.glow);
    }
  }

  /** A burst in the tile's own colour; later chain steps are hotter and faster (chain-juice.ts has the colours). */
  private burst(cell: number, colour: string, count: number, sizeMax = 7, step = 1): void {
    if (this.progress.reducedMotion) return;
    const c = this.cellCentre(cell);
    this.particles.burst(c.x, c.y, { count, colors: burstColours(colour, step), speed: [70, 220 + 30 * Math.min(6, step)], size: [3.5, sizeMax * 1.25], life: [0.35, 0.8], gravity: 380 });
  }

  /** The presenter has caught up with the sim: check for the end of the level. */
  private onSettled(): void {
    if (this.st.status !== "playing") this.endTimer = this.progress.reducedMotion ? 0.05 : 0.6;
    else this.idle = 0;
  }

  // --- board input -------------------------------------------------------------------------------------------------------

  private boardRect(): { x: number; y: number; w: number; h: number } {
    return boardRect(L, this.ox);
  }

  private cellCentre(i: number): { x: number; y: number } {
    return cellCentre(L, this.ox, i);
  }

  private cellAt(p: { x: number; y: number }): number {
    return cellAt(L, this.ox, p);
  }

  private boardPress(p: { x: number; y: number }, free: boolean): void {
    const cell = this.cellAt(p);
    if (cell < 0) return;
    const playing = this.st.status === "playing" && this.endTimer < 0;
    if (!playing) return;
    if (this.armedMallet) {
      if (free || !this.pres.busy) this.useMallet(cell);
      return;
    }
    this.cursor = cell;
    this.down = { cell, x: p.x, y: p.y };
    this.pick(cell);
  }

  /** Tap logic shared by pointer and keyboard: select, deselect, swap with a neighbour, or move the selection. */
  private pick(cell: number): void {
    if (this.selected === -1) {
      this.selected = cell;
      this.audio.play(SFX.select);
    } else if (this.selected === cell) this.selected = -1;
    else if (adjacent(this.selected, cell)) {
      const a = this.selected;
      this.selected = -1;
      if (this.pres.busy) {
        // One buffered swap; a second one is dropped.
        if (!this.queued) this.queued = [a, cell];
      } else this.trySwap(a, cell);
    } else {
      this.selected = cell;
      this.audio.play(SFX.select);
    }
  }

  /** While the pointer is down on a tile, a pull of more than DRAG_START units toward a neighbour swaps them. */
  private dragMove(p: { x: number; y: number }): void {
    if (!this.down || this.pres.busy) return;
    const dx = p.x - this.down.x;
    const dy = p.y - this.down.y;
    if (Math.hypot(dx, dy) < DRAG_START) return;
    const from = this.down.cell;
    const to = Math.abs(dx) > Math.abs(dy) ? idx(xOf(from) + Math.sign(dx), yOf(from)) : idx(xOf(from), yOf(from) + Math.sign(dy));
    this.down = null;
    if (xOf(from) + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0) < 0 || xOf(from) + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0) >= COLS) return;
    if (to < 0 || to >= CELLS) return;
    this.selected = -1;
    this.trySwap(from, to);
  }

  private keyboard(free: boolean): void {
    const input = this.game.input;
    let c = this.cursor;
    if (input.wasPressed("ArrowLeft") && xOf(c) > 0) c--;
    if (input.wasPressed("ArrowRight") && xOf(c) < COLS - 1) c++;
    if (input.wasPressed("ArrowUp") && yOf(c) > 0) c -= COLS;
    if (input.wasPressed("ArrowDown") && yOf(c) < ROWS - 1) c += COLS;
    if (c !== this.cursor) this.keysUsed = true;
    this.cursor = c;
    if ((input.wasPressed("Space") || input.wasPressed("Enter")) && free) this.pick(this.cursor);
  }

  private trySwap(a: number, b: number): void {
    if (this.st.status !== "playing") return;
    const r = applySwap(this.st, a, b);
    this.idle = 0;
    this.hint = null;
    if (!r.valid) {
      this.pres.bounce(a, b);
      this.say("No match there");
      return;
    }
    this.afterMove(r);
    const lesson = this.teaches.get(this.lessonId);
    lesson?.complete();
  }

  private afterMove(r: MoveResult): void {
    if (r.delta.luckyKindling > 0) this.meta.bump(STAT.kindlingBonus, r.delta.luckyKindling);
    this.run.matches += r.delta.tiles;
    this.run.bestCascade = Math.max(this.run.bestCascade, r.delta.bestCascade);
    this.run.ropes += r.delta.ropes;
    this.run.bells += r.delta.bells;
    this.run.hearths += r.delta.hearths;
    this.pres.play(r, this.st);
  }

  private bestHint(): [number, number] | null {
    const swaps = validSwaps(this.st);
    let best: [number, number] | null = null;
    let score = -1;
    for (const [a, b] of swaps) {
      const s = quickClear(this.st, a, b);
      if (s > score) {
        score = s;
        best = [a, b];
      }
    }
    // A lesson points at its planted swap.
    const lesson = LESSONS[this.levelNo];
    if (lesson && this.teaches.get(lesson.id)?.active) return this.lessonSwap() ?? best;
    return best;
  }

  /** The swap a lesson shows: the planted one on a teaching board, otherwise the best one. */
  private lessonSwap(): [number, number] | null {
    const plant = this.st.level.plant;
    if (plant === "combo") return [idx(2, 5), idx(3, 5)];
    if (plant === "rope" || plant === "hearth") return [idx(2, 4), idx(2, 5)];
    if (plant === "bell") return [idx(3, 5), idx(2, 5)];
    return greedy(this.st, new Rng(1));
  }

  // --- boosters --------------------------------------------------------------------------------------------------------

  private boosterTap(p: { x: number; y: number }): boolean {
    if (!this.boostersOpen()) return false;
    const pairs: Array<[Button, Booster]> = [[this.mallet, "mallet"], [this.shuffle, "shuffle"], [this.extra, "moves"]];
    for (const [b, id] of pairs) {
      if (!b.contains(p)) continue;
      if (kindling(this.meta) < BOOSTER_COST[id]) {
        this.say("Not enough Kindling");
        return true;
      }
      if (id === "mallet") {
        this.armedMallet = !this.armedMallet;
        this.say(this.armedMallet ? "Tap a tile to clear it" : "");
        this.selected = -1;
      } else if (id === "shuffle") {
        if (spend(this.meta, "shuffle") && applyShuffle(this.st)) {
          this.audio.play(SFX.coin);
          this.pres.sync(this.st);
          this.say("Shuffled");
        }
      } else if (spend(this.meta, "moves")) {
        addMoves(this.st, 3);
        this.audio.play(SFX.coin);
        this.say("+3 moves");
      }
      return true;
    }
    return false;
  }

  /** Boosters and Kindling appear with the daily reward, after the first building (design doc 2.1). */
  private boostersOpen(): boolean {
    return !this.isDaily && clearedCount(this.progress) >= LEVELS_PER_BUILDING;
  }

  private useMallet(cell: number): void {
    if (!isTile(this.st.kind[cell]!)) return;
    if (!spend(this.meta, "mallet")) {
      this.armedMallet = false;
      return;
    }
    this.armedMallet = false;
    const r = applyMallet(this.st, cell);
    if (r.valid) this.afterMove(r);
    this.say("");
  }

  // --- flow ------------------------------------------------------------------------------------------------------------

  private say(text: string): void {
    this.noticeText.text = text;
    this.noticeUntil = this.time + 1.6;
  }

  private pause(): void {
    this.mode = "paused";
    this.armedMallet = false;
    this.down = null;
    this.portal.gameplayStop();
    this.pauseMenu.show(this.isDaily ? "Daily board" : `Level ${this.levelNo}`);
  }

  private resume(): void {
    this.mode = "playing";
    this.pauseMenu.hide();
    this.portal.gameplayStart();
  }

  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  private placePauseMenu(): void {
    const vw = this.game.viewWidth;
    if (vw === this.pauseMenuW && L.H === this.pauseMenuH) return;
    this.pauseMenuW = vw;
    this.pauseMenuH = L.H;
    const old = this.pauseMenu;
    const wasOpen = old.visible;
    const at = this.root.children.indexOf(old.root);
    this.pauseMenu = new PauseMenu(theme, { w: vw, h: LANDSCAPE_H });
    const oy = Math.round((L.H - LANDSCAPE_H) / 2);
    this.pauseMenu.root.y = oy;
    const dim = this.pauseDim.clear();
    if (oy > 0) {
      dim.rect(-640, 0, vw + 1280, oy).fill({ color: T.overlay, alpha: 0.75 });
      dim.rect(-640, oy + LANDSCAPE_H, vw + 1280, L.H - oy - LANDSCAPE_H).fill({ color: T.overlay, alpha: 0.75 });
    }
    if (wasOpen) this.pauseMenu.show(this.isDaily ? "Daily board" : `Level ${this.levelNo}`);
    if (at >= 0) {
      this.root.removeChild(old.root);
      this.root.addChildAt(this.pauseMenu.root, at);
    }
  }

  private setLayers(mode: "title" | "map" | "play" | "end"): void {
    this.titleLayer.visible = mode === "title";
    this.mapLayer.visible = mode === "map";
    this.world.visible = mode === "play" || mode === "end";
    this.hud.visible = mode === "play";
    this.endLayer.visible = mode === "end";
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.armedMallet = false;
    this.selected = -1;
    this.endTimer = -1;
    this.portal.gameplayStop();
    this.endPanel.hide();
    this.setLayers("title");
    this.refreshTitle();
    this.layout();
  }

  private refreshTitle(): void {
    const cleared = clearedCount(this.progress);
    this.playButton.setText(cleared === 0 ? "Play" : "Continue");
    this.streakText.text = titleLine(this.meta, cleared >= LEVELS_PER_BUILDING);
    this.kindlingText.text = `Kindling: ${kindling(this.meta)}`;
    const reward = this.meta.rewardToday();
    const late = cleared >= LEVELS_PER_BUILDING;
    this.levelsButton.root.visible = cleared >= 1;
    this.dailyButton.root.visible = late;
    this.rewardButton.root.visible = late && reward.available;
    this.rewardButton.setText(`Claim ${reward.amount} Kindling`);
    this.kindlingText.visible = late;
    this.motionButton.setText(this.progress.reducedMotion ? "Reduced motion: on" : "Reduced motion: off");
    this.saveNote.visible = !this.game.storage.persistent;
    this.streakText.visible = cleared >= 1 || this.meta.streak().count > 0;
  }

  private titleTap(p: { x: number; y: number }): void {
    if (this.playButton.contains(p)) void this.startLevel(nextLevel(this.progress), false);
    else if (this.levelsButton.root.visible && this.levelsButton.contains(p)) this.toMap();
    else if (this.dailyButton.root.visible && this.dailyButton.contains(p)) void this.startDaily();
    else if (this.rewardButton.root.visible && this.rewardButton.contains(p)) {
      const got = this.meta.claimReward();
      if (got !== null) {
        this.audio.play(SFX.coin);
        this.say(`+${got} Kindling`);
      }
      this.refreshTitle();
    } else if (this.motionButton.contains(p)) {
      this.progress.reducedMotion = !this.progress.reducedMotion;
      this.pres.instant = this.progress.reducedMotion;
      this.save();
      this.refreshTitle();
    }
  }

  private toMap(): void {
    this.mode = "map";
    this.modeTime = 0;
    this.setLayers("map");
    this.mapStars.text = `Stars ${totalStars(this.progress)} of ${LEVEL_COUNT * 3}`;
    this.layout();
  }

  private mapTap(p: { x: number; y: number }): void {
    if (this.backButton.contains(p)) {
      this.toTitle();
      return;
    }
    for (const r of this.mapRects) {
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h && unlocked(this.progress, r.n)) {
        void this.startLevel(r.n, false);
        return;
      }
    }
  }

  /** Start a level. `withBreak` asks the run-break logic first (after a cleared level, never in the first 5 minutes). */
  private async startLevel(n: number, withBreak: boolean): Promise<void> {
    if (withBreak && Date.now() - this.sessionStart >= FIRST_AD_AFTER_MS) {
      this.mode = "busy";
      await this.breaks.beforeNextRun();
    }
    this.isDaily = false;
    this.levelNo = n;
    this.begin(newLevel(levelOf(n)));
  }

  private async startDaily(): Promise<void> {
    this.isDaily = true;
    this.levelNo = 0;
    this.begin(newLevel(dailyLevel(this.meta.daily().seed)));
  }

  private begin(state: State): void {
    this.st = state;
    this.luckyOn = false;
    if (!this.isDaily) {
      const lucky = luckyFor(this.meta, state.level.id, state.level.plant !== undefined);
      this.luckyOn = placeLucky(state, lucky.reward, lucky.counter) >= 0;
    }
    this.pres.instant = this.progress.reducedMotion;
    this.pres.sync(state);
    this.land.clear();
    this.juice.clear();
    this.tiles.clear();
    this.selected = -1;
    this.queued = null;
    this.down = null;
    this.armedMallet = false;
    this.idle = 0;
    this.hint = null;
    this.endTimer = -1;
    this.run = freshTotals();
    this.mode = "playing";
    this.modeTime = 0;
    this.endPanel.hide();
    this.setLayers("play");
    this.portal.gameplayStart();
    this.noticeText.text = "";
    this.lessonId = "";
    const lesson = this.isDaily ? undefined : LESSONS[this.levelNo];
    if (lesson) this.lessonId = lesson.id;
    this.layout();
    this.startLesson();
    if (this.luckyOn) this.say("A lucky tile is on the board");
  }

  /** The ghost hand for this level's lesson, aimed at the cells' current places (so also after a layout change). */
  private startLesson(): void {
    const lesson = this.isDaily ? undefined : LESSONS[this.levelNo];
    const overlay = lesson ? this.teaches.get(lesson.id) : undefined;
    const swap = this.lessonSwap();
    if (lesson && overlay && swap) overlay.start([{ kind: "drag", from: this.cellCentre(swap[0]), to: this.cellCentre(swap[1]), label: lesson.text }]);
  }

  private showEnd(): void {
    this.portal.gameplayStop();
    this.mode = "end";
    this.modeTime = 0;
    this.endT = 0;
    this.endLines = [];
    this.endBuilding = -1;
    this.endNext = -1;
    this.endDecor = null;
    this.mendToast.visible = false;
    const st = this.st;
    const links = import.meta.env.VITE_PORTAL === "itch" ? itchLinks("hearthwick") : [];
    this.setLayers("end");
    for (const b of [this.nextButton, this.againButton, this.replayButton, this.bonusButton, this.shareButton, this.homeButton]) b.root.visible = false;
    if (this.isDaily) {
      const r = recordDaily(this.meta, st.score, { tiles: this.run.matches, bestCascade: this.run.bestCascade, ropes: this.run.ropes, hearths: this.run.hearths });
      this.audio.play(SFX.win);
      this.endTitle.text = "Daily board done";
      this.endBody.text = [`Score ${st.score}`, ...r.lines.slice(0, 3)].join("\n");
      this.endPanel.show(null, links);
      for (const b of [this.againButton, this.shareButton, this.homeButton]) b.root.visible = true;
      this.againButton.setText("Try again");
    } else if (st.status === "won") {
      const n = this.levelNo;
      const b = buildingOf(n);
      this.endBuilding = b;
      this.endStageBefore = buildingStage(this.progress, b);
      const stars = starsFor(st);
      recordProgressWin(this.progress, n, stars, st.score);
      this.save();
      const stage = buildingStage(this.progress, b);
      const done = stage === LEVELS_PER_BUILDING && this.endStageBefore < LEVELS_PER_BUILDING;
      const lines = recordMetaWin(
        this.meta,
        { stars, buildingDone: stage === LEVELS_PER_BUILDING, buildingPerfect: buildingPerfect(this.progress, b), matches: this.run.matches, bestCascade: this.run.bestCascade, ropes: this.run.ropes, hearths: this.run.hearths, cleared: clearedCount(this.progress), stars3Total: this.progress.stars.filter((s) => s === 3).length },
        b,
      );
      this.endDecor = recordRewards(this.meta, n, this.luckyOn);
      if (this.endDecor) {
        this.refreshDecor();
        lines.unshift(`New: ${this.endDecor.name}`);
      }
      this.endNext = n < LEVEL_COUNT ? buildingOf(n + 1) : -1;
      this.fails.delete(n);
      this.breaks.runEnded();
      this.audio.play(SFX.win);
      if (this.endDecor) this.audio.play(COMBO_SFX.decor);
      if (done) this.audio.play(SFX.lit);
        this.endTitle.text = "Level cleared";
      this.mendToast.text = mendedLine(b, stage);
      this.mendToast.visible = true;
      this.endBody.text = [`Moves left ${st.movesLeft}   Score ${st.score}`, ...lines.filter((l) => !l.endsWith("is mended and lit"))].slice(0, 3).join("\n");
      this.endPanel.show({ label: n >= LEVEL_COUNT ? "The whole village is lit" : upNextLine(n + 1), fraction: n >= LEVEL_COUNT ? 1 : buildingStage(this.progress, this.endNext) / LEVELS_PER_BUILDING }, links);
      this.nextButton.root.visible = n < LEVEL_COUNT;
      this.replayButton.root.visible = stars < 3;
      this.homeButton.root.visible = true;
      this.nextButton.setText(n < LEVEL_COUNT ? "Next level" : "Next level");
    } else {
      const n = this.levelNo;
      const fails = (this.fails.get(n) ?? 0) + 1;
      this.fails.set(n, fails);
      const lines = recordLoss(this.meta, this.run.matches, this.run.bestCascade);
      this.audio.play(SFX.fail);
      this.endTitle.text = "Out of moves";
      const miss = missInfo(st);
      this.endBody.text = [miss.line, miss.movesLine, ...lines.slice(0, 2)].filter((l) => l !== "").join("\n");
      this.endPanel.show(miss.bar, links);
      this.againButton.root.visible = true;
      this.againButton.setText("Try again");
      this.homeButton.root.visible = true;
      const freeHelp = fails >= 3 && !this.freeUsed.has(n);
      this.bonusButton.root.visible = freeHelp || this.portal.hasAds;
      this.bonusButton.setText(freeHelp ? "Free +3 moves" : "+3 moves");
      this.bonusButton.setVideoIcon(!freeHelp && this.portal.hasAds);
    }
    this.layout();
  }

  private endTap(p: { x: number; y: number }): void {
    const link = this.endPanel.linkAt(p);
    if (link) {
      window.open(link.url, "_blank", "noopener,noreferrer");
      return;
    }
    const vis = (b: Button): boolean => b.root.visible && b.contains(p);
    if (vis(this.homeButton)) this.toTitle();
    else if (vis(this.nextButton)) void this.startLevel(Math.min(LEVEL_COUNT, this.levelNo + 1), true);
    else if (vis(this.replayButton)) void this.startLevel(this.levelNo, true);
    else if (vis(this.againButton)) void (this.isDaily ? this.startDaily() : this.startLevel(this.levelNo, true));
    else if (vis(this.bonusButton)) void this.grantMoves();
    else if (vis(this.shareButton)) void this.share();
  }

  /** The fail screen's +3 moves: free after three fails in a row on a level (once), otherwise a rewarded ad where the portal has ads. */
  private async grantMoves(): Promise<void> {
    const n = this.levelNo;
    const free = (this.fails.get(n) ?? 0) >= 3 && !this.freeUsed.has(n);
    if (free) this.freeUsed.add(n);
    else {
      this.mode = "busy";
      const ok = await this.portal.rewardedBreak();
      if (!ok) {
        this.mode = "end";
        this.endBody.text = "No ad available";
        this.bonusButton.root.visible = false;
        return;
      }
    }
    addMoves(this.st, 3);
    this.endTimer = -1;
    this.mode = "playing";
    this.endPanel.hide();
    this.setLayers("play");
    this.portal.gameplayStart();
    this.layout();
  }

  private async share(): Promise<void> {
    const text = dailyShare(this.meta, this.st.score, this.run.bestCascade);
    try {
      if (typeof navigator.share === "function" && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        this.shareButton.setText("Copied");
        setTimeout(() => this.shareButton.setText("Share"), 1800);
      }
    } catch {
      this.endBody.text = `${text}\n(Copy it from here)`;
    }
  }

  private save(): void {
    this.game.storage.set("progress", this.progress);
  }

  // --- layout ----------------------------------------------------------------------------------------------------------

  private build(): void {
    this.backG.label = "back";
    for (let i = 0; i < BUILDINGS.length; i++) {
      const t = new Text({ text: buildingName(i), style: bodyStyle(theme, S.caption, { fill: T.text }) });
      t.anchor.set(0, 0);
      this.mapLabels.push(t);
    }
    for (let n = 1; n <= LEVEL_COUNT; n++) {
      const t = new Text({ text: String(n), style: displayStyle(theme, S.button, { fill: T.text }) });
      t.anchor.set(0.5);
      this.mapNumbers.push(t);
    }
    for (let i = 0; i < 3; i++) {
      const t = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center" }) });
      t.anchor.set(0.5, 0);
      this.boosterPrices.push(t);
    }
    this.titleText.anchor.set(0, 0);
    this.saveNote.anchor.set(0.5, 0);
    this.noticeText.anchor.set(0.5);
    this.endTitle.anchor.set(0.5);
    this.endBody.anchor.set(0.5, 0);
    this.starsLabel.anchor.set(1, 0);
    this.mendToast.anchor.set(0.5);
    this.mendToast.visible = false;

    this.titleLayer.addChild(this.titleText, this.tagline, this.streakText, this.kindlingText, this.saveNote, this.playButton.root, this.levelsButton.root, this.dailyButton.root, this.rewardButton.root, this.motionButton.root);
    this.mapLayer.addChild(this.mapG, this.mapTitle, this.mapStars, this.backButton.root, ...this.mapLabels, ...this.mapNumbers);
    this.hud.addChild(this.levelText, this.movesText, this.goalLines, this.hintText, this.scoreText, this.starsLabel, this.starsG, this.mallet.root, this.shuffle.root, this.extra.root, ...this.boosterPrices, this.noticeText);
    for (const t of this.teaches.values()) this.hud.addChild(t.root);
    this.hud.addChild(this.pauseButton.root);
    this.world.addChild(this.boardG, this.tiles.root, this.overlayG, this.particles.root, this.juice.root, this.fx.root);
    this.endLayer.addChild(this.endG, this.endTitle, this.mendToast, this.endBody, this.endPanel.root, this.nextButton.root, this.againButton.root, this.replayButton.root, this.bonusButton.root, this.shareButton.root, this.homeButton.root);
    this.root.addChild(this.backG, this.ambientG, this.panel.root, this.world, this.hud, this.titleLayer, this.mapLayer, this.endLayer, this.pauseDim, this.pauseMenu.root, this.mute.root);
    this.setLayers("title");
  }

  private layout(): void {
    const vw = this.game.viewWidth;
    const ox = Math.round((vw - L.W) / 2);
    this.ox = ox;
    this.laidOut = layoutKey(L);
    const mute = L.MUTE;
    this.mute.place(mute.fromViewRight ? vw - mute.x : ox + mute.x, mute.y);
    this.placePauseMenu();
    // Title. Buttons are placed by their centre.
    const tt = L.TITLE;
    this.titleText.anchor.set(tt.centre ? 0.5 : 0, 0);
    this.titleText.position.set(ox + tt.x, tt.y);
    for (const t of [this.tagline, this.streakText]) {
      t.anchor.set(L.portrait ? 0.5 : 0, 0);
      t.style.align = L.portrait ? "center" : "left";
      t.style.wordWrapWidth = L.WRAP;
    }
    this.hintText.style.wordWrapWidth = L.WRAP;
    this.tagline.position.set(ox + L.TAGLINE.x, L.TAGLINE.y);
    this.streakText.position.set(ox + L.STREAK.x, L.STREAK.y);
    this.saveNote.position.set(ox + L.SAVE_NOTE.x, L.SAVE_NOTE.y);
    const tb = L.TITLE_BUTTONS;
    this.playButton.place(ox + tb.x, tb.play);
    this.levelsButton.place(ox + tb.x, tb.levels);
    this.dailyButton.place(ox + tb.x, tb.daily);
    this.rewardButton.place(ox + tb.x, tb.reward);
    this.kindlingText.anchor.set(L.KINDLING.right ? 1 : 0, 0);
    this.kindlingText.position.set(ox + L.KINDLING.x, L.KINDLING.y);
    this.motionButton.setWidth(L.MOTION.w);
    this.motionButton.place(ox + L.MOTION.x, L.MOTION.y);
    // Map.
    const mp = L.MAP;
    this.mapTitle.position.set(ox + mp.title.x, mp.title.y);
    this.backButton.place(ox + mp.back.x, mp.back.y);
    this.mapStars.position.set(ox + mp.stars.x, mp.stars.y);
    // Play HUD.
    this.levelText.position.set(ox + L.LEVEL.x, L.LEVEL.y);
    this.movesText.position.set(ox + L.MOVES.x, L.MOVES.y);
    this.pauseButton.place(ox + L.PAUSE.x, L.PAUSE.y);
    this.goalLines.position.set(ox + L.GOALS.x, L.GOALS.y);
    this.scoreText.anchor.set(L.SCORE.right ? 1 : 0, 0);
    this.scoreText.position.set(ox + L.SCORE.x, L.SCORE.y);
    this.noticeText.position.set(ox + L.NOTICE.x, L.NOTICE.y);
    const bs = [this.mallet, this.shuffle, this.extra];
    bs.forEach((b, i) => {
      b.setWidth(L.BOOST_W);
      b.place(ox + L.BOOST.xs[i]!, L.BOOST.y);
    });
    this.boosterPrices.forEach((t, i) => t.position.set(ox + L.BOOST.xs[i]!, L.BOOST.priceY));
    for (const t of this.teaches.values()) t.placeSkip(ox + L.SKIP.x, L.SKIP.y, L.SKIP.w);
    this.fx.place(this.boardRect());
    this.layoutEnd();
    this.drawStatic();
  }

  /** The stage shape changed (rotation, resize across the 9:16 steps). A level in progress is paused, then every screen is laid out again. */
  private relayout(): void {
    this.laidOut = layoutKey(L);
    this.layout();
    if (this.mode === "playing") this.pause();
    if (this.mode === "playing" || this.mode === "paused") if (this.teaches.get(this.lessonId)?.active) this.startLesson();
  }

  /**
   * Keeps every line of the end text on one row: a long line ("Achievement: Twenty-five levels mended", two of them at once)
   * wrapped to a second row and ran into the "Next:" line below. Steps the font down until the height is one row per line.
   */
  private fitEndBody(): void {
    const rows = this.endBody.text === "" ? 0 : this.endBody.text.split("\n").length;
    const style = this.endBody.style;
    let size = S.body;
    style.fontSize = size;
    while (size > 20 && this.endBody.height > rows * 40 + 8) {
      size -= 2;
      style.fontSize = size;
    }
  }

  private layoutEnd(): void {
    const cx = this.ox + L.W / 2;
    const e = L.END;
    this.endTitle.position.set(cx, e.titleY);
    this.endBody.style.wordWrapWidth = e.bodyWrap;
    this.endBody.position.set(cx, this.endBuilding >= 0 ? e.bodyY : e.bodyPlainY);
    this.fitEndBody();
    this.mendToast.position.set(cx, e.toastY);
    const plain = this.endBuilding < 0;
    this.endPanel.placeGoal(cx, plain ? e.goalPlainY : e.goalY);
    this.endPanel.placeLinks(cx, plain ? e.linksPlainY : e.linksY, "row");
    const win = this.isDaily || this.st.status === "won";
    const at = win ? (this.isDaily ? e.buttons.daily : e.buttons.win) : e.buttons.lose;
    const order = win ? [this.isDaily ? this.againButton : this.nextButton, this.isDaily ? this.shareButton : this.replayButton, this.homeButton] : [this.againButton, this.bonusButton, this.homeButton];
    order.forEach((b, i) => b.place(cx + at[i]!.dx, at[i]!.y));
  }

  // --- drawing -----------------------------------------------------------------------------------------------------------

  /** Shapes that only change with layout or mode: the soft backdrop and the board plate. */
  private drawStatic(): void {
    const vw = this.game.viewWidth;
    const g = this.backG.clear();
    drawBackdrop(g, vw, L.H);
    const b = this.boardG.clear();
    drawBoardFrame(b, this.ox + L.BX, L.BY, L.CELL, COLS, ROWS);
  }

  private draw(): void {
    this.pauseDim.visible = this.pauseMenu.visible;
    const view = this.mode === "title" ? "title" : this.mode === "playing" || this.mode === "paused" ? "hud" : "hidden";
    const focus = view === "title" ? (clearedCount(this.progress) >= LEVEL_COUNT ? -1 : buildingOf(nextLevel(this.progress))) : view === "hud" && !this.isDaily ? buildingOf(this.levelNo) : -1;
    this.panel.draw({ view, progress: this.progress, focus, level: this.isDaily ? 0 : this.levelNo, time: this.progress.reducedMotion ? 0 : this.time, ox: this.ox, hud: L.HUD_PANEL, title: L.TITLE_GRID, decor: this.decorOwned });
    if (this.mode === "map") this.drawMap();
    this.drawPlay();
    if (this.mode === "end") this.drawEnd();
  }

  private drawPlay(): void {
    const playing = this.mode === "playing" || this.mode === "paused" || this.mode === "end";
    const t = this.overlayG.clear();
    this.tiles.root.visible = playing;
    if (!playing) {
      this.boardG.visible = false;
      return;
    }
    this.boardG.visible = true;
    const st = this.st;
    const dim = this.mode === "end" && st.status === "lost" ? 0.8 : 1;
    const still = this.progress.reducedMotion;
    for (let i = 0; i < CELLS; i++) {
      const v = this.pres.vis[i];
      const lift = this.selected === i ? -6 : 0;
      this.tiles.show(i, v ? { kind: v.kind, x: this.ox + L.BX + (xOf(i) + v.dx) * L.CELL + L.CELL / 2, y: L.BY + (yOf(i) + v.dy) * L.CELL + L.CELL / 2 + lift, size: L.CELL, scale: (1 - v.pop * v.pop) * (this.selected === i ? 1.08 : 1), squash: still ? 1 : this.land.squash(i, this.time), alpha: dim, bonus: v.bonus, frost: v.frost, hp: v.hp, lucky: v.lucky, selected: this.selected === i, time: still ? 0 : this.time } : null);
    }
    // Selection, cursor, hint.
    if (this.selected >= 0) {
      const c = this.cellCentre(this.selected);
      t.roundRect(c.x - L.CELL / 2 + 4, c.y - L.CELL / 2 + 4, L.CELL - 8, L.CELL - 8, 16).stroke({ color: PALETTE.glow, width: 5 });
      t.roundRect(c.x - L.CELL / 2 + 2, c.y - L.CELL / 2 + 2, L.CELL - 4, L.CELL - 4, 18).stroke({ color: PALETTE.fire, width: 3, alpha: 0.6 });
    }
    if (this.hint && this.mode === "playing" && !this.pres.busy) {
      const k = 0.5 + 0.5 * Math.sin(this.time * 7);
      for (const cell of this.hint) {
        const c = this.cellCentre(cell);
        t.roundRect(c.x - L.CELL / 2 + 6, c.y - L.CELL / 2 + 6, L.CELL - 12, L.CELL - 12, 16).stroke({ color: PALETTE.glow, width: 4, alpha: 0.35 + 0.5 * k });
      }
    }
    if (this.mode === "playing" && this.keysUsed) {
      const c = this.cellCentre(this.cursor);
      t.roundRect(c.x - L.CELL / 2 + 2, c.y - L.CELL / 2 + 2, L.CELL - 4, L.CELL - 4, 18).stroke({ color: T.text, width: 2, alpha: 0.25 });
    }
    // Notices sit over the board in portrait: a dark pill keeps the words readable over the tiles.
    if (L.NOTICE_PILL && this.noticeText.text !== "") {
      const w = this.noticeText.width + 56;
      t.roundRect(this.ox + L.NOTICE.x - w / 2, L.NOTICE.y - 32, w, 64, 32).fill({ color: PALETTE.plate, alpha: 0.9 }).stroke({ color: PALETTE.glow, width: 2, alpha: 0.6 });
    }
    // HUD text.
    this.levelText.text = this.isDaily ? "Daily board" : `Level ${this.levelNo}`;
    this.movesText.text = `Moves ${st.movesLeft}`;
    this.goalLines.text = this.isDaily ? "Score as high as you can" : st.level.goals.map((g, i) => `${goalText(g)}   ${Math.min(g.n, st.progress[i] ?? 0)} / ${g.n}`).join("\n");
    this.scoreText.text = `Score ${st.score}`;
    this.drawHints(st.level.goals.length);
    const sg = this.starsG.clear();
    const ratio = st.movesLeft / st.level.moves;
    const lit = this.isDaily ? 0 : ratio >= 0.45 ? 3 : ratio >= 0.25 ? 2 : 1;
    this.starsLabel.visible = !this.isDaily;
    this.starsLabel.position.set(this.ox + L.STARS.label.x, L.STARS.label.y);
    for (let k = 0; k < 3 && !this.isDaily; k++) drawIcon(sg, "star", this.ox + L.STARS.x + k * L.STARS.step, L.STARS.y, 36, k < lit ? materialOf(theme, "gold") : mix(T.textMuted, T.bg, 0.5));
    const boosters: Array<[Button, Booster, Text]> = [
      [this.mallet, "mallet", this.boosterPrices[0]!],
      [this.shuffle, "shuffle", this.boosterPrices[1]!],
      [this.extra, "moves", this.boosterPrices[2]!],
    ];
    const have = kindling(this.meta);
    for (const [b, id, label] of boosters) {
      const show = this.boostersOpen();
      b.root.visible = show;
      label.visible = show;
      label.text = `${BOOSTER_COST[id]} Kindling`;
      b.setEnabled(have >= BOOSTER_COST[id] && this.mode === "playing");
      b.setKind(id === "mallet" && this.armedMallet ? "primary" : "secondary");
    }
  }

  /** The first-levels reminder under the goal: how the village mends and how stars are earned (design doc 4.1). */
  private drawHints(goalCount: number): void {
    const on = showHints(this.levelNo) && !this.isDaily;
    this.hintText.visible = on;
    if (!on) return;
    this.hintText.text = `${MEND_HINT}
${STARS_HINT}`;
    const h = L.HINT(goalCount);
    this.hintText.position.set(this.ox + h.x, h.y);
  }

  private drawMap(): void {
    this.mapRects = drawMap(this.mapG, theme, L, this.ox, this.progress, this.mapLabels, this.mapNumbers, this.progress.reducedMotion ? 0 : this.time);
  }

  private drawEnd(): void {
    this.endT += 1 / 60;
    const vw = this.game.viewWidth;
    const e = L.END;
    const cx = this.ox + L.W / 2;
    const g = this.endG.clear();
    g.rect(-640, 0, vw + 1280, L.H).fill({ color: T.overlay, alpha: 0.72 });
    drawPopPanel(g, theme, this.ox + e.panel.x, e.panel.y, e.panel.w, e.panel.h);
    const st = this.st;
    // Stars.
    const stars = st.status === "won" && !this.isDaily ? starsFor(st) : 0;
    if (!this.isDaily) for (let k = 0; k < 3; k++) if (k < stars) glow(g, cx + (k - 1) * e.starsStep, e.starsY, 70 + (this.progress.reducedMotion ? 0 : 6 * Math.sin(this.time * 3 + k)), PALETTE.glow, 0.45, 12);
    if (!this.isDaily) for (let k = 0; k < 3; k++) drawIcon(g, "star", cx + (k - 1) * e.starsStep, e.starsY, 76, k < stars ? materialOf(theme, "gold") : mix(T.textMuted, T.bg, 0.5));
    // The mended building, rebuilt over 1.2 s.
    if (this.endBuilding >= 0 && st.status === "won") {
      const reduced = this.progress.reducedMotion;
      const stage = repairStage(this.endStageBefore, buildingStage(this.progress, this.endBuilding), (this.endT - REPAIR_DELAY_S) / REPAIR_S, reduced);
      const mended = { ...e.mended, x: this.ox + e.mended.x };
      glow(g, mended.x + mended.w / 2, mended.y + mended.h * 0.62, mended.w * 0.75, PALETTE.fire, 0.28 * Math.min(1, stage / 4), 16);
      drawBuilding(g, theme, mended, this.endBuilding, { stage, time: reduced ? 0 : this.time, labelH: 8 });
      for (const d of DECOR) if (d.building === this.endBuilding && this.decorOwned.includes(d.id)) drawDecor(g, theme, mended, 8, d.id);
      // The next building, small: grey and snowed in until it is mended.
      if (this.endNext >= 0) drawBuilding(g, theme, { ...e.next, x: this.ox + e.next.x }, this.endNext, { stage: buildingStage(this.progress, this.endNext), time: 0, labelH: 8 });
      const pop = reduced ? 1 : Math.min(1, Math.max(0, (this.endT - REPAIR_DELAY_S - TOAST_AFTER_S) / TOAST_FADE_S));
      this.mendToast.alpha = pop;
      this.mendToast.scale.set(0.9 + 0.1 * pop);
    }
  }
}
