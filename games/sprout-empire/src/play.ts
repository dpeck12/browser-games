import { bodyStyle, Button, darken, displayStyle, drawPanel, objectRadius, Scene, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { advance, advanceBy, buy, canFestival, costOf, festival, harvestValue, isMaxed, newFarm, offlineSeconds, seasonGoal, tap, TUNING, type Farm, type Kind } from "./sim/farm";
import type { AutopilotAction } from "./sim/player";
import { theme } from "./theme";

/**
 * title     title screen with Play
 * farm      the season: tap ready plots to harvest, buy from the shop
 * paused    pause overlay; tap to resume
 */
type Mode = "title" | "farm" | "paused";

// 12 plots (TUNING.maxPlots) = 3 rows of 4: rows end at y=664, above the 720 edge.
const PLOT_COLS = 4;
const PLOT_SIZE = 150;
const PLOT_GAP = 22;
const GRID_X = 70;
const GRID_Y = 170;
const SHOP_X = 880;
const SHOP: { kind: Kind; label: string }[] = [
  { kind: "plot", label: "Plot" },
  { kind: "barn", label: "Barn" },
  { kind: "sprinkler", label: "Sprinkler" },
  { kind: "market", label: "Market" },
];
const SHOP_STEP = 104;

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private sdkReady = false;
  private farmTick = 0;
  private farm: Farm;
  private readonly grid = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private readonly hudPanel = new Graphics();
  private readonly coinText = new Text({ text: "", style: displayStyle(theme, 44, { fill: theme.colors.accent }) });
  private readonly seasonText = new Text({ text: "", style: bodyStyle(theme, 28) });
  private readonly rateText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
  private readonly barBack = new Graphics();
  private readonly barFill = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: theme.colors.accent }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", lineHeight: 40, wordWrap: true, wordWrapWidth: 820 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 320);
  private readonly festivalButton = new Button(theme, "Festival", "primary", 320);
  private readonly shopButtons = SHOP.map((s) => new Button(theme, s.label, "secondary", 320));
  private readonly legal = new Text({
    text: "Terms & Privacy: Sprout Empire saves your farm in this browser. No personal information is collected.",
    style: bodyStyle(theme, theme.scale.legal, { fill: theme.colors.textMuted, align: "center", wordWrap: true, wordWrapWidth: 820 }),
  });
  private hiddenAt: number | null = null;
  /** Offline earnings waiting for the title screen. */
  private away: { seconds: number; gained: number } | null = null;
  private autoTime = 0;

  private readonly onVisibility = () => {
    if (document.hidden) {
      this.hiddenAt = Date.now();
      if (this.mode === "farm") this.pause();
      this.save();
    } else if (this.hiddenAt !== null) {
      // The loop stops while hidden: credit the time away with the same code as offline play.
      const secs = offlineSeconds(this.hiddenAt, Date.now());
      this.hiddenAt = null;
      advanceBy(this.farm, secs);
      this.save();
    }
  };
  private readonly onPageHide = () => this.save();

  /** Kenney Interface Sounds (CC0) with the synth sound as fallback if the file didn't load. */
  private sfx(name: string, fallback: SoundName, volume: number): void {
    if (!this.audio.playSample(name, volume)) this.audio.play(fallback);
  }

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev only: ?autopilot plays the farm. */
    private readonly autopilot?: (f: Farm) => AutopilotAction,
  ) {
    super(game);
    const loaded = this.load();
    this.farm = loaded.farm;
    if (loaded.lastSeen !== null) {
      // Clock going backwards counts as zero; capped at TUNING.offlineCapSeconds.
      const seconds = offlineSeconds(loaded.lastSeen, Date.now());
      const gained = advanceBy(this.farm, seconds);
      if (gained > 0 && seconds >= 60) this.away = { seconds, gained };
    }
    this.buildHud();
    this.root.addChild(this.grid, this.hud, this.overlay);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
    // Save straight away so offline earnings already credited can't be credited twice.
    this.save();
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    this.save();
  }

  /** Call once the portal SDK is initialised; enables the Play button. */
  markReady(): void {
    this.sdkReady = true;
    this.playButton.setText("Play");
  }

  update(dt: number): void {
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    const press = input.pressed;
    this.autoTime += dt;
    // The rotate notice covers the game: stop the economy under it.
    if (this.game.blocked && this.mode === "farm") this.pause();
    if (input.wasPressed("KeyM")) this.audio.toggleMute();

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((press && this.playButton.contains(p)) || (this.autopilot && this.autoTime > 1))) this.startFarm();
        break;

      case "farm":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.pause();
          break;
        }
        if (press) this.onTap(p);
        if (this.autopilot) this.runAutopilot();
        advance(this.farm, dt);
        this.farmTick += dt;
        if (this.farmTick >= 5) {
          this.farmTick = 0;
          this.save();
        }
        break;

      case "paused":
        if (press || input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        break;
    }

    this.draw();
  }



  private runAutopilot(): void {
    const a = this.autopilot!(this.farm);
    if (a.festival) this.doFestival();
    if (a.buy) this.doBuy(a.buy);
    if (a.tapPlot !== null && tap(this.farm, a.tapPlot) > 0) this.sfx("harvest", "click", 0.5);
  }

  private onTap(p: { x: number; y: number }): void {
    if (this.festivalButton.root.visible && this.festivalButton.contains(p)) {
      this.doFestival();
      return;
    }
    for (let i = 0; i < this.shopButtons.length; i++) {
      if (this.shopButtons[i]!.root.visible && this.shopButtons[i]!.contains(p)) {
        this.doBuy(SHOP[i]!.kind);
        return;
      }
    }
    const plot = this.plotAt(p.x, p.y);
    if (plot !== null) {
      const gained = tap(this.farm, plot);
      if (gained > 0) this.sfx("harvest", "click", 0.5);
    }
  }

  private doBuy(kind: Kind): void {
    if (buy(this.farm, kind)) {
      this.sfx("buy", "click", 0.6);
      this.save();
    } else {
      this.sfx("nobuy", "lose", 0.5);
    }
  }

  private doFestival(): void {
    if (!festival(this.farm)) return;
    this.sfx("festival", "win", 0.7);
    this.save();
    this.portal.commercialBreak().catch(() => undefined);
  }

  private startFarm(): void {
    this.mode = "farm";
    this.overlay.visible = false;
    this.hud.visible = true;
    this.portal.gameplayStart();
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.overlay.visible = true;
    this.showOverlay("Paused", "Tap to resume");
    this.showButtons([]);
    this.save();
  }

  private resume(): void {
    this.mode = "farm";
    this.overlay.visible = false;
    this.portal.gameplayStart();
  }

  private toTitle(): void {
    this.mode = "title";
    this.portal.gameplayStop();
    this.hud.visible = false;
    this.overlay.visible = true;
    const welcome = this.away ? `\n\nWelcome back: +${Math.floor(this.away.gained)} coins while you were away (${Math.round(this.away.seconds / 60)} min)` : "";
    this.away = null;
    this.showOverlay("Sprout Empire", `Tap ready plots to harvest.\nBuy plots, barns, sprinklers and markets.\nReach each season's goal for a festival\nand a permanent bonus.${welcome}`);
    this.showButtons([this.playButton]);
  }

  private plotCount(): number {
    return this.farm.plots.length;
  }

  /** Index of the plot under a design-space point, or null. */
  private plotAt(x: number, y: number): number | null {
    for (let i = 0; i < this.plotCount(); i++) {
      const r = this.plotRect(i);
      if (x >= r.x && x <= r.x + PLOT_SIZE && y >= r.y && y <= r.y + PLOT_SIZE) return i;
    }
    return null;
  }

  private plotRect(i: number): { x: number; y: number } {
    const col = i % PLOT_COLS;
    const row = Math.floor(i / PLOT_COLS);
    return { x: GRID_X + col * (PLOT_SIZE + PLOT_GAP), y: GRID_Y + row * (PLOT_SIZE + PLOT_GAP) };
  }

  private buildHud(): void {
    drawPanel(this.hudPanel, theme, 50, 6, 750, 158);
    this.coinText.position.set(70, 10);
    this.seasonText.position.set(70, 68);
    this.rateText.position.set(70, 104);
    this.barBack.roundRect(70, 140, 700, 10, 5).fill(theme.colors.bg);
    this.hud.addChild(this.hudPanel, this.coinText, this.seasonText, this.rateText, this.barBack, this.barFill);
    this.shopButtons.forEach((b, i) => {
      b.place(SHOP_X + 160, 196 + i * SHOP_STEP);
      this.hud.addChild(b.root);
    });
    this.festivalButton.place(SHOP_X + 160, 196 + SHOP.length * SHOP_STEP);
    this.hud.addChild(this.festivalButton.root);

    this.overlayDim.rect(0, 0, 1280, 720).fill({ color: theme.colors.overlay, alpha: 0.75 });
    this.title.anchor.set(0.5);
    this.title.position.set(640, 150);
    this.body.anchor.set(0.5, 0);
    this.body.position.set(640, 215);
    this.legal.anchor.set(0.5, 1);
    this.legal.position.set(640, 652);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.title, this.body, this.playButton.root, this.legal);
    this.playButton.place(640, 530);
  }

  private showOverlay(title: string, body: string): void {
    this.title.text = themeCase(theme, title);
    this.body.text = body;
    // Title screen: tall panel with the intro text, button and legal line. Pause: a small panel.
    const big = this.mode === "title";
    this.overlayPanel.clear();
    if (big) drawPanel(this.overlayPanel, theme, 190, 50, 900, 620);
    else drawPanel(this.overlayPanel, theme, 340, 230, 600, 240);
    this.title.position.set(640, big ? 130 : 300);
    this.body.position.set(640, big ? 195 : 380);
    this.legal.visible = big;
    this.overlay.visible = true;
  }

  private showButtons(list: Button[]): void {
    this.playButton.root.visible = list.includes(this.playButton);
  }

  private draw(): void {
    if (this.mode === "title") {
      this.grid.clear();
      return;
    }
    const f = this.farm;
    const g = this.grid.clear();
    this.coinText.text = `${Math.floor(f.coins)} coins`;
    const goal = seasonGoal(f.season);
    this.seasonText.text = `Season ${f.season + 1}  ·  ${Math.floor(f.seasonEarned)} / ${goal} earned`;
    this.rateText.text = `${harvestValue(f).toFixed(1)} per harvest · ${f.plots.length} plots · ${f.barns} barns`;
    this.barFill.clear().roundRect(70, 140, 700 * Math.min(1, f.seasonEarned / goal), 10, 5).fill(canFestival(f) ? theme.colors.positive : theme.colors.primary);

    for (let i = 0; i < f.plots.length; i++) {
      const { x, y } = this.plotRect(i);
      const p = f.plots[i]!;
      const ready = p >= 1;
      // Soil is wood, darker while growing; the crop is the fire material when ready, the grass entity while growing.
      g.roundRect(x, y, PLOT_SIZE, PLOT_SIZE, objectRadius(theme, PLOT_SIZE, PLOT_SIZE)).fill(ready ? theme.materials.wood! : darken(theme.materials.wood!, 0.3));
      g.roundRect(x + 14, y + PLOT_SIZE - 28, PLOT_SIZE - 28, 12, 6).fill(darken(theme.materials.wood!, 0.55));
      g.roundRect(x + 14, y + PLOT_SIZE - 28, (PLOT_SIZE - 28) * p, 12, 6).fill(ready ? theme.materials.gold! : theme.entities[0]);
      if (ready) g.circle(x + PLOT_SIZE / 2, y + PLOT_SIZE / 2 - 12, 34).fill(theme.materials.fire!);
      else if (p > 0.05) g.circle(x + PLOT_SIZE / 2, y + PLOT_SIZE / 2 - 12, 10 + 24 * p).fill(theme.entities[0]);
    }

    this.shopButtons.forEach((b, i) => {
      const kind = SHOP[i]!.kind;
      b.setText(isMaxed(f, kind) ? `${SHOP[i]!.label}  Max` : `${SHOP[i]!.label}  ${costOf(f, kind)}`);
    });
    this.festivalButton.root.visible = canFestival(f);
    this.festivalButton.setText(`Festival · season ${f.season + 2}`);
  }

  private save(): void {
    try {
      this.game.storage.set("farm", { ...this.farm, lastSeen: Date.now() });
    } catch {
      // Storage can be unavailable; the farm still plays.
    }
  }

  private load(): { farm: Farm; lastSeen: number | null } {
    const saved = this.game.storage.get<(Farm & { lastSeen?: number }) | null>("farm", null);
    if (saved && Array.isArray(saved.plots) && saved.plots.length > 0) {
      const { lastSeen, ...rest } = saved;
      const farm = { ...newFarm(), ...rest };
      farm.plots = farm.plots.slice(0, TUNING.maxPlots);
      return { farm, lastSeen: typeof lastSeen === "number" ? lastSeen : null };
    }
    return { farm: newFarm(), lastSeen: null };
  }
}
