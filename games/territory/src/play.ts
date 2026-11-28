import { FixedStep, MusicBed, MuteButton, Particles, PauseMenu, Rng, Scene, Shake, TeachOverlay, bodyStyle, displayFamily, displayStyle, drawPanel, themeCase, type Game, type GameAudio, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Color, Container, Graphics, Text } from "pixi.js";
import { BUTTON_SIZE, clock, hudButtons, inRect, pressGoesToWorld, type Rect } from "./hud";
import { MapView, OWNER_COLORS, marker, ownerColor, townRadius } from "./render";
import { SFX } from "./sfx";
import { RIVALS, RivalController } from "./sim/ai";
import { MAPS } from "./sim/maps";
import { RULES, World, type WorldEvent } from "./sim/world";
import { teachSteps } from "./teach-steps";
import { theme } from "./theme";

/**
 * intro   map card; first tap → gameplayStart
 * playing match running
 * over    win/lose overlay; tap continues (ad break here)
 * paused  shared pause menu: Resume / Home (Home abandons the match and shows the map card again)
 * busy    as in the other games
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
  private pauseRect: Rect = { x: 0, y: 12, w: BUTTON_SIZE, h: BUTTON_SIZE };
  /** Background music: the shared `isleRivals` preset, on only while a match is being played. */
  private readonly music: MusicBed;
  private readonly mute: MuteButton;
  /** Ad breaks: never before the first match, at most before every second one, never on pause/resume. */
  private readonly breaks: RunBreaks;
  /** First-minute ghost-hand demo of the first send. Shown only on a fresh save, only while playing. */
  private readonly teach: TeachOverlay;
  private readonly fx = new Particles(300);
  private readonly shake = new Shake(10, 0.006, 2, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
  /** The map and its particles; shaken together, the HUD stays still. */
  private readonly stage = new Container();

  private readonly hud = new Container();
  private readonly title = new Text({ text: "", style: displayStyle(theme, 31) });
  private readonly status = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption) });
  private readonly hudGfx = new Graphics();
  private readonly hint = new Text({ text: "Drag from your town to a linked town to send troops", style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
  private readonly overlay = new Container();
  /** Built on each pause (the view width changes on resize); null when not paused. */
  private pauseMenu: PauseMenu | null = null;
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
    private readonly audio: GameAudio,
    private readonly options: PlayOptions = {},
  ) {
    super(game);
    this.music = MusicBed.forAudio(audio, "isleRivals");
    this.mute = new MuteButton(audio, BUTTON_SIZE);
    this.breaks = new RunBreaks(portal);
    this.teach = new TeachOverlay(game.storage, "first-send", { color: theme.colors.primary, textColor: theme.colors.text, panelColor: theme.colors.surface, fontFamily: displayFamily(theme) });
    this.unlocked = game.storage.get("unlocked-v1", 0);
    this.mapIndex = clampMap(options.startMap ?? this.unlocked);
    this.view = new MapView(game.designHeight);
    this.title.position.set(24, 16);
    this.status.position.set(24, 52);
    this.hint.anchor.set(0.5);
    this.hud.addChild(this.hudGfx, this.title, this.status, this.hint);
    for (const t of [this.overlayTitle, this.overlayBody, this.overlayPrompt]) t.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.overlayTitle, this.overlayBody, this.overlayPrompt);
    this.stage.addChild(this.view.root, this.fx.root);
    // Mute is the last child, so it is visible and tappable on every screen.
    this.hud.addChild(this.teach.root);
    this.root.addChild(this.stage, this.hud, this.overlay, this.mute.root);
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
    const btn = hudButtons(w);
    this.pauseRect = btn.pause;
    this.mute.place(btn.mute.x, btn.mute.y);
    this.teach.place(w, h);
    this.teach.placeSkip(20, h - 108);
    if (this.mode === "playing" && this.teach.active) this.startTeach();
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
    const onPause = inRect(this.pauseRect, screen);
    this.music.update(this.mode === "playing");
    if (input.pointerPressed && this.mute.contains(screen)) this.mute.toggle();
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    const onMute = this.mute.contains(screen);
    const p = { x: screen.x - this.view.offsetX, y: screen.y };
    const hover = this.townAt(p);
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (input.pressed && onPause);
    // Skip is a button: pressing it never also selects or sends.
    const onSkip = input.pointerPressed && this.teach.skipContains(screen);
    if (onSkip) this.teach.skip();
    const tap = pressGoesToWorld(input.pressed, onPause, onMute || onSkip);

    switch (this.mode) {
      case "intro":
        if (this.sdkReady && (tap || this.options.autoplay)) {
          this.overlay.visible = false;
          this.portal.gameplayStart();
          this.setMode("playing");
          if (!this.options.autoplay) this.startTeach();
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
      case "paused": {
        // Only the two buttons act; a stray tap does nothing. P, Esc and the pause button still resume.
        const choice = tap ? this.pauseMenu?.tapAt(screen) : null;
        if (pausePressed || choice === "resume") void this.resume();
        else if (choice === "home") this.goHome();
        break;
      }
      default:
        break;
    }

    this.teach.root.visible = this.mode === "playing" && this.teach.active;
    if (this.teach.root.visible) this.teach.update(dt);
    this.fx.update(dt);
    this.fx.root.x = this.view.offsetX;
    this.shake.update(dt);
    this.shake.apply(this.stage);
    const dragging = this.mode === "playing" && this.selected !== null && input.held;
    this.view.draw(this.world, dt, this.selected, dragging ? p : null, hover);
    this.updateHud();
  }

  /** Drag (press on your town, release on a linked town) or tap-then-tap. */
  private handlePointer(tap: boolean, released: boolean, hover: number | null): void {
    if (tap) {
      if (hover !== null && this.world.towns[hover]!.owner === 0 && this.selected === null) {
        this.select(hover);
      } else if (this.selected !== null && hover !== null && hover !== this.selected) {
        this.trySend(hover);
      } else if (hover !== null && this.world.towns[hover]!.owner === 0) {
        this.select(hover);
      } else {
        this.selected = null;
      }
    } else if (released && this.selected !== null && hover !== null && hover !== this.selected) {
      this.trySend(hover);
    }
  }

  /** Begin the demo for the current map; does nothing once it was finished or skipped. */
  private startTeach(): void {
    this.teach.start(teachSteps(MAPS[this.mapIndex]!, this.view.offsetX));
  }

  private select(town: number): void {
    if (this.selected !== town) this.audio.play(SFX.select);
    this.selected = town;
  }

  private trySend(target: number): void {
    const from = this.selected!;
    if (this.world.send(0, from, target, SEND_FRACTIONS[this.sendIndex]!)) {
      this.selected = null;
      this.hint.visible = false;
    } else if (this.world.towns[target]!.owner === 0) {
      this.select(target);
    }
  }

  /** Sound and particles for what the sim reports. Only the player's squads make send/arrive sounds. */
  private onWorldEvent(e: WorldEvent): void {
    if (e.type === "send") {
      if (e.owner === 0) {
        this.audio.play(SFX.send);
        this.teach.complete();
      }
      return;
    }
    const town = this.world.towns[e.town]!;
    const colour = new Color(ownerColor(e.owner)).toNumber();
    if (e.captured) {
      this.fx.burst(town.x, town.y, { count: 26, colors: [colour, 0xffffff], speed: [90, 300], life: [0.35, 0.8], size: [4, 8], gravity: 300 });
      if (e.owner === 0) this.audio.play(SFX.capture);
      else if (e.prevOwner === 0) {
        this.audio.play(SFX.lost);
        this.shake.add(0.35);
      }
    } else if (e.owner === 0) {
      this.fx.burst(town.x, town.y, { count: 8, colors: [colour], speed: [40, 120], life: [0.2, 0.4], size: [3, 5], gravity: 0 });
      this.audio.play(SFX.arrive);
    }
  }

  private get rivalDef() {
    return RIVALS[rivalFor(this.mapIndex)]!;
  }

  private loadMap(): void {
    const map = MAPS[this.mapIndex]!;
    this.world = new World(map);
    this.world.onEvent = (e) => this.onWorldEvent(e);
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
    this.breaks.runEnded();
    this.audio.play(won ? SFX.win : SFX.lose);
    if (won) {
      const c = new Color(OWNER_COLORS.player).toNumber();
      this.fx.burst(this.game.viewWidth / 2 - this.view.offsetX, 300, { count: 70, colors: [c, 0xffffff, new Color(OWNER_COLORS.rival).toNumber()], speed: [150, 520], life: [0.6, 1.3], size: [4, 9], gravity: 500, angle: -Math.PI / 2, spread: Math.PI * 1.4 });
    }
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
    // Ad break only before every second match and never before the first (RunBreaks). After an ad the
    // map-intro card still waits for a tap, so play never starts straight out of an ad.
    await this.breaks.beforeNextRun();
    if (won) this.mapIndex = this.mapIndex === MAPS.length - 1 ? 0 : this.mapIndex + 1;
    this.loadMap();
  }

  private pause(): void {
    this.portal.gameplayStop();
    this.closePauseMenu();
    this.pauseMenu = new PauseMenu(theme, { w: this.game.viewWidth, h: this.game.designHeight });
    this.pauseMenu.show(MAPS[this.mapIndex]!.name);
    // Above the HUD, below the mute button.
    this.root.addChildAt(this.pauseMenu.root, this.root.children.indexOf(this.mute.root));
    this.setMode("paused");
  }

  private closePauseMenu(): void {
    this.pauseMenu?.root.removeFromParent();
    this.pauseMenu = null;
  }

  /** Pause menu, Home: abandon this match and go back to the map card ("Tap to begin"), the screen the game opens on. */
  private goHome(): void {
    this.closePauseMenu();
    this.loadMap();
  }

  private async resume(): Promise<void> {
    this.setMode("busy");
    this.closePauseMenu();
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
    setText(this.status, `Send ${Math.round(SEND_FRACTIONS[this.sendIndex]! * 100)}% (1/2/3) · ${clock(RULES.timeLimitS, this.world.time)}`);
    const g = this.hudGfx.clear();
    const b = this.pauseRect;
    drawPanel(g, theme, b.x, b.y, b.w, b.h);
    g.rect(b.x + 28, b.y + 23, 11, 42).rect(b.x + 49, b.y + 23, 11, 42).fill(theme.colors.ink);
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

}

function clampMap(i: number): number {
  return Math.max(0, Math.min(MAPS.length - 1, Math.floor(i)));
}

function setText(t: Text, v: string): void {
  if (t.text !== v) t.text = v;
}
