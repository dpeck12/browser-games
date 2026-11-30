import { FixedStep, MusicBed, MuteButton, PauseMenu, Scene, Shake, TeachOverlay, Button as ThemedButton, bodyStyle, darken, displayFamily, displayStyle, drawPanel, lightColour, themeCase, type BurstOptions, type Game, type GameAudio, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { RunEvents } from "./events";
import { InputGate } from "./gate";
import { RunView } from "./render";
import { PARTS, STOCK, type Loadout, type Slot } from "./sim/car";
import { Run, scrapFor, type RunStatus } from "./sim/run";
import { SFX, landingVolume } from "./sfx";
import { COURSES } from "./sim/terrain";
import { firstRunSteps, gasZone, teachVisible } from "./teach-demo";
import { theme } from "./theme";

/**
 * ready    run built, waiting for the first gas press (â†’ gameplayStart)
 * driving  run in progress
 * ending   run over; the crash plays out for a moment
 * results  results panel with Retry / Garage
 * garage   swap parts, pick a course, Drive
 * paused   shared pause menu: Resume / Home (Home abandons the run and goes back to a fresh run, the state the game opens in)
 * busy     as in the other games
 */
type Mode = "ready" | "driving" | "ending" | "results" | "garage" | "paused" | "busy";

interface Progress {
  scrap: number;
  owned: string[];
  loadout: Loadout;
  /** Highest course index unlocked. */
  unlocked: number;
  best: Record<string, number>;
  course: number;
}

interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  onTap: () => void;
  label: string;
}

