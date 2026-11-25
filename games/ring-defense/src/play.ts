import { FixedStep, HitStop, MuteButton, Particles, Scene, Shake, type Game, type GameAudio, type SoundName, type TapTarget } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { SOUND_GAP_MS, Throttle, guideSlot, needsBuildHint } from "./feel";
import { MAP, MAPS, QUICK_WAVES, mapOf, otherMapsOpen, pickSeed, recordKey } from "./map";
import { hashSeed } from "@bg/core";
import { loadProgress, recordEnd, restoreRun, saveProgress, snapshotRun, type Progress } from "./progress";
import { ENEMY_COLOR, FieldView, drawTower } from "./render";
import { botBuild, botTurn } from "./sim/bot";
import {
  TOWER_KINDS,
  TUNING,
  angleDiff,
  build,
  canBuild,
  grantReward,
  groupsFor,
  initialState,
  startWave,
  stepBattle,
  totalWaves,
  towerLevelLabel,
  upgrade,
  waveBonus,
  type BattleState,
  type EnemyKind,
  type MapDef,
  type TowerKind,
} from "./sim/battle";

/**
 * title       title screen: Play / Continue
 * tapToStart  after an ad (or Play): waiting for the tap that starts play (gameplayStart)
 * build       between waves: spin, tap slots to build, Start wave
 * wave        wave running
 * paused      overlay; tap Resume to carry on (no ad on resume)
 * ended       map won or lost; buttons go through commercialBreak
 * busy        waiting on an ad; ignores input
 */
type Mode = "title" | "tapToStart" | "build" | "wave" | "paused" | "ended" | "busy";

const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";
const style = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => ({
  fill: "#ffffff",
  fontFamily: FONT,
  fontSize: size,
  fontWeight: "700",
  ...extra,
});

/** Pointer travel (design px) before a press counts as a drag rather than a tap. */
const DRAG_THRESHOLD = 12;

/** Smallest HUD button side in design pixels (about 44 css px on a phone). */
const TAP = 88;

/** Floating "+6" gold texts: a small pool, so a late wave can't allocate or flood the screen. */
const FLOATERS = 14;
const COLOR_HEX: Record<EnemyKind, number> = { grunt: 0xff4d5e, runner: 0xffd23f, brute: 0xc77dff, armored: 0x9aa7b8, splitter: 0x5ee6a8 };

interface Floater {
  text: Text;
  age: number;
  life: number;
  x: number;
  y: number;
}

interface Button {
  root: Container;
  bg: Graphics;
  label: Text;
  x: number;
  y: number;
  w: number;
  h: number;
  enabled: boolean;
  onPress: () => void;
}

export class PlayScene extends Scene {
  private readonly progress: Progress;
  private readonly fixed = new FixedStep(1 / 60, 10);
  private readonly view = new FieldView(MAP);
  private state: BattleState = initialState();
  private mode: Mode = "title";
  private pausedFrom: "build" | "wave" = "build";
  private time = 0;
  private modeTime = 0;
  private speed = 1;
  private selected = -1;
  private sdkReady = false;
  private hasSpun = false;

  // Pointer gesture.
  private pressButton: Button | null = null;
  private pressStart = { x: 0, y: 0 };
  private dragging = false;
  private pressOnMute = false;
  private lastAngle = 0;
  private pendingTurn = 0;

  private readonly hud = new Container();
  private readonly waveText = new Text({ text: "", style: style(30) });
  private readonly goldText = new Text({ text: "", style: style(30, { fill: "#ffd23f" }) });
  private readonly keepText = new Text({ text: "", style: style(26, { fill: "#b8d8c4" }) });
  private readonly keepBar = new Graphics();
  private readonly nextText = new Text({ text: "", style: style(26, { fontWeight: "600", lineHeight: 34 }) });
  private readonly nextDots = new Graphics();
  /** One level/upgrade-cost label per slot, shown under each standing tower in the build phase. */
  private readonly levelLabels: Text[] = Array.from({ length: TUNING.slots }, () => new Text({ text: "", style: style(25, { fill: "#ffd23f", stroke: { color: "#101820", width: 4 }, align: "center", lineHeight: 28 }) }));
  private readonly sideHint = new Text({ text: "", style: style(26, { fontWeight: "600", fill: "#b8d8c4", align: "center", wordWrap: true, wordWrapWidth: 270 }) });
  private readonly hint = new Text({ text: "", style: style(32, { stroke: { color: "#101820", width: 6 } }) });
  private readonly pauseButton = new Graphics();
  private pauseRect = { x: 0, y: 12, w: TAP, h: TAP };
  private readonly muteButton: MuteButton;
  private readonly shotGate = new Throttle(SOUND_GAP_MS.shot);
  private readonly popGate = new Throttle(SOUND_GAP_MS.pop);
  private readonly leakGate = new Throttle(SOUND_GAP_MS.leak);

