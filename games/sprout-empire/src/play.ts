import { bodyStyle, Button, darken, displayStyle, drawPanel, MusicBed, MuteButton, objectRadius, Particles, PauseMenu, Scene, Shake, TeachOverlay, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import { harvestBurstCount, harvestedPlots, MAX_PARTICLES, MAX_POPUPS, popupLabel, Popups, Pulses, POPUP_LIFE } from "./fx";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { advance, advanceBy, buy, canFestival, costOf, festival, harvestValue, isMaxed, newFarm, offlineSeconds, seasonGoal, tap, TUNING, type Farm, type Kind } from "./sim/farm";
import type { AutopilotAction } from "./sim/player";
import { firstReadyPlot, showHarvestDemo } from "./teach-plan";
import { theme } from "./theme";

/**
 * title     title screen with Play
 * farm      the season: tap ready plots to harvest, buy from the shop
 * paused    pause menu: Resume and Home (Home goes to the title screen)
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
const MUTE_SIZE = 88;
/** Particle colours (the particle system takes 0xRRGGBB numbers). */
const num = (hex: string): number => parseInt(hex.slice(1), 16);
const HARVEST_COLORS = [theme.materials.gold!, theme.materials.fire!, theme.entities[0]!].map(num);
const BUY_COLORS = [theme.materials.gold!, theme.colors.text, theme.colors.primary].map(num);
const FESTIVAL_COLORS = [theme.materials.gold!, theme.materials.fire!, theme.colors.text, theme.colors.positive, theme.colors.accent].map(num);

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private sdkReady = false;
  /** Decides when a festival is followed by a mid-roll (every second festival, 90 s gap, never the first). */
  private readonly breaks: RunBreaks;
  private farmTick = 0;
  private farm: Farm;
  private readonly grid = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly pauseMenu = new PauseMenu(theme);
  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private readonly hudPanel = new Graphics();
  private readonly coinText = new Text({ text: "", style: displayStyle(theme, 44, { fill: theme.colors.accent }) });
  private readonly seasonText = new Text({ text: "", style: bodyStyle(theme, 31) });
  private readonly rateText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
  private readonly barBack = new Graphics();
  private readonly barFill = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: theme.colors.accent }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", lineHeight: 40, wordWrap: true, wordWrapWidth: 820 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 320);
  private readonly festivalButton = new Button(theme, "Festival", "primary", 320);
  private readonly shopButtons = SHOP.map((s) => new Button(theme, s.label, "secondary", 320));
  private hiddenAt: number | null = null;
  /** Offline earnings waiting for the title screen. */
  private away: { seconds: number; gained: number } | null = null;
  private autoTime = 0;
  private readonly mute: MuteButton;
  private readonly teach: TeachOverlay;
  private readonly music: MusicBed;
  private readonly stage = new Container();
  private readonly particles = new Particles(MAX_PARTICLES);
  private readonly popups = new Popups();
  private readonly popupLayer = new Container();
  private readonly popupTexts: Text[] = [];
  private readonly pulses = new Pulses();
  private readonly shake = new Shake(12, 0, 2.5, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);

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
    this.breaks = new RunBreaks(portal);
    const loaded = this.load();
    this.farm = loaded.farm;
    if (loaded.lastSeen !== null) {
      // Clock going backwards counts as zero; capped at TUNING.offlineCapSeconds.
      const seconds = offlineSeconds(loaded.lastSeen, Date.now());
      const gained = advanceBy(this.farm, seconds);
      if (gained > 0 && seconds >= 60) this.away = { seconds, gained };
    }
    this.mute = new MuteButton(audio, MUTE_SIZE);
    this.teach = new TeachOverlay(game.storage, "first-harvest", { color: theme.colors.text, textColor: theme.colors.text, panelColor: theme.colors.bg });
    // A save that already has play time is not a new player: never show the demo.
    if (loaded.lastSeen !== null) this.teach.markTaught();
    this.music = MusicBed.forAudio(audio, "sproutEmpire");
    this.buildHud();
    for (let i = 0; i < MAX_POPUPS; i++) {
      const t = new Text({ text: "", style: displayStyle(theme, 34, { fill: theme.materials.gold!, stroke: { color: theme.colors.ink, width: 5 } }) });
      t.anchor.set(0.5);
      t.visible = false;
      this.popupTexts.push(t);
      this.popupLayer.addChild(t);
    }
    this.stage.addChild(this.grid, this.hud, this.particles.root, this.popupLayer);
    // Mute is the last child, so it is visible and tappable on every screen and never shakes.
    this.root.addChild(this.stage, this.overlay, this.pauseMenu.root, this.mute.root);
    this.mute.place(1280 - 16 - MUTE_SIZE, 12);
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
    this.autoTime += dt;
    // The rotate notice covers the game: stop the economy under it.
    if (this.game.blocked && this.mode === "farm") this.pause();
    this.music.update(this.mode === "farm" && !this.game.paused);
    // The mute button / M key never count as a harvest, a purchase, Play or a pause-menu button.
    let press = input.pressed;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      press = false;
    }
    // Skip on the demo: not a harvest, a purchase or a resume.
    if (input.pointerPressed && this.teach.skipContains(p)) {
      this.teach.skip();
      press = false;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }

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
        const before = this.farm.plots.slice();
        advance(this.farm, dt);
        this.onAutoHarvests(harvestedPlots(before, this.farm.plots));
        this.updateTeach(dt);
        this.farmTick += dt;
        if (this.farmTick >= 5) {
          this.farmTick = 0;
          this.save();
        }
        break;

      case "paused":
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        else if (press) {
          // Only the two buttons act; a tap anywhere else does nothing.
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
    }

    this.updateFx(dt);
    this.draw();
  }

  /** The ghost hand: shown only in live play, once a plot is ready, on a save that has not been taught. Never blocks input. */
  private updateTeach(dt: number): void {
    const t = this.teach;
    if (t.progress.taught || !showHarvestDemo(this.mode === "farm" && !this.game.paused && !this.game.blocked, this.farm.plots)) {
      t.root.visible = false;
      return;
    }
    const i = firstReadyPlot(this.farm.plots)!;
    const at = this.plotCentre(i);
    const cur = t.progress.step;
    if (!t.active || !cur || cur.kind !== "tap" || cur.at.x !== at.x || cur.at.y !== at.y) t.start([{ kind: "tap", at, label: "Tap a ready plot to harvest" }]);
    t.root.visible = true;
    t.update(dt);
  }

  private updateFx(dt: number): void {
    this.shake.update(dt);
    this.shake.apply(this.stage);
    this.particles.update(dt);
    this.pulses.update(dt);
    this.popups.update(dt);
    this.popupTexts.forEach((t, i) => {
      const pop = this.popups.items[i];
      t.visible = pop !== undefined;
      if (!pop) return;
      const k = pop.age / POPUP_LIFE;
      if (t.text !== pop.text) t.text = pop.text;
      t.position.set(pop.x, pop.y - 50 * k);
      t.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    });
  }

  private plotCentre(i: number): { x: number; y: number } {
    const r = this.plotRect(i);
    return { x: r.x + PLOT_SIZE / 2, y: r.y + PLOT_SIZE / 2 - 12 };
  }

  /** Harvest effects for one plot: pop-up, particles and a scale pulse. `n` = harvests this frame, to shrink bursts. */
  private harvestFx(plot: number, coins: number, n: number): void {
    const c = this.plotCentre(plot);
    this.popups.spawn(c.x, c.y - 30, popupLabel(coins));
    this.pulses.start(plot);
    this.particles.burst(c.x, c.y, { count: harvestBurstCount(n), colors: HARVEST_COLORS, speed: [60, 220], spread: Math.PI * 1.2, angle: -Math.PI / 2, life: [0.3, 0.6], size: [3, 6], gravity: 420 });
  }

  /** Barn harvests: the same effects, with smaller bursts and no shake. */
  private onAutoHarvests(plots: number[]): void {
    if (plots.length === 0) return;
    const value = harvestValue(this.farm);
    for (const i of plots) this.harvestFx(i, value, plots.length);
  }

  private buyFx(kind: Kind, plotsBefore: number): void {
    const i = SHOP.findIndex((s) => s.kind === kind);
    const bx = SHOP_X + 160;
    const by = 196 + i * SHOP_STEP;
    const big = kind === "barn" || kind === "market";
    this.particles.burst(bx, by, { count: big ? 22 : 14, colors: BUY_COLORS, speed: [100, 340], life: [0.35, 0.7], size: [3, 7], gravity: 300 });
    this.shake.add(big ? 0.25 : 0.12);
    if (kind === "plot" && this.farm.plots.length > plotsBefore) {
      const c = this.plotCentre(this.farm.plots.length - 1);
      this.particles.burst(c.x, c.y, { count: 12, colors: BUY_COLORS, speed: [60, 200], life: [0.3, 0.6], size: [3, 6], gravity: 200 });
      this.pulses.start(this.farm.plots.length - 1);
    }
  }

  private festivalFx(): void {
    const bx = SHOP_X + 160;
    const by = 196 + SHOP.length * SHOP_STEP;
    this.particles.burst(bx, by, { count: 70, colors: FESTIVAL_COLORS, speed: [200, 600], life: [0.7, 1.3], size: [4, 9], gravity: 380 });
    this.particles.burst(640, 360, { count: 60, colors: FESTIVAL_COLORS, speed: [200, 560], life: [0.7, 1.3], size: [4, 9], gravity: 380 });
    this.popups.spawn(640, 330, `Season ${this.farm.season + 1}!`);
    this.shake.add(0.7);
  }

  private runAutopilot(): void {
    const a = this.autopilot!(this.farm);
    if (a.festival) this.doFestival();
    if (a.buy) this.doBuy(a.buy);
    if (a.tapPlot !== null) {
      const gained = tap(this.farm, a.tapPlot);
      if (gained > 0) {
        this.sfx("harvest", "click", 0.5);
        this.harvestFx(a.tapPlot, gained, 1);
        this.teach.complete();
      }
    }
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
      if (gained > 0) {
        this.sfx("harvest", "click", 0.5);
        this.harvestFx(plot, gained, 1);
        this.teach.complete();
      }
    }
  }

  private doBuy(kind: Kind): void {
    const plotsBefore = this.farm.plots.length;
    if (buy(this.farm, kind)) {
      this.sfx("buy", "click", 0.6);
      this.buyFx(kind, plotsBefore);
      this.save();
    } else {
      this.sfx("nobuy", "lose", 0.5);
    }
  }

  private doFestival(): void {
    if (!festival(this.farm)) return;
    this.sfx("festival", "win", 0.7);
    this.festivalFx();
    this.save();
    // The festival is the natural break; RunBreaks decides whether one is due (and never throws).
    this.breaks.runEnded();
    void this.breaks.beforeNextRun();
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
    this.overlay.visible = false;
    this.pauseMenu.show("", this.game.viewWidth);
    this.save();
  }

  private resume(): void {
    this.mode = "farm";
    this.pauseMenu.hide();
    this.overlay.visible = false;
    this.portal.gameplayStart();
  }

  /** Pause menu, Home: back to the title screen. The farm is saved (the economy keeps running offline, as after a reload). */
  private goHome(): void {
    this.pauseMenu.hide();
    this.save();
    this.toTitle();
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
    this.hud.addChild(this.festivalButton.root, this.teach.root);
    // Skip sits in the free space left of the mute button, clear of the HUD panel and the shop.
    this.teach.placeSkip(900, 20, 150);

    this.overlayDim.rect(-640, 0, 2560, 720).fill({ color: theme.colors.overlay, alpha: 0.75 }); // Bleeds past the design width: the stage mask clips it, and on a view wider than 1280 (expand fit) it still covers the edge (#178).
    this.title.anchor.set(0.5);
    this.title.position.set(640, 150);
    this.body.anchor.set(0.5, 0);
    this.body.position.set(640, 215);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.title, this.body, this.playButton.root);
    this.playButton.place(640, 530);
  }

  private showOverlay(title: string, body: string): void {
    this.title.text = themeCase(theme, title);
    this.body.text = body;
    // Title screen: tall panel with the intro text, button and legal line.
    this.overlayPanel.clear();
    drawPanel(this.overlayPanel, theme, 190, 50, 900, 620);
    this.title.position.set(640, 130);
    this.body.position.set(640, 195);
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
      const ps = this.pulses.scale(i);
      if (ps > 1) {
        const grow = (PLOT_SIZE * (ps - 1)) / 2;
        g.roundRect(x - grow, y - grow, PLOT_SIZE + grow * 2, PLOT_SIZE + grow * 2, objectRadius(theme, PLOT_SIZE, PLOT_SIZE)).fill({ color: theme.materials.gold!, alpha: 0.35 });
      }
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
