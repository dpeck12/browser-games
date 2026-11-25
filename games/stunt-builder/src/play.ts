import { FixedStep, Scene, Button as ThemedButton, bodyStyle, darken, displayStyle, drawPanel, themeCase, type Game, type TapTarget } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { RunView } from "./render";
import { PARTS, STOCK, type Loadout, type Slot } from "./sim/car";
import { Run, scrapFor, type RunStatus } from "./sim/run";
import { COURSES } from "./sim/terrain";
import { theme } from "./theme";

/**
 * ready    run built, waiting for the first gas press (â†’ gameplayStart)
 * driving  run in progress
 * ending   run over; the crash plays out for a moment
 * results  results panel with Retry / Garage
 * garage   swap parts, pick a course, Drive
 * paused, busy as in the other games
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

  private readonly hud = new Container();
  private readonly distText = new Text({ text: "", style: displayStyle(theme, 32) });
  private readonly scrapText = new Text({ text: "", style: displayStyle(theme, 28, { fill: theme.colors.accent }) });
  private readonly hudGfx = new Graphics();
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body) });
  private readonly hintGfx = new Graphics();
  private readonly panel = new Container();

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "driving") this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
  ) {
    super(game);
    this.progress = loadProgress(game);
    this.view = new RunView(game.designHeight);
    this.hud.addChild(this.hudGfx, this.hintGfx, this.distText, this.scrapText, this.hint);
    this.distText.position.set(28, 18);
    this.scrapText.position.set(28, 62);
    this.hint.anchor.set(0.5);
    this.root.addChild(this.view.root, this.hud, this.panel);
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
    this.hint.position.set(this.game.viewWidth / 2, this.game.designHeight * 0.88);
    if (this.mode === "garage") this.showGarage();
    if (this.mode === "results") this.showResults();
    if (this.mode === "paused") this.showPaused();
  }

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [{ ...this.pauseRect, label: "pause" }];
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
    const onPause = this.hit(this.pauseRect, p);
    if (input.pressed && (this.mode === "results" || this.mode === "garage")) {
      const b = this.buttons.find((b) => this.hit(b, p));
      b?.onTap();
    }
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && onPause);

    // Right half (or â†’/D/Space) = gas; left half (or â†/A) = brake.
    const touchGas = input.held && !onPause && p.x > this.game.viewWidth / 2;
    const touchBrake = input.held && !onPause && p.x <= this.game.viewWidth / 2;
    const gas = touchGas || input.isDown("ArrowRight") || input.isDown("KeyD") || input.isDown("Space") || input.isDown("ArrowUp");
    const brake = !gas && (touchBrake || input.isDown("ArrowLeft") || input.isDown("KeyA") || input.isDown("ArrowDown"));

    switch (this.mode) {
      case "ready":
        if (this.sdkReady && gas) {
          this.portal.gameplayStart();
          this.setMode("driving");
        }
        break;
      case "driving":
        if (pausePressed) return this.pause();
        this.fixed.advance(dt, (s) => this.run.step(s, { gas, brake }));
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
        if ((input.pressed && !onPause) || pausePressed) void this.resume();
        break;
      default:
        break;
    }

    this.view.draw(this.run, dt);
    this.updateHud();
  }

  // --- flow ------------------------------------------------------------------

  private newRun(): void {
    const course = COURSES[this.progress.course]!;
    this.run = new Run(course, this.progress.loadout);
    this.view.resetCamera(this.run);
    this.fixed.reset();
    this.panel.removeChildren();
    this.buttons = [];
    this.hint.text = this.sdkReady ? "Hold right side to drive Â· left side to brake" : "Loadingâ€¦";
    this.hint.visible = true;
    this.setMode("ready");
  }

  private endRun(): void {
    this.portal.gameplayStop();
    const ci = this.progress.course;
    const course = COURSES[ci]!;
    this.earned = scrapFor(this.run, ci);
    this.progress.scrap += this.earned;
    this.progress.best[course.id] = Math.max(this.progress.best[course.id] ?? 0, Math.floor(this.run.best));
    if (this.run.status === "finished") this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(ci + 1, COURSES.length - 1));
    saveProgress(this.game, this.progress);
    this.setMode("ending");
  }

  private async startFromMenu(): Promise<void> {
    this.setMode("busy");
    this.panel.removeChildren();
    this.buttons = [];
    // Natural break between runs: the right place for an ad.
    await this.portal.commercialBreak();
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
    this.panel.removeChildren();
    await this.portal.commercialBreak();
    this.fixed.reset();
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
    scrap.anchor.set(1, 0.5);
    scrap.position.set(w / 2 + pw / 2 - 36, 58);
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
    (this.progress.loadout as unknown as Record<Slot, string>)[slot] = key;
    saveProgress(this.game, this.progress);
    this.showGarage();
  }

  private showPaused(): void {
    this.openPanel("Paused", COURSES[this.progress.course]!.name, { w: 700, h: 360, y: 170, prompt: "Tap to resume" });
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
    setText(this.scrapText, `Scrap ${this.progress.scrap}`);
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
      g.rect(0, 160, w / 2 - 4, h - 240).fill({ color: theme.colors.ink, alpha: a * 0.6 });
      g.rect(w / 2 + 4, 160, w / 2 - 4, h - 240).fill({ color: theme.colors.primary, alpha: a });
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





