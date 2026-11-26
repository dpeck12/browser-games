import { FixedStep, Rng, Scene, bodyStyle, displayStyle, drawPanel, themeCase, type Game, type TapTarget } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { MapView, OWNER_COLORS, marker, townRadius } from "./render";
import { RIVALS, RivalController } from "./sim/ai";
import { MAPS } from "./sim/maps";
import { World } from "./sim/world";
import { theme } from "./theme";

/**
 * intro   map card; first tap → gameplayStart
 * playing match running
 * over    win/lose overlay; tap continues (ad break here)
 * paused / busy as in the other games
 */
type Mode = "intro" | "playing" | "over" | "paused" | "busy";

/** Maps 1–3 vs the easy rival, 4–6 medium, 7–8 hard. */
const rivalFor = (mapIndex: number) => (mapIndex < 3 ? 0 : mapIndex < 6 ? 1 : 2);
const SEND_FRACTIONS = [0.25, 0.5, 1];

export interface PlayOptions {
  startMap?: number;
  /** Dev: the player's side is driven by the hard AI. */
  autoplay?: boolean;
}

export class PlayScene extends Scene {
  private readonly fixed = new FixedStep(1 / 30);
  private readonly view: MapView;
  private readonly rng = new Rng(Date.now() >>> 0);
  private world!: World;
  private rival!: RivalController;
  private autopilot: RivalController | null = null;
  private mapIndex: number;
  private unlocked: number;
  private mode: Mode = "intro";
  private modeTime = 0;
  private sdkReady = false;
  private selected: number | null = null;
  private sendIndex = 1;
  private pauseRect = { x: 0, y: 18, w: 54, h: 54 };