/** Pixi colours are 0xRRGGBB numbers. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);
const CONFETTI = [theme.colors.primary, theme.colors.danger, theme.colors.positive, theme.colors.accent, theme.materials.gold!].map(num);
const DEBRIS = [theme.colors.primary, theme.colors.accent, theme.colors.ink, theme.materials.metal!, theme.materials.rust!].map(num);
const DUST = [num(theme.materials.sand!), num(theme.colors.surface)];

const ENDINGS: Record<Exclude<RunStatus, "driving">, string> = {
  finished: "Finish!",
  crashed: "Bonk!",
  flipped: "Flipped!",
  stuck: "Stuck!",
};

export class PlayScene extends Scene {
  private readonly fixed = new FixedStep();
  private readonly view: RunView;
  private run!: Run;
  private progress: Progress;
  private mode: Mode = "ready";
  private modeTime = 0;
  private time = 0;
  private sdkReady = false;
  private earned = 0;
  private resumeTo: Mode = "driving";
  private buttons: Button[] = [];
  private pauseRect = { x: 0, y: 8, w: 88, h: 88 };
  private readonly mute: MuteButton;
  /** Ad breaks: before every second run, never before the first, never on pause or resume. */
  private readonly breaks: RunBreaks;
  /** Background music, on only while a run is being driven. */
  private readonly music: MusicBed;
  private readonly shake = new Shake(12, 0, 2.2, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
  /** Ignores gas/brake held over from the tap that started or resumed the run (#169). */
  private readonly gate = new InputGate();
  /** First-minute ghost-hand demo of the gas zone; remembered in the save once finished or skipped. */
  private readonly teach: TeachOverlay;
  private events = new RunEvents(0);
  /** Best distance (m) on the current course before this run. */
  private prevBest = 0;

  private readonly hud = new Container();
  private readonly distText = new Text({ text: "", style: displayStyle(theme, 32) });
  private readonly scrapText = new Text({ text: "", style: displayStyle(theme, 28, { fill: theme.colors.accent }) });
  private readonly hudGfx = new Graphics();
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body) });
  private readonly hintGfx = new Graphics();
  private readonly panel = new Container();
  /** Rebuilt by showPaused (the view width changes on resize); null when not paused. */
  private pauseMenu: PauseMenu | null = null;

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "driving") this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.breaks = new RunBreaks(portal);
    this.music = MusicBed.forAudio(audio, "scrapyardClimb");
    this.teach = new TeachOverlay(game.storage, "first-run", { color: theme.colors.text, textColor: theme.colors.text, panelColor: theme.colors.surface, fontFamily: displayFamily(theme) });
    this.progress = loadProgress(game);
    this.view = new RunView(game.designHeight);
    this.hud.addChild(this.hudGfx, this.hintGfx, this.distText, this.scrapText, this.hint);
    this.distText.position.set(28, 18);
    this.scrapText.position.set(28, 62);
    this.hint.anchor.set(0.5);
    // The mute button is the last child, so it is visible and tappable on every screen.
    this.root.addChild(this.view.root, this.hud, this.teach.root, this.panel, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.newRun();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.sdkReady = true;
  }

  override resize(): void {
    this.view.setViewWidth(this.game.viewWidth);
    this.pauseRect = { x: this.game.viewWidth - 100, y: 8, w: 88, h: 88 };
    this.mute.place(this.pauseRect.x - 88 - 12, this.pauseRect.y);
    this.hint.position.set(this.game.viewWidth / 2, this.game.designHeight * 0.88);
    this.teach.place(this.game.viewWidth, this.game.designHeight);
    if (this.teach.active) this.teach.start(firstRunSteps(this.game.viewWidth, this.game.designHeight));
    if (this.mode === "garage") this.showGarage();
    if (this.mode === "results") this.showResults();
    if (this.mode === "paused") this.showPaused();
  }

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [{ ...this.pauseRect, label: "pause" }, { x: this.pauseRect.x - 100, y: this.pauseRect.y, w: 88, h: 88, label: "mute" }];
    if (this.mode === "results" || this.mode === "garage") {
      for (const b of this.buttons) out.push({ x: b.x, y: b.y, w: b.w, h: b.h, label: b.label });
    }
    return out;
  }

  update(dt: number): void {
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "driving") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    this.music.update(this.mode === "driving");
    // Mute button / M key: never counts as gas, a menu button press or "tap to resume".
    const muteTap = input.pointerPressed && this.mute.contains(p);
    if (muteTap) this.mute.toggle();
    if (input.wasPressed("KeyM")) this.mute.toggle();
    const onPause = this.hit(this.pauseRect, p) || this.mute.contains(p);
    if (input.pressed && !muteTap && (this.mode === "results" || this.mode === "garage")) {
      const b = this.buttons.find((b) => this.hit(b, p));
      b?.onTap();
    }
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && this.hit(this.pauseRect, p));

    // Right half (or â†’/D/Space) = gas; left half (or â†/A) = brake.
    // Skip on the teach demo is a button press: never gas, and the gate holds input until that finger lifts.
    const onSkip = input.pointerPressed && this.teach.skipContains(p);
    if (onSkip) {
      this.teach.skip();
      this.gate.lock();
    }
    const touchGas = input.held && !onPause && !onSkip && p.x > this.game.viewWidth / 2;
    const touchBrake = input.held && !onPause && !onSkip && p.x <= this.game.viewWidth / 2;
    const rawGas = touchGas || input.isDown("ArrowRight") || input.isDown("KeyD") || input.isDown("Space") || input.isDown("ArrowUp");
    const rawBrake = !rawGas && (touchBrake || input.isDown("ArrowLeft") || input.isDown("KeyA") || input.isDown("ArrowDown"));

    const { gas, brake } = this.gate.filter({ gas: rawGas, brake: rawBrake });

    switch (this.mode) {
      case "ready":
        if (this.sdkReady && gas) {
          // A real, ungated gas press starts the run: that is the demonstrated action.
          this.teach.complete();
          this.portal.gameplayStart();
          this.setMode("driving");
        }
        break;
      case "driving":
        if (pausePressed) return this.pause();
        this.fixed.advance(dt, (s) => this.run.step(s, { gas, brake }));
        for (const e of this.events.observe(this.run, gas, dt)) this.onEvent(e);
        if (this.run.status !== "driving") this.endRun();
        break;
      case "ending":
        this.fixed.advance(dt, (s) => this.run.step(s, { gas: false, brake: false }));
        if (this.modeTime > 1.2) {
          this.setMode("results");
          this.showResults();
        }
        break;
      case "paused":
      {
        // Only the two buttons act; a stray tap does nothing. P, Esc and the pause button still resume.
        const choice = input.pressed && !onPause ? this.pauseMenu?.tapAt(p) : null;
        if (pausePressed || choice === "resume") void this.resume();
        else if (choice === "home") this.goHome();
        break;
      }
      default:
        break;
    }

    // Ghost hand: only while waiting for the first press (never paused, in an ad break, or mid-run). Real dt.
    this.teach.root.visible = teachVisible(this.mode, this.sdkReady, this.teach.active);
    if (this.teach.root.visible) this.teach.update(dt);

    this.view.draw(this.run, dt);
    this.shake.update(dt);
    this.shake.apply(this.view.shakeLayer);
    this.updateHud();
  }

  // --- flow ------------------------------------------------------------------

  private newRun(): void {
    const course = COURSES[this.progress.course]!;
    this.run = new Run(course, this.progress.loadout);
    this.prevBest = this.progress.best[course.id] ?? 0;
    this.view.bestMarker = this.prevBest;
    this.events = new RunEvents(this.prevBest);
    this.view.resetCamera(this.run);
    this.gate.lock();
    this.fixed.reset();
    this.panel.removeChildren();
    this.buttons = [];
    if (!this.teach.active) this.teach.start(firstRunSteps(this.game.viewWidth, this.game.designHeight));
    this.hint.text = this.sdkReady ? "Hold right side to drive Â· left side to brake" : "Loadingâ€¦";
    this.hint.visible = true;
    this.setMode("ready");
  }

  private endRun(): void {
    this.portal.gameplayStop();
    this.breaks.runEnded();
    const ci = this.progress.course;
    const course = COURSES[ci]!;
    this.earned = scrapFor(this.run, ci);
    this.progress.scrap += this.earned;
    this.progress.best[course.id] = Math.max(this.progress.best[course.id] ?? 0, Math.floor(this.run.best));
    if (this.run.status === "finished") this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(ci + 1, COURSES.length - 1));
    saveProgress(this.game, this.progress);
    this.setMode("ending");
    this.endEffects();
  }

  /** Sound, shake and particles for how the run ended. */
  private endEffects(): void {
    const car = this.run.car.position;
    switch (this.run.status) {
      case "finished":
        this.audio.play(SFX.finish);
        this.view.burst(car.x, car.y - 1, { count: 40, colors: CONFETTI, speed: [160, 520], life: [0.6, 1.3], size: [4, 9], gravity: 500, angle: -Math.PI / 2, spread: Math.PI });
        break;
      case "crashed":
      case "flipped":
        this.audio.play(SFX.crash);
        this.shake.add(0.8);
        this.view.burst(car.x, car.y, { count: 36, colors: DEBRIS, speed: [120, 480], life: [0.4, 1], size: [3, 8], gravity: 900 });
        break;
      default:
        this.audio.play(SFX.stuck);
        break;
    }
  }

  private onEvent(e: ReturnType<RunEvents["observe"]>[number]): void {
    switch (e.kind) {
      case "engine":
        this.audio.play(SFX.engine);
        break;
      case "boost":
        this.audio.play(SFX.boost);
        break;
      case "landing": {
        this.audio.play(SFX.landing, { volume: landingVolume(e.airtime) });
        this.shake.add(Math.min(0.3, e.airtime * 0.2));
        const dust: BurstOptions = { count: 10, colors: DUST, speed: [40, 200], life: [0.3, 0.7], size: [3, 7], gravity: 200, angle: -Math.PI / 2, spread: Math.PI * 0.9 };
        this.view.burst(e.x, e.y + 0.6, dust);
        break;
      }
      case "newBest":
        this.audio.play(SFX.star);
        this.view.burst(this.run.car.position.x, this.run.car.position.y - 1.2, { count: 14, colors: CONFETTI, speed: [100, 300], life: [0.5, 1], size: [3, 6], gravity: 300 });
        break;
    }
  }

  private async startFromMenu(): Promise<void> {
    this.setMode("busy");
    this.panel.removeChildren();
    this.buttons = [];
    // Natural break between runs: an ad before every second run, never before the first.
    await this.breaks.beforeNextRun();
    this.newRun();
  }

  private pause(): void {
    this.resumeTo = this.mode;
    this.portal.gameplayStop();
    this.setMode("paused");
    this.showPaused();
  }

  private async resume(): Promise<void> {
    this.setMode("busy");
    this.pauseMenu = null;
    this.panel.removeChildren();
    // No ad on resume: a player could trigger one just by pressing pause.
    this.fixed.reset();
    this.gate.lock();
    this.portal.gameplayStart();
    this.setMode(this.resumeTo);
  }

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeTime = 0;
    if (m !== "ready") this.hint.visible = m === "driving" && this.time < 8;
  }

  // --- panels -----------------------------------------------------------------

  private showResults(): void {
    const status = this.run.status as Exclude<RunStatus, "driving">;
    const course = COURSES[this.progress.course]!;
    const body = [
      `${Math.floor(this.run.best)} m of ${course.length} m on ${course.name}`,
      `+${this.earned} scrap  (you have ${this.progress.scrap})`,
    ];
    if (status !== "finished" && this.cheapestUpgrade() !== null && this.progress.scrap >= this.cheapestUpgrade()!) {
      body.push("You can afford an upgrade in the garage!");
    }
    const w = this.game.viewWidth;
    const top = this.openPanel(ENDINGS[status], body.join("\n"), { w: 880, h: 440, y: 110 });
    const next = status === "finished" && this.progress.course < this.progress.unlocked;
    const by = top + 440 - 100 - 44;
    this.addCoreButton(next ? "Next course" : "Retry", "primary", 340, w / 2 - 190, by, () => {
      if (next) this.progress.course++;
      void this.startFromMenu();
    });
    this.addCoreButton("Garage", "secondary", 340, w / 2 + 190, by, () => {
      this.setMode("garage");
      this.showGarage();
    });
  }

  private showGarage(): void {
    const w = this.game.viewWidth;
    const pw = Math.min(1200, w - 40);
    this.openPanel("Garage", "", { w: pw, h: 688, y: 16, titleY: 58 });
    const scrap = new Text({ text: `Scrap: ${this.progress.scrap}`, style: displayStyle(theme, theme.scale.body, { fill: theme.colors.accent }) });
    // Left side: the mute button sits over the panel's top-right corner.
    scrap.anchor.set(0, 0.5);
    scrap.position.set(w / 2 - pw / 2 + 36, 58);
    this.panel.addChild(scrap);
    const colW = (pw - 60) / 2;
    const slots: Slot[] = ["wheels", "chassis", "extra"];
    slots.forEach((slot, row) => {
      const y = 96 + row * 108;
      const options = Object.entries(PARTS[slot]) as Array<[string, { label: string; cost: number; blurb: string }]>;
      options.forEach(([key, info], col) => {
        const id = `${slot}:${key}`;
        const owned = info.cost === 0 || this.progress.owned.includes(id);
        const equipped = this.progress.loadout[slot] === key;
        const label = equipped ? `✓ ${info.label}` : owned ? info.label : `${info.label} · ${info.cost}`;
        const x = w / 2 - pw / 2 + 30 + col * (colW + 0);
        this.addButton(x + (col ? 10 : 0), y, colW - 10, 92, label, () => this.choosePart(slot, key, info.cost), equipped ? "equipped" : owned ? "owned" : "locked", info.blurb);
      });
    });
    const cw = (pw - 60 - 2 * 16) / 3;
    COURSES.forEach((c, i) => {
      const locked = i > this.progress.unlocked;
      const chosen = i === this.progress.course;
      this.addButton(w / 2 - pw / 2 + 30 + i * (cw + 16), 428, cw, 88, locked ? "Locked" : `${chosen ? "✓ " : ""}${c.name}`, () => {
        if (!locked) {
          this.progress.course = i;
          saveProgress(this.game, this.progress);
          this.showGarage();
        }
      }, chosen ? "equipped" : locked ? "locked" : "owned");
    });
    this.addCoreButton("Drive!", "primary", 340, w / 2, 604, () => void this.startFromMenu());
  }

  private choosePart(slot: Slot, key: string, cost: number): void {
    const id = `${slot}:${key}`;
    const owned = cost === 0 || this.progress.owned.includes(id);
    if (!owned) {
      if (this.progress.scrap < cost) return;
      this.progress.scrap -= cost;
      this.progress.owned.push(id);
    }
    if (!owned) this.audio.play(SFX.buy);
    (this.progress.loadout as unknown as Record<Slot, string>)[slot] = key;
    saveProgress(this.game, this.progress);
    this.showGarage();
  }

  private showPaused(): void {
    this.panel.removeChildren();
    this.buttons = [];
    this.pauseMenu = new PauseMenu(theme, { w: this.game.viewWidth, h: this.game.designHeight });
    this.pauseMenu.show(COURSES[this.progress.course]!.name);
    this.panel.addChild(this.pauseMenu.root);
  }

  /** Pause menu, Home: abandon this run and go back to a fresh run of the course (the state the game opens in; it has no title screen). */
  private goHome(): void {
    this.pauseMenu = null;
    this.newRun();
  }

  /** Dimmer plus a content-sized panel with a heading and body text. Returns the panel's top edge. */
  private openPanel(title: string, body: string, o: { w: number; h: number; y: number; titleY?: number; prompt?: string }): number {
    this.panel.removeChildren();
    this.buttons = [];
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const g = new Graphics().rect(0, 0, w, h).fill({ color: theme.colors.overlay, alpha: 0.75 });
    drawPanel(g, theme, w / 2 - o.w / 2, o.y, o.w, o.h);
    this.panel.addChild(g);
    const t = new Text({ text: themeCase(theme, title), style: displayStyle(theme, theme.scale.heading, { fill: theme.colors.accent }) });
    t.anchor.set(0.5);
    t.position.set(w / 2, o.titleY ?? o.y + 70);
    this.panel.addChild(t);
    if (body) {
      const b = new Text({ text: body, style: bodyStyle(theme, theme.scale.body, { align: "center", wordWrap: true, wordWrapWidth: o.w - 80 }) });
      b.anchor.set(0.5, 0);
      b.position.set(w / 2, o.y + 120);
      this.panel.addChild(b);
    }
    if (o.prompt) {
      const p = new Text({ text: o.prompt, style: displayStyle(theme, theme.scale.button, { fill: theme.colors.primary }) });
      p.anchor.set(0.5);
      p.position.set(w / 2, o.y + o.h - 70);
      this.panel.addChild(p);
    }
    return o.y;
  }

  /** Core themed button, centred at (cx, cy). */
  private addCoreButton(label: string, kind: "primary" | "secondary", w: number, cx: number, cy: number, onTap: () => void): void {
    const b = new ThemedButton(theme, label, kind, w);
    b.place(cx, cy);
    this.panel.addChild(b.root);
    this.buttons.push({ x: cx - w / 2, y: cy - theme.shape.buttonHeight / 2, w, h: theme.shape.buttonHeight, onTap, label });
  }

  /**
   * Compact garage button: a local copy of the core Button shape rules (radius, ink outline, lip) with a 28-unit
   * label and a 24-unit blurb, because the core Button's fixed 40-unit label does not fit two lines of text.
   */
  private addButton(x: number, y: number, w: number, h: number, label: string, onTap: () => void, state: "equipped" | "owned" | "locked", sub?: string): void {
    const fill = state === "equipped" ? theme.colors.positive : state === "owned" ? theme.colors.secondary : theme.colors.surface;
    const ink = state === "equipped" ? theme.colors.onPrimary : state === "owned" ? theme.colors.text : theme.colors.textMuted;
    const s = theme.shape;
    const g = new Graphics();
    if (s.lip > 0) g.roundRect(x, y + s.lip, w, h, s.radius).fill(darken(fill, 0.3));
    g.roundRect(x, y, w, h, s.radius).fill(fill);
    // Soft toy gloss: a short light bar near the top of the button.
    g.roundRect(x + s.radius * 0.6, y + 8, w - s.radius * 1.2, Math.min(14, h * 0.14), 7).fill({ color: lightColour(theme), alpha: 0.3 });
    if (s.outline > 0) g.roundRect(x, y, w, h, s.radius).stroke({ color: theme.colors.ink, width: s.outline });
    const t = new Text({ text: themeCase(theme, label), style: displayStyle(theme, 28, { fill: ink }) });
    t.anchor.set(0.5);
    t.position.set(x + w / 2, y + (sub ? h * 0.32 : h / 2));
    this.panel.addChild(g, t);
    if (sub) {
      const bt = new Text({ text: sub, style: bodyStyle(theme, theme.scale.caption, { fill: ink }) });
      bt.anchor.set(0.5);
      bt.position.set(x + w / 2, y + h * 0.72);
      this.panel.addChild(bt);
    }
    this.buttons.push({ x, y, w, h, onTap, label });
  }
  private cheapestUpgrade(): number | null {
    let best: number | null = null;
    for (const slot of Object.keys(PARTS) as Slot[]) {
      for (const [key, info] of Object.entries(PARTS[slot])) {
        if (info.cost > 0 && !this.progress.owned.includes(`${slot}:${key}`)) best = best === null ? info.cost : Math.min(best, info.cost);
      }
    }
    return best;
  }

  private updateHud(): void {
    const course = COURSES[this.progress.course]!;
    const d = Math.floor(this.run.distance);
    setText(this.distText, `${d} / ${course.length} m`);
    const bestNow = Math.max(this.prevBest, Math.floor(this.run.best));
    setText(this.scrapText, `Scrap ${this.progress.scrap}` + (bestNow > 0 ? `  Best ${bestNow} m` : ""));
    const g = this.hudGfx.clear();
    const hudW = Math.max(220, this.distText.width + 56);
    drawPanel(g, theme, 12, 8, hudW, 104);
    const b = this.pauseRect;
    const s = theme.shape;
    if (s.lip > 0) g.roundRect(b.x, b.y + s.lip, b.w, b.h, s.radius).fill(darken(theme.colors.surface, 0.3));
    g.roundRect(b.x, b.y, b.w, b.h, s.radius).fill(theme.colors.surface);
    if (s.outline > 0) g.roundRect(b.x, b.y, b.w, b.h, s.radius).stroke({ color: theme.colors.ink, width: s.outline });
    g.roundRect(b.x + 28, b.y + 22, 12, 44, 4).roundRect(b.x + 48, b.y + 22, 12, 44, 4).fill(theme.colors.ink);
    if (this.run.car.loadout.extra === "booster") {
      g.roundRect(12, 124, 172, 22, 11).fill(theme.colors.surface).stroke({ color: theme.colors.ink, width: 3 });
      g.roundRect(18, 130, Math.max(10, 160 * (this.run.car.boosterFuel / 3)), 10, 5).fill(theme.materials.fire!);
    }
    if (this.mode === "driving" && this.hint.visible) {
      // Fade the control hint out over the first few seconds of driving.
      this.hint.alpha = Math.max(0, 1 - this.modeTime / 3);
      if (this.hint.alpha === 0) this.hint.visible = false;
    }
    if (this.mode === "ready") {
      this.hint.alpha = 1;
      // Show the two touch zones until the first press: gas side in primary, brake side in ink.
      const w = this.game.viewWidth;
      const h = this.game.designHeight;
      const a = 0.12 + 0.06 * Math.sin(this.time * 4);
      const gz = gasZone(w, h);
      g.rect(0, 160, w / 2 - 4, h - 240).fill({ color: theme.colors.ink, alpha: a * 0.6 });
      g.rect(gz.x, gz.y, gz.w, gz.h).fill({ color: theme.colors.primary, alpha: a });
      this.hint.text = this.sdkReady ? "Hold right side to drive · left side to brake" : "Loading…";
      this.hint.visible = true;
    }
    const hg = this.hintGfx.clear();
    hg.alpha = this.hint.visible ? this.hint.alpha : 0;
    if (this.hint.visible) {
      const hw = this.hint.width + 60;
      drawPanel(hg, theme, this.hint.x - hw / 2, this.hint.y - 34, hw, 68);
    }
  }
  private hit(r: { x: number; y: number; w: number; h: number }, p: { x: number; y: number }): boolean {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }
}

function loadProgress(game: Game): Progress {
  const p = game.storage.get<Partial<Progress>>("progress-v1", {});
  return {
    scrap: p.scrap ?? 0,
    owned: p.owned ?? [],
    loadout: { ...STOCK, ...(p.loadout ?? {}) },
    unlocked: p.unlocked ?? 0,
    best: p.best ?? {},
    course: Math.min(p.course ?? 0, p.unlocked ?? 0),
  };
}

function saveProgress(game: Game, p: Progress): void {
  game.storage.set("progress-v1", p);
}

function setText(t: Text, v: string): void {
  if (t.text !== v) t.text = v;
}





