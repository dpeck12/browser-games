import { Button, Scene, bodyStyle, darken, displayStyle, drawPanel, themeCase, type Game, type TapTarget } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { LEVELS } from "./levels";
import { PPM, SiteView } from "./render";
import { Demolition, GROUND_Y, type Result } from "./sim/world";
import { theme } from "./theme";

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
  private readonly title = new Text({ text: "", style: displayStyle(theme, 32, { fill: theme.colors.text }) });
  private readonly goal = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: theme.colors.text }) });
  private readonly detonateText = new Text({ text: themeCase(theme, "Detonate!"), style: displayStyle(theme, theme.scale.button, { fill: theme.colors.onPrimary }) });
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
    this.view = new SiteView(game.designHeight, theme);
    this.title.position.set(24, 14);
    this.goal.position.set(24, 58);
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
    this.trayRect = { x: 24, y: h - 118, w: 240, h: 88 };
    this.detonateRect = { x: w - 284, y: h - 118, w: 260, h: 88 };
    this.detonateText.position.set(this.detonateRect.x + 130, this.detonateRect.y + 44);
    this.hint.position.set(w / 2, 130);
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
    this.title.text = themeCase(theme, `${this.levelIndex + 1}/${LEVELS.length} · ${lv.name}`);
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
    this.openPanel(r.cleared ? `${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)}` : "Still standing!", lines.join("\n"), undefined, 560);
    const last = this.levelIndex === LEVELS.length - 1;
    const cy = 470;
    if (r.cleared) {
      this.addButton(w / 2 - 170, cy, 300, "Retry", "secondary", () => void this.leaveResults(this.levelIndex));
      this.addButton(w / 2 + 170, cy, 300, last ? "Play again" : "Next", "primary", () => void this.leaveResults(last ? 0 : this.levelIndex + 1));
    } else {
      this.addButton(w / 2, cy, 300, "Retry", "primary", () => void this.leaveResults(this.levelIndex));
    }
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
    this.openPanel("Paused", LEVELS[this.levelIndex]!.name, "Tap to resume", 340);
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
    const sh = theme.shape;
    g.roundRect(b.x, b.y + sh.lip, b.w, b.h, sh.radius).fill(darken(theme.colors.surface, 0.3));
    g.roundRect(b.x, b.y, b.w, b.h, sh.radius).fill(theme.colors.surface).stroke({ color: theme.colors.ink, width: sh.outline });
    g.roundRect(b.x + 28, b.y + 22, 12, 44, 4).roundRect(b.x + 48, b.y + 22, 12, 44, 4).fill(theme.colors.ink);
    const planning = this.mode === "plan";
    this.detonateText.visible = planning;
    this.hint.visible = planning && this.charges.length === 0 && !this.dragging;
    this.hint.text = this.sdkReady ? "Drag a charge onto the tower" : "Loading…";
    if (!planning) return;
    const t = this.trayRect;
    g.roundRect(t.x, t.y + sh.lip, t.w, t.h, sh.radius).fill(darken(theme.colors.surface, 0.3));
    g.roundRect(t.x, t.y, t.w, t.h, sh.radius).fill(theme.colors.surface).stroke({ color: theme.colors.ink, width: sh.outline });
    const left = this.site.level.charges - this.charges.length - (this.dragging ? 1 : 0);
    for (let i = 0; i < this.site.level.charges; i++) {
      const x = t.x + 40 + i * 58;
      if (i < left) this.view.drawTrayCharge(g, x, t.y + t.h / 2 + 6);
      else g.roundRect(x - 12, t.y + 30, 24, 28, 7).stroke({ color: theme.colors.ink, width: 3, alpha: 0.35 });
    }
    const d = this.detonateRect;
    const ready = this.charges.length > 0;
    const fill = ready ? theme.colors.danger : theme.colors.textMuted;
    g.roundRect(d.x, d.y + sh.lip, d.w, d.h, sh.radius).fill(darken(fill, 0.3));
    g.roundRect(d.x, d.y, d.w, d.h, sh.radius).fill(fill).stroke({ color: theme.colors.ink, width: sh.outline });
    this.detonateText.alpha = ready ? 0.9 + 0.1 * Math.sin(this.time * 6) : 0.85;
    if (this.hint.visible) this.hint.alpha = 0.7 + 0.3 * Math.sin(this.time * 4);
  }

  private openPanel(title: string, body: string, prompt?: string, panelH = 520): void {
    this.panel.removeChildren();
    this.buttons = [];
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    const pw = 760;
    const py = Math.round((h - panelH) / 2);
    this.panel.addChild(new Graphics().rect(0, 0, w, h).fill({ color: theme.colors.overlay, alpha: 0.75 }));
    this.panel.addChild(drawPanel(new Graphics(), theme, (w - pw) / 2, py, pw, panelH));
    const t = new Text({ text: themeCase(theme, title), style: displayStyle(theme, theme.scale.heading, { fill: theme.colors.accent }) });
    t.anchor.set(0.5);
    t.position.set(w / 2, py + 70);
    const b = new Text({ text: body, style: bodyStyle(theme, theme.scale.body, { fill: theme.colors.text, align: "center", lineHeight: 42 }) });
    b.anchor.set(0.5, 0);
    b.position.set(w / 2, py + 130);
    this.panel.addChild(t, b);
    if (prompt) {
      const pr = new Text({ text: prompt, style: displayStyle(theme, theme.scale.button, { fill: theme.colors.primary }) });
      pr.anchor.set(0.5);
      pr.position.set(w / 2, py + panelH - 75);
      this.panel.addChild(pr);
    }
  }

  private addButton(cx: number, y: number, w: number, label: string, kind: "primary" | "secondary", onTap: () => void): void {
    const btn = new Button(theme, label, kind, w);
    const h = theme.shape.buttonHeight;
    btn.place(cx, y + h / 2);
    this.panel.addChild(btn.root);
    this.buttons.push({ x: cx - w / 2, y, w, h, onTap, label });
  }
}

function hit(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function clampLevel(i: number): number {
  return Math.max(0, Math.min(LEVELS.length - 1, Math.floor(i)));
}

export { PPM };