  private readonly hud = new Container();
  private readonly title = new Text({ text: "", style: displayStyle(theme, 31) });
  private readonly status = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption) });
  private readonly hudGfx = new Graphics();
  private readonly hint = new Text({ text: "Drag from your town to a linked town to send troops", style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: displayStyle(theme, theme.scale.heading) });
  private readonly overlayBody = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", wordWrap: true, wordWrapWidth: 780 }) });
  private readonly overlayPrompt = new Text({ text: "", style: displayStyle(theme, theme.scale.button, { fill: theme.colors.accent }) });

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly options: PlayOptions = {},
  ) {
    super(game);
    this.unlocked = game.storage.get("unlocked-v1", 0);
    this.mapIndex = clampMap(options.startMap ?? this.unlocked);
    this.view = new MapView(game.designHeight);
    this.title.position.set(24, 16);
    this.status.position.set(24, 52);
    this.hint.anchor.set(0.5);
    this.hud.addChild(this.hudGfx, this.title, this.status, this.hint);
    for (const t of [this.overlayTitle, this.overlayBody, this.overlayPrompt]) t.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.overlayTitle, this.overlayBody, this.overlayPrompt);
    this.root.addChild(this.view.root, this.hud, this.overlay);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.loadMap();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.sdkReady = true;
    if (this.mode === "intro") this.overlayPrompt.text = themeCase(theme, "Tap to begin");
  }

  override resize(): void {
    const w = this.game.viewWidth;
    const h = this.game.designHeight;
    this.view.setViewWidth(w);
    this.pauseRect = { x: w - 74, y: 18, w: 54, h: 54 };
    this.hint.position.set(w / 2, h - 30);
    this.overlayDim.clear().rect(0, 0, w, h).fill({ color: theme.colors.overlay, alpha: 0.75 });
    drawPanel(this.overlayPanel.clear(), theme, (w - 880) / 2, h / 2 - 220, 880, 440);
    this.overlayTitle.position.set(w / 2, h / 2 - 150);
    this.overlayBody.position.set(w / 2, h / 2 - 10);
    this.overlayPrompt.position.set(w / 2, h / 2 + 160);
  }

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();
    const screen = this.game.toDesign(input.pointer.x, input.pointer.y);
    const onPause = this.inRect(this.pauseRect, screen);
    const p = { x: screen.x - this.view.offsetX, y: screen.y };
    const hover = this.townAt(p);
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && onPause);
    const tap = input.pressed && !onPause;

    switch (this.mode) {
      case "intro":
        if (this.sdkReady && (tap || this.options.autoplay)) {
          this.overlay.visible = false;
          this.portal.gameplayStart();
          this.setMode("playing");
        }
        break;
      case "playing":
        if (pausePressed) return this.pause();
        for (const [i, code] of ["Digit1", "Digit2", "Digit3"].entries()) if (input.wasPressed(code)) this.sendIndex = i;
        if (!this.options.autoplay) this.handlePointer(tap, input.released, hover);
        this.fixed.advance(dt, (s) => {
          this.autopilot?.update(this.world, s);
          this.rival.update(this.world, s);
          this.world.step(s);
        });
        if (this.world.winner !== null) this.onOver();
        break;
      case "over":
        if (tap || (this.options.autoplay && this.modeTime > 2)) void this.continueAfter();
        break;
      case "paused":
        if (tap || pausePressed) void this.resume();
        break;
      default:
        break;
    }

    const dragging = this.mode === "playing" && this.selected !== null && input.held;
    this.view.draw(this.world, dt, this.selected, dragging ? p : null, hover);
    this.updateHud();
  }

  /** Drag (press on your town, release on a linked town) or tap-then-tap. */
  private handlePointer(tap: boolean, released: boolean, hover: number | null): void {
    if (tap) {
      if (hover !== null && this.world.towns[hover]!.owner === 0 && this.selected === null) {
        this.selected = hover;
      } else if (this.selected !== null && hover !== null && hover !== this.selected) {
        this.trySend(hover);
      } else if (hover !== null && this.world.towns[hover]!.owner === 0) {
        this.selected = hover;
      } else {
        this.selected = null;
      }
    } else if (released && this.selected !== null && hover !== null && hover !== this.selected) {
      this.trySend(hover);
    }
  }

  private trySend(target: number): void {
    const from = this.selected!;
    if (this.world.send(0, from, target, SEND_FRACTIONS[this.sendIndex]!)) {
      this.selected = null;
      this.hint.visible = false;
    } else if (this.world.towns[target]!.owner === 0) {
      this.selected = target;
    }
  }

  private get rivalDef() {
    return RIVALS[rivalFor(this.mapIndex)]!;
  }

  private loadMap(): void {
    const map = MAPS[this.mapIndex]!;
    this.world = new World(map);
    this.view.setWorld(this.world);
    this.rival = new RivalController(this.rivalDef, 1, this.rng.fork());
    this.autopilot = this.options.autoplay ? new RivalController(RIVALS[2]!, 0, this.rng.fork()) : null;
    this.selected = null;
    this.fixed.reset();
    this.showOverlay(map.name, `Map ${this.mapIndex + 1} of ${MAPS.length}\nRival: ${this.rivalDef.name}\n“${this.rivalDef.motto}”`, this.sdkReady ? "Tap to begin" : "Loading…");
    this.setMode("intro");
  }

  private onOver(): void {
    this.portal.gameplayStop();
    this.selected = null;
    const won = this.world.winner === 0;
    if (won) {
      this.unlocked = Math.max(this.unlocked, Math.min(this.mapIndex + 1, MAPS.length - 1));
      this.game.storage.set("unlocked-v1", this.unlocked);
    }
    const last = this.mapIndex === MAPS.length - 1;
    this.showOverlay(
      won ? (last ? "The seas are yours!" : "Victory!") : "Defeated",
      won ? `${this.rivalDef.name} retreats.` : `${this.rivalDef.name} holds the islands.`,
      won ? (last ? "Tap to play again" : "Tap for the next map") : "Tap to try again",
    );
    this.setMode("over");
  }

  private async continueAfter(): Promise<void> {
    const won = this.world.winner === 0;
    this.setMode("busy");
    await this.portal.commercialBreak();
    if (won) this.mapIndex = this.mapIndex === MAPS.length - 1 ? 0 : this.mapIndex + 1;
    this.loadMap();
  }

  private pause(): void {
    this.portal.gameplayStop();
    this.showOverlay("Paused", MAPS[this.mapIndex]!.name, "Tap to resume");
    this.setMode("paused");
  }

  private async resume(): Promise<void> {
    this.setMode("busy");
    this.overlay.visible = false;
    await this.portal.commercialBreak();
    this.fixed.reset();
    this.portal.gameplayStart();
    this.setMode("playing");
  }

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeTime = 0;
  }

  private showOverlay(title: string, body: string, prompt: string): void {
    this.overlayTitle.text = themeCase(theme, title);
    this.overlayBody.text = body;
    this.overlayPrompt.text = themeCase(theme, prompt);
    this.overlay.visible = true;
  }

  private updateHud(): void {
    const w = this.game.viewWidth;
    setText(this.title, `${MAPS[this.mapIndex]!.name} · vs ${this.rivalDef.name}`);
    const left = Math.max(0, Math.ceil(240 - this.world.time));
    setText(this.status, `Send ${Math.round(SEND_FRACTIONS[this.sendIndex]! * 100)}% (1/2/3) · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
    const g = this.hudGfx.clear();
    const b = this.pauseRect;
    drawPanel(g, theme, b.x, b.y, b.w, b.h);
    g.rect(b.x + 17, b.y + 14, 7, 26).rect(b.x + 30, b.y + 14, 7, 26).fill(theme.colors.ink);
    // Strength bar: your share of all troops.
    const you = this.world.strength(0);
    const them = this.world.strength(1);
    const barW = Math.min(420, w * 0.32);
    const x = (w - barW) / 2;
    const share = you / Math.max(1, you + them);
    g.roundRect(x, 24, barW, 20, 10).fill(OWNER_COLORS.rival);
    g.roundRect(x, 24, Math.max(10, barW * share), 20, 10).fill(OWNER_COLORS.player);
    g.roundRect(x, 24, barW, 20, 10).stroke({ color: theme.colors.ink, width: 3 });
    // Same shape cues as on the map: triangle = you, diamond = rival.
    marker(g, x - 22, 34, 10, "triangle");
    marker(g, x + barW + 22, 34, 10, "diamond");
  }

  private townAt(p: { x: number; y: number }): number | null {
    let best: number | null = null;
    let bestD = Infinity;
    for (const t of this.world.towns) {
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d < townRadius(t.size) + 22 && d < bestD) {
        best = t.id;
        bestD = d;
      }
    }
    return best;
  }

  override tapTargets(): TapTarget[] {
    return this.mode === "playing" ? [{ ...this.pauseRect, label: "pause" }] : [];
  }

  private inRect(r: { x: number; y: number; w: number; h: number }, p: { x: number; y: number }): boolean {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }
}

function clampMap(i: number): number {
  return Math.max(0, Math.min(MAPS.length - 1, Math.floor(i)));
}

function setText(t: Text, v: string): void {
  if (t.text !== v) t.text = v;
}
