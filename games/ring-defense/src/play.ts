import { FixedStep, MuteButton, Scene, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { MAP } from "./map";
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
  initialState,
  startWave,
  stepBattle,
  towerLevelLabel,
  upgrade,
  type BattleState,
  type EnemyKind,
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
  private readonly nextText = new Text({ text: "", style: style(24, { fontWeight: "600", lineHeight: 34 }) });
  private readonly nextDots = new Graphics();
  /** One level/upgrade-cost label per slot, shown under each standing tower in the build phase. */
  private readonly levelLabels: Text[] = Array.from({ length: TUNING.slots }, () => new Text({ text: "", style: style(20, { fill: "#ffd23f", stroke: { color: "#101820", width: 4 } }) }));
  private readonly sideHint = new Text({ text: "", style: style(24, { fontWeight: "600", fill: "#b8d8c4", align: "center", wordWrap: true, wordWrapWidth: 250 }) });
  private readonly hint = new Text({ text: "", style: style(32, { stroke: { color: "#101820", width: 6 } }) });
  private readonly pauseButton = new Graphics();
  private pauseRect = { x: 0, y: 18, w: 58, h: 58 };
  private readonly muteButton: MuteButton;
  /** True once an ad actually played in the Play-tap break; only then is a separate "Tap to begin" needed. */
  private adPlayed = false;
  private lastShotAt = 0;
  private lastPopAt = 0;
  private lastLeakAt = 0;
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
    this.muteButton = new MuteButton(audio);

    this.startBtn = this.makeButton("Start wave", 30, "#2f9e5a", () => this.beginWave());
    this.speedBtn = this.makeButton("1x", 30, "#34495e", () => (this.speed = this.speed === 1 ? 2 : 1));
    this.rewardBtn = this.makeButton("", 24, "#8a5cd1", () => void this.claimReward());
    this.buildBtns = TOWER_KINDS.map((kind) => this.makeButton("", 26, "#22313f", () => this.buildSelected(kind)));
    this.overlayBtnA = this.makeButton("", 34, "#2f9e5a", () => undefined);
    this.overlayBtnB = this.makeButton("", 28, "#34495e", () => undefined);

    this.buildHud();
    this.root.addChild(this.view.root, this.hud, this.overlay);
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
    if (input.pressed) {
      this.pressButton = this.buttonAt(p.x, p.y);
      this.pressStart = { ...p };
      this.pressOnMute = this.muteButton.contains(p);
      this.dragging = false;
      this.lastAngle = this.pointerAngle(p);
      if (this.pressButton) this.pressButton.onPress();
    }
    if (input.wasPressed("KeyM")) {
      this.muteButton.toggle();
    }
    const onMute = input.pressed && this.muteButton.contains(p);
    if (onMute) this.muteButton.toggle();
    const onPause = input.pressed && this.pointerOnPause(p);
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || onPause;
    if (input.held && !this.pressButton && !onPause && !onMute) this.trackDrag(p);
    if (input.released && !this.pressButton && !this.dragging && !this.pressOnMute) tapped = this.pressStart;
    const tap = input.pressed && !this.pressButton && !onPause && !onMute;

    let keyDir = 0;
    if (input.isDown("KeyA") || input.isDown("ArrowLeft")) keyDir -= 1;
    if (input.isDown("KeyD") || input.isDown("ArrowRight")) keyDir += 1;

    switch (this.mode) {
      case "title":
        if (this.autopilot && this.sdkReady && this.modeTime > 0.8) void this.play(false);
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
        this.fixed.advance(dt * this.speed, (step) => {
          let turn = keyDir * TUNING.keySpin * step;
          if (this.autopilot) turn = botTurn(this.state, step);
          const t = Math.max(-TUNING.maxTurnPerStep, Math.min(TUNING.maxTurnPerStep, this.pendingTurn));
          this.pendingTurn -= t;
          stepBattle(MAP, this.state, turn + t, step);
          this.soundEffects();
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

    this.view.draw(this.state, {
      time: this.time,
      selected: this.mode === "build" ? this.selected : -1,
      showNext: this.state.phase === "build",
    });
    this.updateHud();
  }

  // --- flow -------------------------------------------------------------

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeTime = 0;
  }

  private showTitle(): void {
    this.setMode("title");
    this.state = this.progress.run ? restoreRun(this.progress.run) : initialState();
    const run = this.progress.run;
    const best = this.progress.bestWave > 0 ? `\nBest: ${this.progress.bestWave}/${MAP.waves.length} waves` : "";
    this.showOverlay(
      "Ring Keep",
      `Spin the ring. Aim the towers. Hold the keep.${best}`,
      this.sdkReady ? (run ? `Continue · wave ${run.wave + 1}` : "Play") : "Loading…",
      () => void this.play(false),
      run && this.sdkReady ? "New game" : null,
      () => void this.play(true),
    );
    this.overlayBtnA.enabled = this.sdkReady;
  }

  /** Play tap: GameDistribution's pre-roll, then wait for the tap that starts play. */
  private async play(fresh: boolean): Promise<void> {
    if (!this.sdkReady || this.mode !== "title") return;
    this.setMode("busy");
    this.overlay.visible = false;
    if (fresh || !this.progress.run) this.newRun();
    this.adPlayed = false;
    await this.portal.playBreak();
    // The Play tap already counts as the gesture. Only gate on another tap after an ad actually played.
    if (this.adPlayed) this.waitForTap("Tap to begin");
    else this.beginPlay();
  }

  private beginPlay(): void {
    this.portal.gameplayStart();
    this.hint.visible = false;
    this.setMode(this.state.phase === "wave" ? "wave" : "build");
  }

  /** Called by main.ts when an ad starts, so the scene knows whether a break really played. */
  noteAdStarted(): void {
    this.adPlayed = true;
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
    if (shot && now - this.lastShotAt >= 80) {
      this.lastShotAt = now;
      this.audio.play("click", { volume: 0.5, pitch: 0.55 + Math.random() * 0.1 });
    }
    if (pop && now - this.lastPopAt >= 90) {
      this.lastPopAt = now;
      this.audio.play("hit", { volume: 0.45 });
    }
    if (leak && now - this.lastLeakAt >= 250) {
      this.lastLeakAt = now;
      this.audio.play("explode", { volume: 0.5 });
    }
  }

  private newRun(): void {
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
    if (startWave(MAP, this.state)) {
      this.selected = -1;
      this.setMode("wave");
      this.audio.play("whoosh", { volume: 0.8 });
    }
  }

  private afterStep(): void {
    const s = this.state;
    if (this.mode === "wave" && s.phase === "build") {
      // Wave cleared. Play continues straight into building, so gameplay stays "on".
      this.setMode("build");
      this.saveRun();
    } else if (s.phase === "won" || s.phase === "lost") {
      this.endMap();
    }
  }

  private endMap(): void {
    this.portal.gameplayStop();
    const won = this.state.phase === "won";
    recordEnd(this.progress, this.state);
    saveProgress(this.game.storage, this.progress);
    this.setMode("ended");
    this.speed = 1;
    this.sfx(won ? "win" : "lose", won ? "win" : "lose", won ? 0.7 : 0.6);
    this.showOverlay(
      won ? "Keep held!" : "The keep fell",
      won
        ? `All ${MAP.waves.length} waves beaten with ${this.state.keep}/${TUNING.keepHp} keep left`
        : `Reached wave ${this.state.wave + 1} of ${MAP.waves.length}`,
      won ? "Play again" : "Try again",
      () => void this.afterEndAd(true),
      "Title",
      () => void this.afterEndAd(false),
    );
  }

  /** Map-complete / defeat buttons: the only place for commercialBreak. */
  private async afterEndAd(again: boolean): Promise<void> {
    if (this.mode !== "ended") return;
    this.setMode("busy");
    this.overlay.visible = false;
    await this.portal.commercialBreak();
    if (again) {
      this.newRun();
      this.waitForTap("Tap to begin");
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
      `Wave ${this.state.wave + 1} of ${MAP.waves.length}`,
      "Resume",
      () => this.resume(),
      "Quit to title",
      () => this.quitToTitle(),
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
    this.portal.gameplayStop();
    const ok = await this.portal.rewardedBreak();
    if (ok && grantReward(this.state)) this.saveRun();
    this.waitForTap(ok ? `+${TUNING.rewardGold} gold! Tap to continue` : "Tap to continue");
  }

  private saveRun(): void {
    if (this.state.phase !== "build") return;
    this.progress.run = snapshotRun(this.state);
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
      this.saveRun();
    }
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
      this.muteButton.root,
      this.hint,
    );
    for (const t of [this.overlayTitle, this.overlayBody]) t.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayTitle, this.overlayBody, this.overlayBtnA.root, this.overlayBtnB.root);
    this.overlay.visible = false;
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const fieldR = h / 2 - 22;
    this.view.setLayout(w / 2, h / 2 + 6, fieldR / TUNING.spawnRadius);

    const b = (this.pauseRect = { x: w - 78, y: 18, w: 58, h: 58 });
    this.pauseButton
      .clear()
      .roundRect(b.x, b.y, b.w, b.h, 12)
      .fill({ color: "#000000", alpha: 0.35 })
      .rect(b.x + 18, b.y + 15, 8, 28)
      .rect(b.x + 32, b.y + 15, 8, 28)
      .fill("#ffffff");

    this.muteButton.place(b.x - 18 - 60, b.y - 1);

    // Left panel: status. Right panel: building and wave controls.
    this.waveText.position.set(24, 20);
    this.goldText.position.set(24, 62);
    this.keepText.position.set(24, 104);
    this.nextText.position.set(24, 172);
    const right = w - 24 - 250;
    this.sideHint.position.set(right + 125, 110);
    this.buildBtns.forEach((btn, i) => this.placeButton(btn, right, 160 + i * 96, 250, 84));
    this.placeButton(this.rewardBtn, right, h - 214, 250, 70);
    this.placeButton(this.startBtn, right, h - 126, 250, 96);
    this.placeButton(this.speedBtn, 24, h - 110, 110, 80);
    this.hint.position.set(w / 2, h - 50);

    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: "#06121f", alpha: 0.78 });
    this.overlayTitle.position.set(w / 2, h * 0.26);
    this.overlayBody.position.set(w / 2, h * 0.44);
    this.placeButton(this.overlayBtnA, w / 2 - 190, h * 0.58, 380, 90);
    this.placeButton(this.overlayBtnB, w / 2 - 140, h * 0.58 + 110, 280, 70);
  }

  private showOverlay(
    title: string,
    body: string,
    a: string,
    onA: () => void,
    b: string | null,
    onB: () => void,
  ): void {
    this.overlayTitle.text = title;
    this.overlayBody.text = body;
    this.overlayBtnA.label.text = a;
    this.overlayBtnA.onPress = onA;
    this.overlayBtnA.enabled = true;
    this.overlayBtnB.root.visible = b !== null;
    this.overlayBtnB.label.text = b ?? "";
    this.overlayBtnB.onPress = onB;
    this.paintButton(this.overlayBtnA);
    this.paintButton(this.overlayBtnB);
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
    setText(this.waveText, `Wave ${Math.min(s.wave + 1, MAP.waves.length)}/${MAP.waves.length}`);
    setText(this.goldText, `Gold ${s.gold}`);
    setText(this.keepText, `Keep ${s.keep}/${TUNING.keepHp}`);
    this.keepBar.clear().roundRect(24, 140, 220, 14, 7).fill({ color: "#000000", alpha: 0.4 }).roundRect(24, 140, (220 * s.keep) / TUNING.keepHp, 14, 7).fill(s.keep > 6 ? "#9dff8a" : "#ff4d5e");

    // Next wave preview (build phase), one coloured dot per enemy type.
    const next = s.phase === "build" ? waveCounts(s.wave) : [];
    this.nextDots.clear();
    const lines = next.map(([kind, n]) => `     ${n} ${kind}${n === 1 ? "" : "s"}`);
    setText(this.nextText, lines.length ? ["Next wave", ...lines].join("\n") : "");
    next.forEach(([kind], i) => this.nextDots.circle(36, 223 + i * 34, 10).fill(ENEMY_COLOR[kind]));
    this.nextDots.visible = this.nextText.visible = building;

    // Tower level and next upgrade cost, under each standing tower (build phase only).
    this.levelLabels.forEach((label, i) => {
      const text = building ? towerLevelLabel(s, i) : "";
      setText(label, text);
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
      setText(btn.label, `      ${cap(kind)}  ${TUNING.towers[kind].cost}g`);
      this.paintButton(btn);
      if (showBuild) drawTower(btn.bg, kind, btn.x + 40, btn.y + btn.h / 2, 18);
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
    this.muteButton.root.visible = this.pauseButton.visible;

    if (!this.hasSpun && (building || this.mode === "wave") && s.wave <= 1) {
      this.hint.text = "Drag anywhere to spin the ring  ·  A / D";
      this.hint.visible = true;
    } else if (this.mode !== "tapToStart") {
      this.hint.visible = false;
    }
    if (this.hint.visible) this.hint.alpha = 0.65 + 0.35 * Math.sin(this.time * 4);
  }
}

function waveCounts(wave: number): [EnemyKind, number][] {
  const counts = new Map<EnemyKind, number>();
  for (const g of MAP.waves[wave] ?? []) counts.set(g.kind, (counts.get(g.kind) ?? 0) + g.count);
  return [...counts.entries()];
}

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
