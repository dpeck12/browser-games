import { bodyStyle, Button, displayStyle, drawPanel, drawPixelDiamond, drawPixelDisc, drawPixelRect, drawPixelScenery, fitFontSize, MusicBed, MuteButton, PauseMenu, Scene, snapTo, TeachOverlay, displayFamily, themeCase, type Game, type GameAudio, type SoundName } from "@bg/core";
import type { Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { advance, floorGoal, newRun, relicOnDeath, RELIC_TEXT, turn, type Dir, type Relic, type SerpentState } from "./sim/serpent";
import { SwipeTracker } from "./swipe";
import { teachSteps } from "./teach-step";
import { theme } from "./theme";

/**
 * title     title screen with Play
 * playing   the serpent moves on its own; swipe or use arrow keys to turn
 * paused    shared pause menu: Resume and Home
 * over      score, the relic kept, and Retry or Menu
 */
type Mode = "title" | "playing" | "paused" | "over";

const BOARD_TOP = 128; // on the 4-unit pixel grid (art direction: Pixel)
const BOARD_H = 560;
const { colors, materials } = theme;
const BODY = materials.glow!;
const HEAD = colors.primary;
const FOOD = colors.accent;
const SPIKE = colors.danger;
const RELIC = materials.crystal!;
const GRID = colors.secondary;
const PANEL_X = 190;
const PANEL_W = 900;

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private sdkReady = false;
  private run: SerpentState = newRun(1);
  private relics: Relic[];
  private best: number;
  private newBest = false;
  private keptRelic: Relic | null = null;
  private readonly swipes = new SwipeTracker();
  private readonly board = new Graphics();
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly scoreText = new Text({ text: "", style: displayStyle(theme, 48, { fill: colors.accent, stroke: { color: "#000000", width: 6 } }) });
  // Pixel direction: Press Start 2P is for the score, title and buttons; the info lines are Nunito at the 31-unit minimum.
  private readonly floorText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: colors.text }) });
  private readonly bestText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: colors.textMuted }) });
  private readonly relicText = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: materials.crystal }) });
  private readonly title = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: colors.accent, align: "center" }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", lineHeight: 40, wordWrap: true, wordWrapWidth: PANEL_W - 60 }) });
  private readonly playButton = new Button(theme, themeCase(theme, "Loading…"), "primary", 320);
  private readonly retryButton = new Button(theme, themeCase(theme, "Retry"), "primary", 300);
  private readonly menuButton = new Button(theme, themeCase(theme, "Menu"), "secondary", 300);
  private readonly pauseMenu = new PauseMenu(theme);
  private modeTime = 0;
  private readonly mute: MuteButton;
  /** Background music: the shared `abyssSerpent` preset, on only while a run is in progress. */
  private readonly music: MusicBed;
  /** First-minute ghost-hand swipe demo; remembered in the save once finished or skipped. */
  private readonly teach: TeachOverlay;

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  /** Kenney Interface Sounds (CC0) with the synth sound as fallback if the file didn't load. */
  private sfx(name: string, fallback: SoundName, volume: number): void {
    if (!this.audio.playSample(name, volume)) this.audio.play(fallback);
  }

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    /** Dev-only (?autopilot): picks the serpent's direction each frame and clicks through the menus. */
    private readonly autopilot?: (s: SerpentState) => Dir | null,
  ) {
    super(game);
    this.best = game.storage.get<number>("best", 0);
    this.relics = game.storage.get<Relic[]>("relics", []);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "abyssSerpent");
    this.teach = new TeachOverlay(game.storage, "first-swipe", { color: colors.accent, textColor: colors.text, panelColor: colors.surface, fontFamily: displayFamily(theme) });
    this.buildHud();
    // Mute is the last child, so it is visible and tappable on every screen, the title included.
    // Pixel scenery behind the board: two layers of stepped columns (far, near), drawn once.
    const scenery = drawPixelScenery(new Graphics(), theme, -640, 1920, 720, 420, 1107);
    this.root.addChild(scenery, this.board, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Call once the portal SDK is initialised; enables the Play button. */
  markReady(): void {
    this.sdkReady = true;
    this.playButton.setText(themeCase(theme, "Play"));
  }

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    const rawPress = input.pressed;
    const release = input.released;
    const auto = this.autopilot !== undefined && this.modeTime > 1;

    // A press on the mute button is not a tap on anything else (Play, Retry, resume) and not a swipe start.
    let press = rawPress;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      press = false;
      this.swipes.ignoreCurrent();
    } else if (input.pointerPressed && this.mode === "playing" && this.teach.skipContains(p)) {
      // Skip is a button press: it never also starts a swipe.
      this.teach.skip();
      press = false;
      this.swipes.ignoreCurrent();
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }

    switch (this.mode) {
      case "title":
        if (this.sdkReady && ((press && this.playButton.contains(p)) || auto)) this.startRun();
        break;

      case "playing": {
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.pause();
          break;
        }
        // Turn as soon as the drag passes the threshold, while the finger is still down.
        const swiped = this.swipes.update(press, input.held, release, p);
        if (swiped) {
          this.turnTo(swiped);
          this.teach.complete();
        }
        if (this.autopilot) {
          const d = this.autopilot(this.run);
          if (d) this.turnTo(d);
        }
        const keys: [string, Dir][] = [
          ["ArrowUp", "up"],
          ["ArrowDown", "down"],
          ["ArrowLeft", "left"],
          ["ArrowRight", "right"],
          ["KeyW", "up"],
          ["KeyS", "down"],
          ["KeyA", "left"],
          ["KeyD", "right"],
        ];
        for (const [key, d] of keys)
          if (input.wasPressed(key)) {
            this.turnTo(d);
            this.teach.complete();
          }
        this.teach.update(dt);

        // Sound on changes in the counters, so each event plays once.
        const { floor: floorBefore, foodEaten: foodBefore, glideLeft: glideBefore, pickedUp: pickedBefore } = this.run;
        advance(this.run, dt);
        if (this.run.foodEaten > foodBefore) this.sfx("eat", "click", 0.5);
        if (this.run.pickedUp > pickedBefore) this.sfx("relic", "coin", 0.7);
        else if (this.run.glideLeft < glideBefore) this.sfx("turn", "click", 0.6);
        if (this.run.floor > floorBefore) this.sfx("floor", "win", 0.7);
        if (this.run.status === "over") this.onOver();
        this.updateHud();
        break;
      }

      case "paused": {
        if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
        else if (press) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
      }

      case "over":
        if (auto && this.modeTime > 2) this.startRun();
        else if (this.modeTime > 0.6 && press) {
          if (this.retryButton.contains(p)) this.startRun();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        break;
    }

    // The demo only shows while playing (not paused, on the title, over, or behind an ad).
    this.teach.root.visible = this.mode === "playing" && !this.game.blocked && this.teach.active;
    this.music.update(this.mode === "playing");
    this.draw();
  }

  private turnTo(d: Dir): void {
    if (this.run.status !== "playing") return;
    const before = this.run.nextDir ?? this.run.dir;
    turn(this.run, d);
    if (this.run.nextDir !== null && this.run.nextDir !== before) this.sfx("turn", "click", 0.4);
  }

  private startRun(): void {
    this.swipes.reset();
    this.run = newRun(this.nextSeed(), this.relics);
    this.mode = "playing";
    this.modeTime = 0;
    this.newBest = false;
    this.keptRelic = null;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.portal.gameplayStart();
    this.teach.start(teachSteps(this.run.body[0]!, this.run.dir, this.run.food));
    this.updateHud();
  }

  private onOver(): void {
    this.portal.gameplayStop();
    this.sfx("death", "lose", 0.6);
    const score = this.run.score;
    if (score > this.best) {
      this.best = score;
      this.newBest = true;
      this.game.storage.set("best", this.best);
    }
    this.keptRelic = relicOnDeath(this.run);
    if (this.keptRelic) {
      this.relics = [...this.relics, this.keptRelic];
      this.game.storage.set("relics", this.relics);
      this.sfx("relic", "coin", 0.7);
    }
    this.mode = "over";
    this.modeTime = 0;
    const why = this.run.cause === "wall" ? "You hit the wall." : this.run.cause === "spike" ? "A spike got you." : "You ran into yourself.";
    const kept = this.keptRelic ? `\nKept: ${RELIC_TEXT[this.keptRelic].name}. ${RELIC_TEXT[this.keptRelic].text}` : "";
    this.showOverlay("The abyss takes you", `${why}\nFloor ${this.run.floor + 1} · ${this.run.foodEaten} food · Score ${score}${this.newBest ? "  ·  New best!" : ""}${kept}`);
    this.showButtons([this.retryButton, this.menuButton]);
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.overlay.visible = false;
    this.pauseMenu.show(`Floor ${this.run.floor + 1}`, this.game.viewWidth);
  }

  private resume(): void {
    this.mode = "playing";
    this.pauseMenu.hide();
    this.portal.gameplayStart();
  }

  /** Pause menu, Home: abandon this run and go back to the title screen. */
  private goHome(): void {
    this.toTitle();
  }

  private toTitle(): void {
    this.mode = "title";
    this.pauseMenu.hide();
    this.portal.gameplayStop();
    this.hud.visible = false;
    this.overlay.visible = true;
    this.showOverlay("Abyss Serpent", "Swipe or use the arrow keys to turn.\nEat food, avoid walls, spikes and your own tail.\nEach death keeps one relic for the next run.");
    this.showButtons([this.playButton]);
  }

  private nextSeed(): number {
    return Math.floor(Math.random() * 1_000_000);
  }

  private buildHud(): void {
    this.scoreText.position.set(640, 18);
    this.scoreText.anchor.set(0.5, 0);
    this.floorText.position.set(40, 22);
    this.bestText.position.set(40, 62);
    this.relicText.position.set(40, 102);
    this.hud.addChild(this.scoreText, this.floorText, this.bestText, this.relicText, this.teach.root);

    this.overlayDim.rect(-640, 0, 2560, 720).fill({ color: colors.overlay, alpha: 0.75 }); // Bleeds past the design width: the stage mask clips it, and on a view wider than 1280 (expand fit) it still covers the edge (#178).
    drawPanel(this.overlayDim, theme, PANEL_X, 70, PANEL_W, 540);
    this.title.anchor.set(0.5);
    this.title.position.set(640, 140);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 300);
    this.overlay.addChild(this.overlayDim, this.title, this.body);
    for (const b of [this.playButton, this.retryButton, this.menuButton]) this.overlay.addChild(b.root);
    this.playButton.place(640, 500);
    this.retryButton.place(470, 500);
    this.menuButton.place(810, 500);
    this.mute.place(1280 - 88 - 16, 16);
    // Top-centre holds the score, so Skip goes bottom-right, beside the board.
    this.teach.placeSkip(1280 - 150 - 16, 720 - 88 - 16);
  }

  private showOverlay(title: string, body: string): void {
    this.title.style.fontSize = theme.scale.title;
    this.title.text = themeCase(theme, title);
    fitFontSize(this.title, PANEL_W - 120); // Press Start 2P is one em per glyph: a long title steps down to fit the card
    this.body.text = body;
    this.overlay.visible = true;
  }

  private showButtons(list: Button[]): void {
    for (const b of [this.playButton, this.retryButton, this.menuButton]) b.root.visible = list.includes(b);
  }

  private updateHud(): void {
    const s = this.run;
    this.scoreText.text = String(s.score);
    this.floorText.text = `Floor ${s.floor + 1} · ${s.floorFood} / ${floorGoal(s.floor)} food`;
    this.bestText.text = `Best ${this.best}`;
    this.relicText.text = s.relics.length ? `Relics: ${s.relics.map((r) => RELIC_TEXT[r].name).join(", ")}` : "No relics yet";
  }

  private cell(): { size: number; x0: number; y0: number } {
    // Cell size is a multiple of 4 (the pixel grid): 60 at 8x8 and 9x9, 56 at 10x10, 48, 44, then 40 from 13x13.
    const size = Math.min(60, Math.floor(BOARD_H / this.run.size / 4) * 4);
    const x0 = snapTo(theme, 640 - (size * this.run.size) / 2);
    const y0 = snapTo(theme, BOARD_TOP + (BOARD_H - size * this.run.size) / 2);
    return { size, x0, y0 };
  }

  private draw(): void {
    const g = this.board.clear();
    if (this.mode === "title") return;
    const s = this.run;
    const { size, x0, y0 } = this.cell();
    const w = size * s.size;
    drawPanel(g, theme, x0 - 8, y0 - 8, w + 16, w + 16);
    // Floor: a checkerboard of two tones (pixel art has no hairlines), one batched fill.
    for (let cy = 0; cy < s.size; cy++) for (let cx = 0; cx < s.size; cx++) if ((cx + cy) % 2 === 0) g.rect(x0 + cx * size, y0 + cy * size, size, size);
    g.fill({ color: GRID, alpha: 0.35 });
    // Pickups are drawn as stepped shapes on the grid: spikes are diamonds, the relic a diamond, food a disc.
    for (const p of s.spikes) drawPixelDiamond(g, theme, x0 + p.x * size + size / 2, y0 + p.y * size + size / 2, size * 0.4, SPIKE);
    if (s.pickup) drawPixelDiamond(g, theme, x0 + s.pickup.x * size + size / 2, y0 + s.pickup.y * size + size / 2, size * 0.4, RELIC);
    drawPixelDisc(g, theme, x0 + s.food.x * size + size / 2, y0 + s.food.y * size + size / 2, size * 0.3, FOOD);
    s.body.forEach((c, i) => {
      drawPixelRect(g, theme, x0 + c.x * size + 4, y0 + c.y * size + 4, size - 8, size - 8, i === 0 ? HEAD : BODY);
    });
  }
}
