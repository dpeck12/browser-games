import { Scene, type Game, type TapTarget } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { LEVELS } from "./levels";
import { PPM, SiteView } from "./render";
import { Demolition, GROUND_Y, type Result } from "./sim/world";

/**
 * plan      place charges (drag from the tray), then tap Detonate
 * fuse      short countdown, charges flash
 * blast     physics runs until everything settles
 * results   stars + Retry / Next (ad break when leaving)
 * paused, busy as in the other games
 */
type Mode = "plan" | "fuse" | "blast" | "results" | "paused" | "busy";

const FUSE_S = 0.6;
const PICK_RADIUS_M = 0.6;
const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";
const style = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => ({
  fill: "#ffffff",
  fontFamily: FONT,
  fontSize: size,
  fontWeight: "800",
  stroke: { color: "#3a2a1a", width: 5 },
  ...extra,
});

interface Progress {
  unlocked: number;
  stars: Record<string, number>;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class PlayScene extends Scene {
  private readonly view: SiteView;
  private levelIndex: number;
  private site!: Demolition;
  private charges: Array<{ x: number; y: number }> = [];
  private dragging: { x: number; y: number } | null = null;
  private mode: Mode = "plan";
  private modeTime = 0;
  private time = 0;
  private started = false;
  private sdkReady = false;
  private result: Result | null = null;
  private progress: Progress;
  private resumeTo: Mode = "plan";
  private stepAcc = 0;

  private readonly hud = new Container();
  private readonly ui = new Graphics();
  private readonly title = new Text({ text: "", style: style(28) });
  private readonly goal = new Text({ text: "", style: style(20, { fontWeight: "600" }) });
  private readonly hint = new Text({ text: "", style: style(26, { fontWeight: "700" }) });
  private readonly detonateText = new Text({ text: "Detonate!", style: style(28) });
  private readonly panel = new Container();
  private pauseRect: Rect = { x: 0, y: 8, w: 88, h: 88 };
  private trayRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private detonateRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private buttons: Array<Rect & { onTap: () => void; label: string }> = [];

  private readonly onVisibility = () => {
    if (document.hidden && (this.mode === "plan" || this.mode === "blast" || this.mode === "fuse")) this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    startLevel?: number,
  ) {
    super(game);
    this.progress = game.storage.get<Progress>("progress-v1", { unlocked: 0, stars: {} });
    this.levelIndex = clampLevel(startLevel ?? this.progress.unlocked);
    this.view = new SiteView(game.designHeight);
    this.title.position.set(24, 16);
    this.goal.position.set(24, 54);
    this.hint.anchor.set(0.5);
    this.detonateText.anchor.set(0.5);
    this.hud.addChild(this.ui, this.title, this.goal, this.hint, this.detonateText);
    this.root.addChild(this.view.root, this.hud, this.panel);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.loadLevel(this.levelIndex);
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.sdkReady = true;
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.view.setViewWidth(w);
    this.pauseRect = { x: w - 100, y: 8, w: 88, h: 88 };
    this.trayRect = { x: 24, y: h - 108, w: 240, h: 88 };
    this.detonateRect = { x: w - 244, y: h - 108, w: 220, h: 88 };
    this.detonateText.position.set(this.detonateRect.x + 110, this.detonateRect.y + 44);
    this.hint.position.set(w / 2, 120);
    if (this.mode === "results") this.showResults();
    if (this.mode === "paused") this.showPaused();
  }

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [];
    if (this.mode === "plan" || this.mode === "fuse" || this.mode === "blast") out.push({ ...this.pauseRect, label: "pause" });
    if (this.mode === "plan") {
      out.push({ ...this.trayRect, label: "charge tray" }, { ...this.detonateRect, label: "Detonate" });
    }
    if (this.mode === "results") for (const b of this.buttons) out.push({ x: b.x, y: b.y, w: b.w, h: b.h, label: b.label });
    return out;
  }
  update(dt: number): void {
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode !== "paused" && this.mode !== "busy" && this.mode !== "results") this.pause();
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && hit(this.pauseRect, p));

    switch (this.mode) {
      case "plan":
        if (pausePressed) return this.pause();
        if (this.sdkReady) this.updatePlanning(p);
        break;
      case "fuse":
        if (this.modeTime >= FUSE_S) {
          this.site.detonate(this.charges);
          this.site.time = 0;
          this.setMode("blast");
        }
        break;
      case "blast":
        if (pausePressed) return this.pause();
        this.stepAcc += dt;
        while (this.stepAcc >= 1 / 60) {
          this.site.step();
          this.stepAcc -= 1 / 60;
        }
        if (this.site.settled || this.modeTime > 9) this.finish();
        break;
      case "results":
        if (input.pressed) this.buttons.find((b) => hit(b, p))?.onTap();
        break;
      case "paused":
        if (input.pressed || pausePressed) void this.resume();
        break;
      default:
        break;
    }

    const shown = this.dragging ? [...this.charges, this.dragging] : this.charges;
    this.view.draw(this.site, shown, dt, this.mode === "fuse" ? this.modeTime : 0);
    this.drawHud();
  }

  // --- planning -------------------------------------------------------------------

  private updatePlanning(p: { x: number; y: number }): void {
    const input = this.game.input;
    const world = this.view.toWorld(p.x, p.y);
    const left = this.site.level.charges - this.charges.length;

    if (input.pressed) {
      if (hit(this.detonateRect, p) && this.charges.length > 0) {
        this.begin();
        this.setMode("fuse");
        return;
      }
      if (hit(this.trayRect, p) && left > 0) {
        this.begin();
        this.dragging = world;
      } else {
        // Pick up a placed charge to move or remove it.
        const i = this.charges.findIndex((c) => Math.hypot(c.x - world.x, c.y - world.y) < PICK_RADIUS_M);
        if (i >= 0) {
          this.begin();
          this.dragging = this.charges.splice(i, 1)[0]!;
        }
      }
    }
    if (this.dragging && input.held) {
      this.dragging = { x: world.x, y: Math.min(world.y, GROUND_Y - 0.2) };
    }
    if (this.dragging && input.released) {
      // Dropped back on the tray (or below ground): charge returns to the tray.
      if (!hit(this.trayRect, p) && world.y < GROUND_Y) this.charges.push(this.dragging);
      this.dragging = null;
    }
  }

  /** First interaction of the level counts as gameplay start. */
  private begin(): void {
    if (this.started) return;
    this.started = true;
    this.portal.gameplayStart();
  }

  // --- flow -----------------------------------------------------------------------------

  private loadLevel(i: number): void {
    this.levelIndex = clampLevel(i);
    const lv = LEVELS[this.levelIndex]!;
    this.site = new Demolition(lv);
    // Let the structure settle onto its welds before the player sees it.
    for (let k = 0; k < 20; k++) this.site.step();
    this.charges = [];
    this.dragging = null;
    this.result = null;
    this.started = false;
    this.panel.removeChildren();
    this.buttons = [];
    this.title.text = `${this.levelIndex + 1}/${LEVELS.length} · ${lv.name}`;
    this.goal.text = `Drop ${Math.round(lv.goal * 100)}% of the blocks on the target · don't hit the cottage`;
    this.setMode("plan");
  }

  private finish(): void {
    this.portal.gameplayStop();
    this.result = this.site.result(this.charges.length);
    const id = this.site.level.id;
    if (this.result.cleared) {
      this.progress.stars[id] = Math.max(this.progress.stars[id] ?? 0, this.result.stars);
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(this.levelIndex + 1, LEVELS.length - 1));
      this.game.storage.set("progress-v1", this.progress);
    }
    this.setMode("results");
    this.showResults();
  }

  private showResults(): void {
    const r = this.result!;
    const w = this.game.viewWidth;
    const lines = [
      `${r.onTarget} of ${r.total} blocks on target (needed ${Math.ceil(this.site.level.goal * r.total)})`,
      r.cottageSafe ? "Cottage untouched ★" : "Cottage got a dent",
      r.chargesUsed < this.site.level.charges ? "Charges to spare ★" : `Used all ${r.chargesUsed} charges`,
    ];
    this.openPanel(r.cleared ? `${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)}` : "Still standing!", lines.join("\n"));
    const last = this.levelIndex === LEVELS.length - 1;
    this.addButton(w / 2 - 230, 470, 200, 70, "Retry", () => void this.leaveResults(this.levelIndex));
    if (r.cleared) this.addButton(w / 2 + 30, 470, 200, 70, last ? "Play again" : "Next", () => void this.leaveResults(last ? 0 : this.levelIndex + 1));
  }

  private async leaveResults(next: number): Promise<void> {
    this.setMode("busy");
    this.panel.removeChildren();
    this.buttons = [];
    // Natural break between attempts: the right place for an ad.
    await this.portal.commercialBreak();
    this.loadLevel(next);
  }

  private pause(): void {
    if (this.mode === "paused" || this.mode === "busy") return;
    this.resumeTo = this.mode;
    this.portal.gameplayStop();
    this.setMode("paused");
    this.showPaused();
  }

  private showPaused(): void {
    this.openPanel("Paused", LEVELS[this.levelIndex]!.name, "Tap to resume");
  }

  private async resume(): Promise<void> {
    this.setMode("busy");
    this.panel.removeChildren();
    await this.portal.commercialBreak();
    if (this.started) this.portal.gameplayStart();
    this.setMode(this.resumeTo);
  }

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeTime = 0;
  }

  // --- HUD / panels -----------------------------------------------------------------------

  private drawHud(): void {
    const g = this.ui.clear();
    const b = this.pauseRect;
    g.roundRect(b.x, b.y, b.w, b.h, 18).fill({ color: "#000000", alpha: 0.3 }).rect(b.x + 28, b.y + 22, 12, 44).rect(b.x + 48, b.y + 22, 12, 44).fill("#ffffff");
    const planning = this.mode === "plan";
    this.detonateText.visible = planning;
    this.hint.visible = planning && this.charges.length === 0 && !this.dragging;
    this.hint.text = this.sdkReady ? "Drag a charge onto the tower" : "Loading…";
    if (!planning) return;
    const t = this.trayRect;
    g.roundRect(t.x, t.y, t.w, t.h, 14).fill({ color: "#3a2a1a", alpha: 0.55 });
    const left = this.site.level.charges - this.charges.length - (this.dragging ? 1 : 0);
    for (let i = 0; i < this.site.level.charges; i++) {
      const x = t.x + 40 + i * 58;
      if (i < left) this.view.drawTrayCharge(g, x, t.y + t.h / 2 + 6);
      else g.roundRect(x - 11, t.y + 22, 22, 28, 5).stroke({ color: "#ffffff", width: 2, alpha: 0.3 });
    }
    const d = this.detonateRect;
    const ready = this.charges.length > 0;
    g.roundRect(d.x, d.y, d.w, d.h, 14).fill(ready ? "#e63946" : "#6b5f57").stroke({ color: "#00000055", width: 3 });
    this.detonateText.alpha = ready ? 0.85 + 0.15 * Math.sin(this.time * 6) : 0.5;
    if (this.hint.visible) this.hint.alpha = 0.7 + 0.3 * Math.sin(this.time * 4);
  }

  private openPanel(title: string, body: string, prompt?: string): void {
    this.panel.removeChildren();
    this.buttons = [];
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.panel.addChild(new Graphics().rect(0, 0, w, h).fill({ color: "#1a120a", alpha: 0.7 }));
    const t = new Text({ text: title, style: style(64, { fill: "#ffd166" }) });
    t.anchor.set(0.5);
    t.position.set(w / 2, 140);
    const b = new Text({ text: body, style: style(26, { fontWeight: "600", align: "center" }) });
    b.anchor.set(0.5, 0);
    b.position.set(w / 2, 220);
    this.panel.addChild(t, b);
    if (prompt) {
      const pr = new Text({ text: prompt, style: style(34, { fill: "#ffd166" }) });
      pr.anchor.set(0.5);
      pr.position.set(w / 2, h * 0.72);
      this.panel.addChild(pr);
    }
  }

  private addButton(x: number, y: number, w: number, h: number, label: string, onTap: () => void): void {
    const g = new Graphics().roundRect(x, y, w, h, 14).fill("#e9783a").stroke({ color: "#00000055", width: 3 });
    const t = new Text({ text: label, style: style(30) });
    t.anchor.set(0.5);
    t.position.set(x + w / 2, y + h / 2);
    this.panel.addChild(g, t);
    this.buttons.push({ x, y, w, h, onTap, label });
  }
}

function hit(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function clampLevel(i: number): number {
  return Math.max(0, Math.min(LEVELS.length - 1, Math.floor(i)));
}

export { PPM };
