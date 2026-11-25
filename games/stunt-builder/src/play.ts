import { FixedStep, Scene, type Game, type TapTarget } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { RunView } from "./render";
import { PARTS, STOCK, type Loadout, type Slot } from "./sim/car";
import { Run, scrapFor, type RunStatus } from "./sim/run";
import { COURSES } from "./sim/terrain";

/**
 * ready    run built, waiting for the first gas press (→ gameplayStart)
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

const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";
const style = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => ({
  fill: "#ffffff",
  fontFamily: FONT,
  fontSize: size,
  fontWeight: "800",
  stroke: { color: "#3b2a1a", width: 5 },
  ...extra,
});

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
  private readonly distText = new Text({ text: "", style: style(30) });
  private readonly scrapText = new Text({ text: "", style: style(28, { fill: "#ffd166" }) });
  private readonly hudGfx = new Graphics();
  private readonly hint = new Text({ text: "", style: style(28, { fontWeight: "700" }) });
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
    this.hud.addChild(this.hudGfx, this.distText, this.scrapText, this.hint);
    this.distText.position.set(24, 16);
    this.scrapText.position.set(24, 56);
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

    // Right half (or →/D/Space) = gas; left half (or ←/A) = brake.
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
    this.hint.text = this.sdkReady ? "Hold right side to drive · left side to brake" : "Loading…";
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
    this.openPanel(ENDINGS[status], body.join("\n"));
    const w = this.game.viewWidth;
    const next = status === "finished" && this.progress.course < this.progress.unlocked;
    this.addButton(w / 2 - 230, 470, 200, 70, next ? "Next course" : "Retry", () => {
      if (next) this.progress.course++;
      void this.startFromMenu();
    });
    this.addButton(w / 2 + 30, 470, 200, 70, "Garage", () => {
      this.setMode("garage");
      this.showGarage();
    });
  }

  private showGarage(): void {
    const w = this.game.viewWidth;
    this.openPanel("Garage", `Scrap: ${this.progress.scrap}`);
    const slots: Slot[] = ["wheels", "chassis", "extra"];
    slots.forEach((slot, row) => {
      const y = 230 + row * 92;
      const options = Object.entries(PARTS[slot]) as Array<[string, { label: string; cost: number; blurb: string }]>;
      options.forEach(([key, info], col) => {
        const id = `${slot}:${key}`;
        const owned = info.cost === 0 || this.progress.owned.includes(id);
        const equipped = this.progress.loadout[slot] === key;
        const label = equipped ? `✓ ${info.label}` : owned ? info.label : `${info.label} · ${info.cost}`;
        this.addButton(w / 2 - 380 + col * 390, y, 370, 74, label, () => this.choosePart(slot, key, info.cost), equipped ? "#4caf50" : owned ? "#6b5a49" : "#3d3229", info.blurb);
      });
    });
    COURSES.forEach((c, i) => {
      const locked = i > this.progress.unlocked;
      const chosen = i === this.progress.course;
      this.addButton(w / 2 - 380 + i * 260, 520, 240, 56, locked ? "🔒 Locked" : `${chosen ? "✓ " : ""}${c.name}`, () => {
        if (!locked) {
          this.progress.course = i;
          saveProgress(this.game, this.progress);
          this.showGarage();
        }
      }, chosen ? "#4caf50" : locked ? "#3d3229" : "#6b5a49");
    });
    this.addButton(w / 2 - 110, 600, 220, 70, "Drive!", () => void this.startFromMenu(), "#e9783a");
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
    this.openPanel("Paused", COURSES[this.progress.course]!.name, "Tap to resume");
  }

  private openPanel(title: string, body: string, prompt?: string): void {
    this.panel.removeChildren();
    this.buttons = [];
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.panel.addChild(new Graphics().rect(0, 0, w, h).fill({ color: "#1e140c", alpha: 0.72 }));
    const t = new Text({ text: title, style: style(60) });
    t.anchor.set(0.5);
    t.position.set(w / 2, 110);
    const b = new Text({ text: body, style: style(26, { fontWeight: "600", align: "center" }) });
    b.anchor.set(0.5, 0);
    b.position.set(w / 2, 160);
    this.panel.addChild(t, b);
    if (prompt) {
      const p = new Text({ text: prompt, style: style(34, { fill: "#ffd166" }) });
      p.anchor.set(0.5);
      p.position.set(w / 2, h * 0.7);
      this.panel.addChild(p);
    }
  }

  private addButton(x: number, y: number, w: number, h: number, label: string, onTap: () => void, color = "#e9783a", sub?: string): void {
    const g = new Graphics().roundRect(x, y, w, h, 14).fill(color).stroke({ color: "#00000055", width: 3 });
    const t = new Text({ text: label, style: style(sub ? 24 : 28, { stroke: { color: "#00000066", width: 4 } }) });
    t.anchor.set(0.5);
    t.position.set(x + w / 2, y + (sub ? h * 0.36 : h / 2));
    this.panel.addChild(g, t);
    if (sub) {
      const s = new Text({ text: sub, style: style(16, { fontWeight: "500", stroke: { color: "#00000000", width: 0 } }) });
      s.anchor.set(0.5);
      s.position.set(x + w / 2, y + h * 0.74);
      this.panel.addChild(s);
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
    setText(this.scrapText, `⚙ ${this.progress.scrap}`);
    const g = this.hudGfx.clear();
    const b = this.pauseRect;
    g.roundRect(b.x, b.y, b.w, b.h, 18).fill({ color: "#000000", alpha: 0.3 }).rect(b.x + 28, b.y + 22, 12, 44).rect(b.x + 48, b.y + 22, 12, 44).fill("#ffffff");
    if (this.run.car.loadout.extra === "booster") {
      g.roundRect(24, 96, 160, 12, 6).fill({ color: "#000000", alpha: 0.3 });
      g.roundRect(24, 96, Math.max(4, 160 * (this.run.car.boosterFuel / 3)), 12, 6).fill("#ffb02e");
    }
    if (this.mode === "driving" && this.hint.visible) {
      // Fade the control hint out over the first few seconds of driving.
      this.hint.alpha = Math.max(0, 1 - this.modeTime / 3);
      if (this.hint.alpha === 0) this.hint.visible = false;
    }
    if (this.mode === "ready") {
      this.hint.alpha = 1;
      // Show the two touch zones until the first press.
      const w = this.game.viewWidth;
      const h = this.game.designHeight;
      const a = 0.1 + 0.05 * Math.sin(this.time * 4);
      g.rect(0, 120, w / 2 - 4, h - 200).fill({ color: "#ffffff", alpha: a * 0.6 });
      g.rect(w / 2 + 4, 120, w / 2 - 4, h - 200).fill({ color: "#ffffff", alpha: a });
      this.hint.text = this.sdkReady ? "Hold right side to drive · left side to brake" : "Loading…";
      this.hint.visible = true;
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