  /** The map being played: Crossroads (full or quick), Switchback or Endless. */
  private map: MapDef = MAP;
  private quick = false;
  /** The run's map variant seed: 0 is the authored map (a first run), anything else shuffles lanes and some wave pairs. */
  private seed = 0;

  // Juice. `world` is shaken; the HUD and overlays are not.
  private readonly world = new Container();
  private readonly particles = new Particles(260);
  private readonly shake = new Shake(10, 0, 2.2);
  private readonly hitStop = new HitStop();
  private readonly flash = new Graphics();
  private flashT = 0;
  private readonly floaters: Floater[] = Array.from({ length: FLOATERS }, () => ({
    text: new Text({ text: "", style: style(26, { fill: "#ffd23f", stroke: { color: "#101820", width: 4 } }) }),
    age: 99,
    life: 0.8,
    x: 0,
    y: 0,
  }));
  private readonly banner = new Text({ text: "", style: style(64, { stroke: { color: "#101820", width: 8 } }) });
  private bannerT = 0;
  private readonly buttons: Button[] = [];
  private readonly startBtn: Button;
  private readonly speedBtn: Button;
  private readonly rewardBtn: Button;
  private readonly buildBtns: Button[];

  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: style(72) });
  private readonly overlayBody = new Text({ text: "", style: style(30, { fontWeight: "500", align: "center" }) });
  private readonly overlayBtnA: Button;
  private readonly overlayBtnB: Button;
  private readonly overlayBtnC: Button;

  private readonly onVisibility = () => {
    if (document.hidden && (this.mode === "build" || this.mode === "wave")) this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev only: let the headless bot play (see sim/bot). */
    private readonly autopilot = false,
  ) {
    super(game);
    this.progress = loadProgress(game.storage);
    this.muteButton = new MuteButton(audio, TAP);

    this.startBtn = this.makeButton("Start wave", 30, "#2f9e5a", () => this.beginWave());
    this.speedBtn = this.makeButton("1x", 30, "#34495e", () => (this.speed = this.speed === 1 ? 2 : 1));
    this.rewardBtn = this.makeButton("", 26, "#8a5cd1", () => void this.claimReward());
    this.buildBtns = TOWER_KINDS.map((kind) => this.makeButton("", 25, "#22313f", () => this.buildSelected(kind)));
    this.overlayBtnA = this.makeButton("", 34, "#2f9e5a", () => undefined);
    this.overlayBtnB = this.makeButton("", 28, "#34495e", () => undefined);
    this.overlayBtnC = this.makeButton("", 28, "#34495e", () => undefined);

    this.buildHud();
    this.world.addChild(this.view.root, this.particles.root, this.flash, ...this.floaters.map((f) => f.text));
    for (const f of this.floaters) {
      f.text.anchor.set(0.5);
      f.text.visible = false;
    }
    // The mute button sits above the overlay so it works on every screen.
    this.root.addChild(this.world, this.hud, this.overlay, this.muteButton.root);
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
    this.sdkReady = true;
    if (this.mode === "title") this.showTitle();
  }

  update(dt: number): void {
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && (this.mode === "build" || this.mode === "wave")) this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    let tapped: { x: number; y: number } | null = null;
    // Hit-test with pointerPressed: this game has no action keys, and a key press has no pointer position.
    // The mute button comes first so it works on every screen and never fires an overlay button under it.
    const onMute = input.pointerPressed && this.muteButton.contains(p);
    if (input.pointerPressed) {
      this.pressButton = onMute ? null : this.buttonAt(p.x, p.y);
      this.pressStart = { ...p };
      this.pressOnMute = onMute;
      this.dragging = false;
      this.lastAngle = this.pointerAngle(p);
      if (this.pressButton) this.pressButton.onPress();
    }
    if (input.wasPressed("KeyM") || onMute) this.muteButton.toggle();
    const onPause = input.pointerPressed && !onMute && this.pointerOnPause(p);
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || onPause;
    if (input.held && !this.pressButton && !onPause && !this.pressOnMute) this.trackDrag(p);
    if (input.released && !this.pressButton && !this.dragging && !this.pressOnMute) tapped = this.pressStart;
    const tap = input.pointerPressed && !this.pressButton && !onPause && !onMute;

    let keyDir = 0;
    if (input.isDown("KeyA") || input.isDown("ArrowLeft")) keyDir -= 1;
    if (input.isDown("KeyD") || input.isDown("ArrowRight")) keyDir += 1;

    switch (this.mode) {
      case "title":
        if (this.autopilot && this.sdkReady && this.modeTime > 0.8) void this.play(false, this.quick);
        break;

      case "tapToStart":
        if (tap || input.wasPressed("Space") || input.wasPressed("Enter") || (this.autopilot && this.modeTime > 0.8)) this.beginPlay();
        break;

      case "build":
      case "wave":
        if (pausePressed) {
          this.pause();
          break;
        }
        if (this.mode === "build") {
          if (tapped) this.tapField(tapped);
          if (input.wasPressed("Space") || input.wasPressed("Enter")) this.beginWave();
          if (this.autopilot && this.modeTime > 0.6) {
            botBuild(this.state);
            this.beginWave();
          }
        }
        this.fixed.advance(dt * this.speed * this.hitStop.scale(dt), (step) => {
          let turn = keyDir * TUNING.keySpin * step;
          if (this.autopilot) turn = botTurn(this.state, step);
          const t = Math.max(-TUNING.maxTurnPerStep, Math.min(TUNING.maxTurnPerStep, this.pendingTurn));
          this.pendingTurn -= t;
          stepBattle(this.map, this.state, turn + t, step);
          this.soundEffects();
          this.juiceEffects();
        });
        if (keyDir !== 0) this.hasSpun = true;
        this.afterStep();
        break;

      case "paused":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        break;

      case "ended":
      case "busy":
        break;
    }

    const hint = this.mode === "build" && this.buildHintOn();
    this.view.draw(this.state, {
      time: this.time,
      selected: this.mode === "build" ? this.selected : -1,
      showNext: this.state.phase === "build",
      guide: hint && this.selected < 0 ? guideSlot(this.state.towers) : -1,
    });
    this.updateJuice(dt);
    this.updateHud();
  }

  // --- juice --------------------------------------------------------------

  /** Visual feedback for this step's new effects. Counts are small on purpose: late waves fire about 12 shots a second. */
  private juiceEffects(): void {
    const k = this.view.scale;
    for (const fx of this.state.effects) {
      if (fx.age !== 0) continue;
      if (fx.kind === "pop") {
        const kind = fx.enemy ?? "grunt";
        const big = kind === "brute";
        this.particles.burst(fx.x1 * k, fx.y1 * k, {
          count: big ? 14 : 6,
          colors: [COLOR_HEX[kind], 0xffffff],
          speed: [70, big ? 260 : 190],
          life: [0.25, 0.5],
          size: [3, big ? 7 : 5],
          gravity: 0,
        });
        this.floatGold(fx.x1 * k, fx.y1 * k - 14, `+${fx.gold ?? 0}`);
        if (big) {
          this.shake.add(0.2);
          this.hitStop.trigger(0.05);
        }
      } else if (fx.kind === "leak") {
        this.particles.burst(fx.x1 * k, fx.y1 * k, { count: 10, colors: [0xff4d5e, 0xffffff], speed: [90, 260], life: [0.3, 0.6], gravity: 0 });
        this.shake.add(fx.enemy === "brute" ? 0.6 : 0.35);
        this.hitStop.trigger(0.06);
        this.flashT = 0.35;
      } else if (fx.kind === "cannon") {
        // Cannon impact: a little dust at the target (other towers draw their own beam).
        this.particles.burst(fx.x2 * k, fx.y2 * k, { count: 3, colors: [0xff9f43, 0xffe0b0], speed: [40, 130], life: [0.15, 0.3], size: [2, 4], gravity: 0 });
      }
    }
  }

  private floatGold(x: number, y: number, text: string): void {
    const f = this.floaters.find((q) => q.age >= q.life);
    if (!f) return; // pool busy: skip rather than pile up
    f.age = 0;
    f.life = 0.7;
    const c = this.view.center;
    f.x = c.x + x;
    f.y = c.y + y;
    f.text.text = text;
    f.text.visible = true;
  }

  private updateJuice(dt: number): void {
    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);

    for (const f of this.floaters) {
      if (f.age >= f.life) continue;
      f.age += dt;
      if (f.age >= f.life) {
        f.text.visible = false;
        continue;
      }
      const t = f.age / f.life;
      f.text.position.set(f.x, f.y - 34 * t);
      f.text.alpha = 1 - t * t;
    }

    // Keep flash: a red disc over the keep after a leak.
    const k = this.view.scale;
    const c = this.view.center;
    this.flashT = Math.max(0, this.flashT - dt);
    this.flash.clear();
    if (this.flashT > 0) this.flash.circle(c.x, c.y, TUNING.keepRadius * k).fill({ color: "#ff4d5e", alpha: this.flashT * 1.2 });

    // Wave banner.
    if (this.bannerT > 0) {
      this.bannerT = Math.max(0, this.bannerT - dt);
      const t = 1 - this.bannerT / 1.4;
      this.banner.visible = true;
      this.banner.alpha = t < 0.15 ? t / 0.15 : Math.min(1, this.bannerT / 0.4);
      this.banner.scale.set(0.9 + 0.1 * Math.min(1, t / 0.15));
    } else {
      this.banner.visible = false;
    }
  }

  private showBanner(text: string): void {
    this.banner.text = text;
    this.bannerT = 1.4;
  }

  private buildHintOn(): boolean {
    return needsBuildHint(this.progress.taught, this.state.towers);
  }

  // --- flow -------------------------------------------------------------

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeTime = 0;
  }

  private showTitle(cycled = false): void {
    this.setMode("title");
    const run = this.progress.run;
    const open = otherMapsOpen(this.progress);
    // Coming back to the title shows the map of a saved run, so Continue is there; cycling the map button
    // (cycled = true) shows the chosen map instead, even if a saved run on another map exists.
    if (run && !cycled) this.progress.mapChoice = run.mapId ?? "crossroads";
    if (!open) this.progress.mapChoice = "crossroads";
    const choice = mapOf(this.progress.mapChoice, false);
    const runHere = run !== null && (run.mapId ?? "crossroads") === choice.id;
    this.quick = runHere && run.quick === true;
    this.seed = runHere ? run.seed ?? 0 : 0;
    this.map = runHere ? mapOf(run.mapId, this.quick, this.seed) : choice;
    this.view.setMap(this.map);
    this.state = runHere ? restoreRun(run) : initialState();
    const total = totalWaves(this.map);
    const key = recordKey(this.map, this.quick);
    const bestWaves = this.progress.bestByMap[key] ?? (key === "crossroads" ? this.progress.bestWave : 0);
    const best = bestWaves > 0 ? `
${this.map.name}: best ${bestWaves} waves cleared` : "";
    const goal = "Enemies march on your keep.\nSpin the ring to aim the towers. Survive every wave.";
    const fresh = this.progress.wins + this.progress.losses === 0;
    const full = `Full run · ${MAP.waves.length} waves`;
    const quick = `Quick run · ${QUICK_WAVES} waves`;
    const otherLabel = choice.generate ? "Endless · no last wave" : `${choice.name} · ${choice.waves.length} waves`;
    // One extra button cycles through the maps that are open (after a full Crossroads win).
    const mapButton: [string, () => void][] = open ? [[`Map: ${choice.name}  ▸`, () => this.cycleMap()]] : [];
    let opts: [string, () => void][];
    if (runHere) {
      opts = [
        [`Continue · wave ${run.wave + 1}${total ? "/" + total : ""}`, () => void this.play(false, this.quick)],
        [choice.id === "crossroads" ? `New ${full.toLowerCase()}` : `New ${otherLabel.toLowerCase()}`, () => void this.play(true, false)],
        ...(open ? mapButton : ([[`New ${quick.toLowerCase()}`, () => void this.play(true, true)]] as [string, () => void][])),
      ];
    } else if (choice.id !== "crossroads") {
      opts = [[otherLabel, () => void this.play(true, false)], ...mapButton];
    } else if (fresh) {
      // First run: lead with the short one.
      opts = [[quick, () => void this.play(true, true)], [full, () => void this.play(true, false)], ...mapButton];
    } else {
      opts = [[full, () => void this.play(true, false)], [quick, () => void this.play(true, true)], ...mapButton];
    }
    if (!this.sdkReady) opts = [["Loading…", () => undefined]];
    this.showOverlay("Ring Keep", `${goal}${best}`, opts);
    this.overlayBtnA.enabled = this.sdkReady;
    this.paintButton(this.overlayBtnA);
  }

  /** Title screen: switch the chosen map to the next one. */
  private cycleMap(): void {
    if (this.mode !== "title") return;
    const ids = MAPS.map((m) => m.id);
    this.progress.mapChoice = ids[(ids.indexOf(this.progress.mapChoice) + 1) % ids.length]!;
    saveProgress(this.game.storage, this.progress);
    this.showTitle(true);
  }

  /** Play tap: GameDistribution's pre-roll, then a tap before play only if an ad really ran. */
  private async play(fresh: boolean, quick: boolean): Promise<void> {
    if (!this.sdkReady || this.mode !== "title") return;
    this.setMode("busy");
    this.overlay.visible = false;
    if (fresh || !this.progress.run) this.newRun(quick);
    const adShown = await this.portal.playBreak();
    // The Play tap already counts as the gesture, so only an ad that really started needs another tap.
    if (adShown) this.waitForTap("Tap to begin");
    else this.beginPlay();
  }

  private beginPlay(): void {
    this.portal.gameplayStart();
    this.hint.visible = false;
    this.setMode(this.state.phase === "wave" ? "wave" : "build");
  }

  /** Throttled shot / pop / leak sounds from this step's new effects (age 0). */
  private soundEffects(): void {
    let shot = false;
    let pop = false;
    let leak = false;
    for (const fx of this.state.effects) {
      if (fx.age !== 0) continue;
      if (fx.kind === "pop") pop = true;
      else if (fx.kind === "leak") leak = true;
      else shot = true;
    }
    if (!shot && !pop && !leak) return;
    const now = performance.now();
    if (shot && this.shotGate.take(now)) this.audio.play("click", { volume: 0.5, pitch: 0.55 + Math.random() * 0.1 });
    if (pop && this.popGate.take(now)) this.audio.play("hit", { volume: 0.45 });
    if (leak && this.leakGate.take(now)) this.audio.play("explode", { volume: 0.5 });
  }

  private newRun(quick = this.quick): void {
    this.quick = quick && this.progress.mapChoice === "crossroads";
    // A player's first run is the authored map (the tutorial's wave 1 and 2 are fixed anyway); after that each run gets its own variant.
    const first = this.progress.wins + this.progress.losses === 0;
    this.seed = first ? 0 : pickSeed(this.progress.mapChoice, (hashSeed(`ring-keep-${Date.now()}-${this.progress.wins + this.progress.losses}`) % 100_000) / 100_000);
    this.map = mapOf(this.progress.mapChoice, this.quick, this.seed);
    this.view.setMap(this.map);
    this.state = initialState();
    this.selected = -1;
    this.saveRun();
  }

  private waitForTap(text: string): void {
    this.setMode("tapToStart");
    this.overlay.visible = false;
    this.hint.text = text;
    this.hint.visible = true;
  }

  /** Kenney Interface Sounds (CC0) with the synth sound as fallback if the file didn't load. */
  private sfx(name: string, fallback: SoundName, volume: number): void {
    if (!this.audio.playSample(name, volume)) this.audio.play(fallback);
  }

  private beginWave(): void {
    if (this.mode !== "build") return;
    if (startWave(this.map, this.state)) {
      this.selected = -1;
      this.setMode("wave");
      this.audio.play("whoosh", { volume: 0.8 });
      this.shake.add(0.15);
      this.showBanner(`Wave ${this.state.wave + 1}`);
    }
  }

  private afterStep(): void {
    const s = this.state;
    if (this.mode === "wave" && s.phase === "build") {
      // Wave cleared. Play continues straight into building, so gameplay stays "on".
      this.setMode("build");
      this.saveRun();
      this.audio.play("coin", { volume: 0.5 });
      this.showBanner(`Wave cleared  +${waveBonus(s.wave - 1)}g`);
    } else if (s.phase === "won" || s.phase === "lost") {
      this.endMap();
    }
  }

  private endMap(): void {
    this.portal.gameplayStop();
    const won = this.state.phase === "won";
    recordEnd(this.progress, this.state, recordKey(this.map, this.quick));
    saveProgress(this.game.storage, this.progress);
    this.setMode("ended");
    this.speed = 1;
    this.sfx(won ? "win" : "lose", won ? "win" : "lose", won ? 0.7 : 0.6);
    this.showOverlay(
      won ? "Keep held!" : "The keep fell",
      won
        ? `All ${this.map.waves.length} waves beaten with ${this.state.keep}/${TUNING.keepHp} keep left`
        : this.map.generate
          ? `You cleared ${this.state.wave} waves. Best ${this.progress.bestByMap[recordKey(this.map, this.quick)] ?? this.state.wave}`
          : `Reached wave ${this.state.wave + 1} of ${this.map.waves.length}`,
      [
        [won ? "Play again" : "Try again", () => void this.afterEndAd(true)],
        ["Title", () => void this.afterEndAd(false)],
      ],
    );
  }

  /**
   * Map-complete / defeat buttons: the only place for commercialBreak. The tap on the
   * button is the gesture that restarts play, so another tap is needed only after an ad.
   */
  private async afterEndAd(again: boolean): Promise<void> {
    if (this.mode !== "ended") return;
    this.setMode("busy");
    this.overlay.visible = false;
    const adShown = await this.portal.commercialBreak();
    if (again) {
      this.newRun();
      if (adShown) this.waitForTap("Tap to begin");
      else this.beginPlay();
    } else {
      this.showTitle();
    }
  }

  private pause(): void {
    if (this.mode !== "build" && this.mode !== "wave") return;
    this.pausedFrom = this.mode;
    this.setMode("paused");
    this.portal.gameplayStop();
    this.showOverlay(
      "Paused",
      this.map.generate ? `Wave ${this.state.wave + 1}` : `Wave ${this.state.wave + 1} of ${this.map.waves.length}`,
      [
        ["Resume", () => this.resume()],
        ["Quit to title", () => this.quitToTitle()],
      ],
    );
  }

  private resume(): void {
    if (this.mode !== "paused") return;
    // The Resume tap itself is the tap that restarts play (no ad here).
    this.overlay.visible = false;
    this.fixed.reset();
    this.pendingTurn = 0;
    this.setMode(this.pausedFrom);
    this.portal.gameplayStart();
  }

  private quitToTitle(): void {
    if (this.mode !== "paused") return;
    // A wave in progress is lost; the run resumes from the start of that wave.
    this.showTitle();
  }

  private async claimReward(): Promise<void> {
    if (this.mode !== "build" || this.state.rewardUsed) return;
    this.setMode("busy");
    if (!this.portal.hasAds) {
      // No ad runs here, so the claim is one tap: no stop, no "tap to continue".
      const ok = await this.portal.rewardedBreak();
      this.setMode("build");
      if (ok && grantReward(this.state)) {
        this.saveRun();
        this.audio.play("coin", { volume: 0.6 });
        this.showBanner(`+${TUNING.rewardGold} gold`);
      }
      return;
    }
    this.portal.gameplayStop();
    const ok = await this.portal.rewardedBreak();
    if (ok && grantReward(this.state)) this.saveRun();
    this.waitForTap(ok ? `+${TUNING.rewardGold} gold! Tap to continue` : "Tap to continue");
  }

  private saveRun(): void {
    if (this.state.phase !== "build") return;
    this.progress.run = snapshotRun(this.state, this.quick, this.map.id, this.seed);
    saveProgress(this.game.storage, this.progress);
  }

  // --- input helpers -----------------------------------------------------

  private pointerAngle(p: { x: number; y: number }): number {
    const c = this.view.center;
    return Math.atan2(p.y - c.y, p.x - c.x);
  }

  /** Drag anywhere: the ring follows the pointer's angle around the keep. */
  private trackDrag(p: { x: number; y: number }): void {
    if (this.mode !== "build" && this.mode !== "wave") return;
    if (!this.dragging && Math.hypot(p.x - this.pressStart.x, p.y - this.pressStart.y) > DRAG_THRESHOLD) {
      this.dragging = true;
      this.selected = -1;
    }
    const c = this.view.center;
    const a = this.pointerAngle(p);
    // Near the centre the angle is noise; skip it.
    if (Math.hypot(p.x - c.x, p.y - c.y) > 40 && this.dragging) {
      this.pendingTurn += angleDiff(a, this.lastAngle);
      this.hasSpun = true;
    }
    this.lastAngle = a;
  }

  private tapField(p: { x: number; y: number }): void {
    let best = -1;
    let bestD = 48;
    for (let i = 0; i < TUNING.slots; i++) {
      const sp = this.view.slotScreen(this.state, i);
      const d = Math.hypot(p.x - sp.x, p.y - sp.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) {
      this.selected = -1;
    } else if (this.state.towers[best] === null) {
      this.selected = best;
    } else {
      // Tapping a standing tower upgrades it (between waves, if affordable).
      this.selected = -1;
      if (this.mode === "build" && upgrade(this.state, best)) {
        this.sfx("upgrade", "coin", 0.6);
        this.saveRun();
      }
    }
  }

  private buildSelected(kind: TowerKind): void {
    if (this.mode !== "build" || this.selected < 0) return;
    if (build(this.state, this.selected, kind)) {
      this.sfx("build", "click", 0.6);
      this.selected = -1;
      if (!this.progress.taught) {
        // First build done: the hint never shows again on this device.
        this.progress.taught = true;
        saveProgress(this.game.storage, this.progress);
      }
      this.saveRun();
    }
  }

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [];
    if (this.mode === "build" || this.mode === "wave") out.push({ ...this.pauseRect, label: "pause" });
    for (const b of this.buttons) {
      if (!b.root.visible || !b.enabled || !b.root.parent?.visible) continue;
      out.push({ x: b.x, y: b.y, w: b.w, h: b.h, label: b.label.text });
    }
    return out;
  }

  private buttonAt(x: number, y: number): Button | null {
    for (const b of this.buttons) {
      if (!b.root.visible || !b.enabled || !b.root.parent?.visible) continue;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  private pointerOnPause(p: { x: number; y: number }): boolean {
    if (this.mode !== "build" && this.mode !== "wave") return false;
    const b = this.pauseRect;
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }

  // --- HUD --------------------------------------------------------------

  private makeButton(text: string, size: number, color: string, onPress: () => void): Button {
    const root = new Container();
    const bg = new Graphics();
    const label = new Text({ text, style: style(size) });
    label.anchor.set(0.5);
    root.addChild(bg, label);
    const b: Button = { root, bg, label, x: 0, y: 0, w: 0, h: 0, enabled: true, onPress };
    (b as Button & { color: string }).color = color;
    this.buttons.push(b);
    return b;
  }

  private placeButton(b: Button, x: number, y: number, w: number, h: number): void {
    b.x = x;
    b.y = y;
    b.w = w;
    b.h = h;
    this.paintButton(b);
  }

  private paintButton(b: Button): void {
    const color = (b as Button & { color: string }).color;
    b.bg.clear().roundRect(b.x, b.y, b.w, b.h, 14).fill({ color, alpha: b.enabled ? 1 : 0.35 }).stroke({ color: "#ffffff", width: 2, alpha: 0.25 });
    b.label.position.set(b.x + b.w / 2, b.y + b.h / 2);
    b.label.alpha = b.enabled ? 1 : 0.5;
  }

  private buildHud(): void {
    this.hint.anchor.set(0.5);
    this.sideHint.anchor.set(0.5, 0);
    this.hud.addChild(
      this.keepBar,
      this.waveText,
      this.goldText,
      this.keepText,
      this.nextDots,
      this.nextText,
      ...this.levelLabels,
      this.sideHint,
      this.startBtn.root,
      this.speedBtn.root,
      this.rewardBtn.root,
      ...this.buildBtns.map((b) => b.root),
      this.pauseButton,
      this.banner,
      this.hint,
    );
    this.banner.anchor.set(0.5);
    this.banner.visible = false;
    for (const t of [this.overlayTitle, this.overlayBody]) t.anchor.set(0.5);
    this.overlay.addChild(
      this.overlayDim,
      this.overlayTitle,
      this.overlayBody,
      this.overlayBtnA.root,
      this.overlayBtnB.root,
      this.overlayBtnC.root,
    );
    this.overlay.visible = false;
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const fieldR = h / 2 - 22;
    this.view.setLayout(w / 2, h / 2 + 6, fieldR / TUNING.spawnRadius);

    this.particles.root.position.set(w / 2, h / 2 + 6);
    this.banner.position.set(w / 2, h * 0.16);

    // Top-right buttons are TAP (88) design px square, in a row above the build panel (which starts at y 110).
    const b = (this.pauseRect = { x: w - 18 - TAP, y: 12, w: TAP, h: TAP });
    const s = TAP / 58;
    this.pauseButton
      .clear()
      .roundRect(b.x, b.y, b.w, b.h, 12 * s)
      .fill({ color: "#000000", alpha: 0.35 })
      .rect(b.x + 18 * s, b.y + 15 * s, 8 * s, 28 * s)
      .rect(b.x + 32 * s, b.y + 15 * s, 8 * s, 28 * s)
      .fill("#ffffff");

    this.muteButton.place(b.x - 12 - TAP, b.y);

    // Left panel: status. Right panel: building and wave controls.
    this.waveText.position.set(24, 20);
    this.goldText.position.set(24, 62);
    this.keepText.position.set(24, 104);
    this.nextText.position.set(24, 172);
    // The right panel is 270 wide so two tower buttons (131 each) have room for a 25 px name beside the icon.
    const right = w - 24 - 270;
    this.sideHint.position.set(right + 135, 110);
    // Five towers in two columns of 121 px (each still TAP tall), so the panel keeps room for Reward and Start.
    this.buildBtns.forEach((btn, i) => this.placeButton(btn, right + (i % 2) * 139, 160 + Math.floor(i / 2) * 96, 131, TAP));
    this.placeButton(this.rewardBtn, right, h - 238, 270, TAP);
    this.placeButton(this.startBtn, right, h - 138, 270, 108);
    this.placeButton(this.speedBtn, 24, h - 124, 110, TAP);
    this.hint.position.set(w / 2, h - 50);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: "#06121f", alpha: 0.78 });
    this.overlayTitle.position.set(w / 2, h * 0.19);
    this.overlayBody.position.set(w / 2, h * 0.35);
    // Up to three stacked buttons, each at least TAP tall.
    this.placeButton(this.overlayBtnA, w / 2 - 200, h * 0.48, 400, 96);
    this.placeButton(this.overlayBtnB, w / 2 - 200, h * 0.48 + 108, 400, TAP);
    this.placeButton(this.overlayBtnC, w / 2 - 200, h * 0.48 + 108 + 100, 400, TAP);
  }

  private showOverlay(
    title: string,
    body: string,
    /** One to three stacked buttons, label and handler each. */
    options: [string, () => void][],
  ): void {
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    [this.overlayBtnA, this.overlayBtnB, this.overlayBtnC].forEach((btn, i) => {
      const opt = options[i];
      btn.root.visible = opt !== undefined;
      btn.label.text = opt?.[0] ?? "";
      btn.onPress = opt?.[1] ?? (() => undefined);
      btn.enabled = true;
      this.paintButton(btn);
    });
    this.overlay.visible = true;
  }

  private updateHud(): void {
    const s = this.state;
    const inPlay = this.mode !== "title";
    this.hud.visible = inPlay;
    if (!inPlay) {
      this.paintButton(this.overlayBtnA);
      return;
    }
    const building = this.mode === "build";
    const total = totalWaves(this.map);
    setText(this.waveText, total === null ? `Wave ${s.wave + 1}` : `Wave ${Math.min(s.wave + 1, total)}/${total}`);
    setText(this.goldText, `Gold ${s.gold}`);
    setText(this.keepText, `Keep ${s.keep}/${TUNING.keepHp}`);
    this.keepBar.clear().roundRect(24, 140, 220, 14, 7).fill({ color: "#000000", alpha: 0.4 }).roundRect(24, 140, (220 * s.keep) / TUNING.keepHp, 14, 7).fill(s.keep > 6 ? "#9dff8a" : "#ff4d5e");

    // Next wave preview (build phase), one coloured dot per enemy type.
    const next = s.phase === "build" ? waveCounts(this.map, s.wave) : [];
    this.nextDots.clear();
    const lines = next.map(([kind, n]) => `     ${n} ${kind}${n === 1 ? "" : "s"}`);
    setText(this.nextText, lines.length ? ["Next wave", ...lines].join("\n") : "");
    next.forEach(([kind], i) => this.nextDots.circle(36, 223 + i * 34, 10).fill(ENEMY_COLOR[kind]));
    this.nextDots.visible = this.nextText.visible = building;

    // Tower level and next upgrade cost, under each standing tower (build phase only).
    this.levelLabels.forEach((label, i) => {
      const text = building ? towerLevelLabel(s, i) : "";
      // Two lines ("Lv 2" over "next 45g"): half as wide, so neighbouring towers' labels do not run together.
      setText(label, text.replace(" · ", "\n"));
      label.visible = text !== "";
      if (label.visible) {
        const p = this.view.slotScreen(s, i);
        label.position.set(p.x, p.y + 34);
        label.anchor.set(0.5, 0);
      }
    });

    // Right panel.
    const showBuild = building && this.selected >= 0;
    this.buildBtns.forEach((btn, i) => {
      const kind = TOWER_KINDS[i]!;
      btn.root.visible = showBuild;
      btn.enabled = showBuild && canBuild(s, this.selected, kind);
      setText(btn.label, `${cap(kind)}\n${TUNING.towers[kind].cost}g`);
      this.paintButton(btn);
      btn.label.position.x = btn.x + 34 + (btn.w - 34) / 2;
      if (showBuild) drawTower(btn.bg, kind, btn.x + 22, btn.y + btn.h / 2, 13);
    });
    setText(
      this.sideHint,
      building
        ? showBuild
          ? "Build a tower"
          : "Tap an empty slot to build"
        : this.mode === "wave"
          ? "Drag to spin the ring"
          : "",
    );
    this.sideHint.visible = building || this.mode === "wave";

    this.startBtn.root.visible = building;
    this.speedBtn.root.visible = building || this.mode === "wave";
    setText(this.speedBtn.label, `${this.speed}x`);
    this.rewardBtn.root.visible = building && !s.rewardUsed;
    // Video icon only where an ad actually plays.
    setText(this.rewardBtn.label, this.portal.hasAds ? `▶ +${TUNING.rewardGold} gold` : `+${TUNING.rewardGold} gold`);
    this.pauseButton.visible = building || this.mode === "wave";

    if (building && this.buildHintOn()) {
      // Stays until the first build is done (saved on the device).
      this.hint.text = this.selected < 0 ? "Tap the glowing slot, then pick a tower" : "Now pick a tower on the right";
      this.hint.visible = true;
    } else if (!this.hasSpun && (building || this.mode === "wave") && s.wave <= 1) {
      this.hint.text = "Drag anywhere to spin the ring  ·  A / D";
      this.hint.visible = true;
    } else if (this.mode !== "tapToStart") {
      this.hint.visible = false;
    }
    if (this.hint.visible) this.hint.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);
  }
}

function waveCounts(map: MapDef, wave: number): [EnemyKind, number][] {
  const counts = new Map<EnemyKind, number>();
  for (const g of groupsFor(map, wave)) counts.set(g.kind, (counts.get(g.kind) ?? 0) + g.count);
  return [...counts.entries()];
}

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
