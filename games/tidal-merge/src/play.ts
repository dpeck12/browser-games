import { Button, MusicPlayer, MuteButton, Particles, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, drawPanel, drawIcon, gameAudioHost, themeCase, type Game, type GameAudio, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { toMetres, toPixels } from "@bg/physics";
import { JAR_H, JAR_W, LINE_Y, LOSE_TIME, NAMES, RADII, STEP, TIDE_MAX, TIERS, canDrop, clampDropX, drop, floorY, newJar, step, DROP_Y, type Jar } from "./sim/jar";
import { aimBot } from "./sim/bots";
import { SFX, mergePitch } from "./sfx";
import { theme } from "./theme";
import { teachDragStep } from "./sim/teach";
import { TEXT_NUMBER, TIER_COLOURS, TIER_NUMBERS, mix } from "./ui";

/**
 * title     rules and Play
 * playing   drag to aim, let go to drop
 * over      score screen
 */
type Mode = "title" | "playing" | "paused" | "over" | "busy";

const COLOURS = TIER_COLOURS;
const T = theme.colors;
const S = theme.scale;
const WATER = theme.materials.water!;
const WATER_CREST = mix(WATER, T.text, 0.35);
const JAR_TOP = 56;
const MAX_LABELS = 90;

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private time = 0;
  private modeTime = 0;
  private sdkReady = false;
  private jar: Jar;
  private best: number;
  private newBest = false;
  private aimX = JAR_W / 2;
  private aiming = false;
  private bot = false;
  private tapConsumed = false;
  /** Which mode the pause menu returns to. */
  private pausedFrom: "playing" = "playing";
  private pauseRect = { x: 0, y: 4, w: 88, h: 88 };
  private pauseMenuW = 0;

  private readonly mute: MuteButton;
  private pauseMenu = new PauseMenu(theme);
  private readonly pauseButton = new Graphics();
  /** A hidden tab opens the pause menu, as in the other games. */
  private readonly onVisibility = () => {
    if (document.hidden && this.canPause()) this.pause();
  };
  private readonly music: MusicPlayer;
  private readonly breaks: RunBreaks;
  /** Ghost-hand demo of the first drop; shown once per device, on the first run of a fresh save. */
  private readonly teach: TeachOverlay;
  private readonly shake = new Shake(10, 0, 2.5);
  private readonly particles = new Particles(400);
  private readonly world = new Container();
  private readonly g = new Graphics();
  private readonly labels: Text[] = [];
  /** Tier number (inside the circle) and name (under it) for the ladder on the right. */
  private readonly ladderNums: Text[] = [];
  private readonly ladderNames: Text[] = [];
  private readonly hud = new Container();
  private readonly hudG = new Graphics();
  private readonly scoreText = new Text({ text: "0", style: displayStyle(theme, 80, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline + 2 } }) });
  private readonly bestText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly nextText = new Text({ text: "next", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly tideText = new Text({ text: "tide", style: bodyStyle(theme, S.caption, { fill: T.textMuted }) });
  private readonly comboText = new Text({ text: "", style: displayStyle(theme, 40, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline } }) });
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly ladderPanel = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, S.title, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 44, wordWrap: true, wordWrapWidth: 1100 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 340);
  private readonly againButton = new Button(theme, "Play again", "primary", 300);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 300);
  private readonly legal = new Text({
    text: "Terms & Privacy: Tidal Merge saves your best score in this browser. No personal information is collected.",
    style: bodyStyle(theme, S.legal, { fill: T.textMuted, align: "center", wordWrap: true, wordWrapWidth: 1100 }),
  });

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.music = new MusicPlayer(gameAudioHost(audio));
    this.breaks = new RunBreaks(portal);
    this.best = game.storage.get<number>("best", 0);
    this.teach = new TeachOverlay(game.storage, "first-drop", { color: T.text, textColor: T.text, panelColor: T.surface, fontFamily: displayFamily(theme) });
    // Players who finished a run before this overlay existed already know how to drop.
    if (this.best > 0) this.teach.markTaught();
    this.jar = newJar(this.seed());
    this.build();
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    this.best = this.game.storage.get<number>("best", 0);
    this.sdkReady = true;
    this.playButton.setText("Play");
  }

  enableBot(): void {
    this.bot = true;
  }

  override tapTargets(): TapTarget[] {
    if (this.mode === "paused") return [{ ...this.pauseMenu.resumeButton.bounds, label: "resume" }, { ...this.pauseMenu.homeButton.bounds, label: "home" }];
    if (this.mode !== "playing") return [];
    return [{ x: this.jarX(), y: JAR_TOP, w: toPixels(JAR_W), h: toPixels(JAR_H), label: "jar" }];
  }

  // --- frame ---------------------------------------------------------------

  update(dt: number): void {
    // Everything that runs on these clocks (animation steps, the physics accumulator) stands still while paused.
    if (this.mode !== "paused") {
      this.time += dt;
      this.modeTime += dt;
    }
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);

    this.tapConsumed = false;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.tapConsumed = true;
    }
    // The demo only shows while playing (never on the title, the end screen or during an ad).
    this.teach.root.visible = this.mode === "playing" && this.teach.active;
    // Skip is a button press: it never also aims or drops.
    if (input.pointerPressed && !this.tapConsumed && this.teach.skipContains(p)) {
      this.teach.skip();
      this.tapConsumed = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // The pause button is a button press too: it never also drags a piece or drops one.
    const onPause = input.pointerPressed && this.canPause() && this.hitPause(p);
    if (onPause) this.tapConsumed = true;
    const tap = input.pressed && !this.tapConsumed;
    let justPaused = false;
    if (this.canPause() && (onPause || input.wasPressed("Escape") || input.wasPressed("KeyP") || this.game.blocked)) {
      this.pause();
      justPaused = true;
    }
    this.pauseButton.visible = this.canPause();

    switch (this.mode) {
      case "paused":
        // Only the two buttons act; a tap anywhere else does nothing. P and Esc resume.
        if (!justPaused) {
          if (input.wasPressed("Escape") || input.wasPressed("KeyP")) this.resume();
          else if (input.pointerPressed && !this.tapConsumed) {
            const choice = this.pauseMenu.tapAt(p);
            if (choice === "resume") this.resume();
            else if (choice === "home") this.goHome();
          }
        }
        return;

      case "title":
        if (tap && this.sdkReady && this.playButton.contains(p)) this.play();
        break;

      case "playing":
        this.updatePlaying(dt, p, tap);
        break;

      case "over":
        if (tap && this.modeTime > 0.7) {
          if (this.againButton.contains(p)) void this.playAgain();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        break;
    }

    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.draw();
  }

  override resize(): void {
    this.layout();
  }

  private updatePlaying(dt: number, p: { x: number; y: number }, tap: boolean): void {
    const input = this.game.input;
    const j = this.jar;
    // Aim: the dropper follows the finger or mouse while it is down (or always, on desktop). Letting go drops.
    if (tap && p.x > this.jarX() - 120 && p.x < this.jarX() + toPixels(JAR_W) + 120) this.aiming = true;
    if (input.held || this.aiming) this.aimX = toMetres(p.x - this.jarX());
    if (input.isDown("ArrowLeft") || input.isDown("KeyA")) this.aimX -= 6 * dt;
    if (input.isDown("ArrowRight") || input.isDown("KeyD")) this.aimX += 6 * dt;
    const released = (input.released && this.aiming) || input.wasPressed("Space") || input.wasPressed("Enter") || input.wasPressed("ArrowDown");
    if (this.bot && canDrop(j)) this.aimX = aimBot(j) ?? this.aimX;
    if (released || (this.bot && canDrop(j))) {
      if (drop(j, this.aimX)) {
        this.audio.play(SFX.drop);
        this.teach.complete();
      }
      this.aiming = false;
    }
    if (this.teach.active) this.teach.update(dt);

    this.acc += dt;
    this.acc = Math.min(this.acc, STEP * 5);
    while (this.acc >= STEP && !j.over) {
      this.acc -= STEP;
      step(j);
    }
    this.handleEvents();
    // The music swells as the tide rises (checked twice a second, not every frame).
    if (Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) this.music.setEnergy(0.3 + 0.6 * Math.min(1, j.tide / TIDE_MAX), 2);
    if (j.over) this.endRun();
  }

  private acc = 0;

  private handleEvents(): void {
    const j = this.jar;
    for (const m of j.merged) {
      const x = this.jarX() + toPixels(m.x);
      const y = JAR_TOP + toPixels(m.y);
      if (m.tier < TIERS - 1) this.audio.play(SFX.merge, { pitch: mergePitch(m.tier) });
      this.particles.burst(x, y, { count: 10 + m.tier * 4, colors: [TIER_NUMBERS[m.tier]!, TEXT_NUMBER], speed: [80, 300], size: [3, 8], life: [0.3, 0.8], gravity: 300 });
    }
    j.merged.length = 0;
    for (const e of j.events) {
      if (e === "merge") {
        this.shake.add(0.08 + j.combo * 0.05);
      } else if (e === "big") {
        this.audio.play(SFX.big);
        this.music.duck();
        this.shake.add(0.8);
      } else if (e === "over") this.audio.play(SFX.over);
    }
    j.events.length = 0;
  }

  // --- flow ----------------------------------------------------------------

  private seed(): number {
    return (Math.random() * 1e9) >>> 0;
  }

  private canPause(): boolean {
    return this.mode === "playing";
  }

  private pause(): void {
    this.pausedFrom = this.mode as "playing";
    this.mode = "paused";
    this.aiming = false;
    this.portal.gameplayStop();
    this.music.stop(0.3);
    this.pauseMenu.show(`Score ${this.scoreText.text}`);
  }

  /** Resume exactly where the player left off (no ad, no tap needed). */
  private resume(): void {
    this.mode = this.pausedFrom;
    this.pauseMenu.hide();
    this.portal.gameplayStart();
    if (!this.music.playing) this.music.play("tidalMerge");
  }

  /** Pause menu, Home: abandon the run and go to the title screen, as the Menu button does. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  private hitPause(p: { x: number; y: number }): boolean {
    const r = this.pauseRect;
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  private drawPauseButton(): void {
    const { x, y, w, h } = this.pauseRect;
    this.pauseButton.clear().roundRect(x, y, w, h, 14 * (w / 60)).fill({ color: "#000000", alpha: 0.35 });
    drawIcon(this.pauseButton, "pause", x + w / 2, y + h / 2, 44, "#ffffff");
  }

  /** The pause menu covers the whole view, so it is rebuilt when the view width changes. */
  private placePauseMenu(): void {
    const vw = this.game.viewWidth;
    if (vw === this.pauseMenuW) return;
    this.pauseMenuW = vw;
    const old = this.pauseMenu;
    const wasOpen = old.visible;
    const at = this.root.children.indexOf(old.root);
    this.pauseMenu = new PauseMenu(theme, { w: vw, h: 720 });
    if (wasOpen) this.pauseMenu.show(`Score ${this.scoreText.text}`);
    if (at >= 0) {
      this.root.removeChild(old.root);
      this.root.addChildAt(this.pauseMenu.root, at);
    }
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.portal.gameplayStop();
    this.music.stop(1);
    this.world.visible = false;
    this.hud.visible = false;
    this.overlay.visible = true;
    this.title.text = themeCase(theme, "Tidal Merge");
    this.body.text = [
      "Drag anywhere to aim (keep your finger below the jar), let go to drop.",
      "Two of the same merge into the next one up.",
      "The tide rises with every drop and falls with every merge,",
      "so keep merging. Don't let the pile cross the red line.",
      "",
      this.best > 0 ? `Best ${this.best}` : "",
    ].join("\n");
    this.showButtons([this.playButton]);
    this.legal.visible = true;
    this.layout();
  }

  /** "Play again": every second run a commercial break comes first; after an ad the player taps Play for a fresh start. */
  private async playAgain(): Promise<void> {
    this.mode = "busy";
    if (await this.breaks.beforeNextRun()) this.toTitle();
    else this.play();
  }

  private play(): void {
    this.jar = newJar(this.seed());
    this.acc = 0;
    this.newBest = false;
    this.aiming = false;
    this.aimX = JAR_W / 2;
    this.mode = "playing";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.world.visible = true;
    this.hud.visible = true;
    this.legal.visible = false;
    this.portal.gameplayStart();
    this.music.play("tidalMerge");
    this.startTeach();
  }

  /** Fresh save only: show the first-drop demo (never for the bot, never once taught). */
  private startTeach(): void {
    if (this.bot || this.teach.progress.taught) return;
    this.teach.start([teachDragStep(this.jarX(), this.jar.current)]);
  }

  private endRun(): void {
    this.portal.gameplayStop();
    this.music.stop(1);
    this.breaks.runEnded();
    const j = this.jar;
    if (j.score > this.best) {
      this.best = j.score;
      this.newBest = true;
      this.game.storage.set("best", this.best);
    }
    this.mode = "over";
    this.modeTime = 0;
    this.overlay.visible = true;
    this.hud.visible = false;
    this.title.text = themeCase(theme, "The tide won");
    this.body.text = [`Score ${j.score}   ·   Best ${this.best}`, `${j.drops} drops · ${j.merges} merges`, this.newBest ? "New best!" : ""].join("\n");
    this.showButtons([this.againButton, this.menuButton]);
    this.layout();
  }

  private showButtons(list: Button[]): void {
    for (const b of [this.playButton, this.againButton, this.menuButton]) b.root.visible = list.includes(b);
  }

  // --- layout and drawing --------------------------------------------------

  private jarX(): number {
    return this.game.viewWidth / 2 - toPixels(JAR_W) / 2;
  }

  private build(): void {
    for (let i = 0; i < MAX_LABELS; i++) {
      const t = new Text({ text: "", style: displayStyle(theme, S.caption, { fill: T.bg }) });
      t.anchor.set(0.5);
      t.visible = false;
      this.labels.push(t);
    }
    this.world.addChild(this.g, ...this.labels, this.particles.root);
    for (let i = 0; i < TIERS; i++) {
      const n = new Text({ text: String(i + 1), style: displayStyle(theme, S.caption, { fill: T.bg }) });
      n.anchor.set(0.5);
      const nm = new Text({ text: NAMES[i]!, style: bodyStyle(theme, S.caption, { fill: T.text }) });
      nm.anchor.set(0.5, 0);
      this.ladderNums.push(n);
      this.ladderNames.push(nm);
    }
    this.scoreText.anchor.set(0.5, 0);
    this.bestText.anchor.set(0.5, 0);
    this.nextText.anchor.set(0.5, 0);
    this.tideText.anchor.set(0.5, 0);
    this.comboText.anchor.set(0.5);
    this.hud.addChild(this.ladderPanel, this.hudG,...this.ladderNums, ...this.ladderNames, this.scoreText, this.bestText, this.nextText, this.tideText, this.comboText);
    this.title.anchor.set(0.5);
    this.body.anchor.set(0.5);
    this.legal.anchor.set(0.5, 1);
    this.overlay.addChild(this.overlayDim, this.title, this.body, this.legal, this.playButton.root, this.againButton.root, this.menuButton.root);
    // Mute is the last child, so it is visible and tappable on every screen.
    this.hud.addChild(this.pauseButton);
    this.root.addChild(this.world, this.hud, this.overlay, this.teach.root, this.pauseMenu.root, this.mute.root);
  }

  private layout(): void {
    const vw = this.game.viewWidth;
    const jx = this.jarX();
    this.overlayDim.clear().rect(0, 0, vw, 720).fill({ color: T.overlay, alpha: 0.88 });
    this.ladderPanel.clear();
    drawPanel(this.ladderPanel, theme, jx + toPixels(JAR_W) + 24, 96, 270, 548);
    this.title.position.set(vw / 2, 120);
    this.body.position.set(vw / 2, 330);
    this.legal.position.set(vw / 2, 712);
    this.playButton.place(vw / 2, 560);
    this.againButton.place(vw / 2 - 170, 540);
    this.menuButton.place(vw / 2 + 170, 540);
    const left = jx / 2;
    this.scoreText.position.set(left, 50);
    this.bestText.position.set(left, 150);
    this.nextText.position.set(left, 250);
    this.tideText.position.set(left, 470);
    this.comboText.position.set(left, 640);
    this.mute.place(vw - 104, 12);
    this.pauseRect = { x: vw - 104 - 88 - 12, y: 4, w: 88, h: 88 };
    this.drawPauseButton();
    this.placePauseMenu();
    // Skip sits in the left column under the tide meter: the top-centre is the dropper, the right is the ladder and mute.
    this.teach.placeSkip(Math.max(8, left - 75), 536);
    if (this.mode === "playing" && this.teach.active) this.startTeach();
  }

  private draw(): void {
    const j = this.jar;
    const jx = this.jarX();
    const g = this.g.clear();
    if (this.world.visible) {
      const W = toPixels(JAR_W);
      const Hh = toPixels(JAR_H);
      // Jar back wall and tide water.
      g.roundRect(jx - 12, JAR_TOP - 8, W + 24, Hh + 20, 14).fill(T.ink);
      g.rect(jx, JAR_TOP, W, Hh).fill(T.surface);
      const waterTop = JAR_TOP + toPixels(floorY(j.tide));
      // Lose line.
      const lineY = JAR_TOP + toPixels(LINE_Y);
      const danger = j.overTimer / LOSE_TIME;
      for (let x = jx; x < jx + W; x += 24) g.rect(x, lineY - 2, 12, 4).fill({ color: T.danger, alpha: 0.5 + 0.5 * danger });
      if (danger > 0) g.rect(jx, lineY - 10, W, 20).fill({ color: T.danger, alpha: 0.15 + 0.3 * danger });
      // Pieces.
      let label = 0;
      for (const p of j.pieces.values()) {
        const pos = p.body.getPosition();
        const px = jx + toPixels(pos.x);
        const py = JAR_TOP + toPixels(pos.y);
        const r = toPixels(RADII[p.tier]!);
        g.circle(px, py, r).fill(COLOURS[p.tier]!).stroke({ color: T.text, width: 2, alpha: 0.5 });
        g.circle(px - r * 0.3, py - r * 0.3, r * 0.22).fill({ color: T.text, alpha: 0.4 });
        // The number needs at least 31 design px, which only fits in pieces from Bead up; the colour and size tell the small ones apart (the ladder shows them).
        const t = r >= 30 ? this.labels[label++] : undefined;
        if (t) {
          t.visible = true;
          t.text = String(p.tier + 1);
          t.style.fontSize = Math.max(S.caption, r * 0.8);
          t.position.set(px, py + 2);
        }
      }
      for (let k = label; k < this.labels.length; k++) this.labels[k]!.visible = false;
      // Tide: water below the floor line, with a wavy top.
      g.rect(jx, waterTop, W, JAR_TOP + Hh - waterTop + 2).fill({ color: darken(WATER, 0.25), alpha: 0.95 });
      for (let x = 0; x <= W; x += 10) g.circle(jx + x, waterTop + Math.sin(this.time * 3 + x / 22) * 3, 6).fill(WATER_CREST);
      // Walls on top so pieces never overdraw the frame.
      g.rect(jx - 12, JAR_TOP - 8, 12, Hh + 20).fill(T.ink).rect(jx + W, JAR_TOP - 8, 12, Hh + 20).fill(T.ink);
      // Dropper and guide.
      if (this.mode === "playing") {
        const x = jx + toPixels(clampDropX(j, this.aimX));
        const y = JAR_TOP + toPixels(DROP_Y);
        const r = toPixels(RADII[j.current]!);
        // A faint column the width of the piece shows where it will land, so the dropper stays readable with a finger on it.
        g.rect(x - r, y + r, r * 2, JAR_TOP + Hh - y - r).fill({ color: T.text, alpha: 0.06 });
        g.moveTo(x, y + r).lineTo(x, JAR_TOP + Hh).stroke({ color: T.text, alpha: 0.25, width: 2 });
        g.circle(x, y, r).fill({ color: COLOURS[j.current]!, alpha: canDrop(j) ? 1 : 0.35 }).stroke({ color: T.text, width: 2, alpha: 0.5 });
      }
    } else for (const t of this.labels) t.visible = false;

    const h = this.hudG.clear();
    if (this.hud.visible) {
      const left = jx / 2;
      // Next piece.
      const nr = Math.min(48, toPixels(RADII[j.next]!));
      h.circle(left, 330 + 40, nr).fill(COLOURS[j.next]!).stroke({ color: T.text, width: 2, alpha: 0.5 });
      // Tide meter.
      h.roundRect(left - 90, 510, 180, 22, 11).fill({ color: T.ink, alpha: 0.5 }).roundRect(left - 90, 510, 180 * Math.min(1, j.tide / TIDE_MAX), 22, 11).fill(WATER_CREST);
      // Tier ladder on the right.
      const rx = jx + toPixels(JAR_W) + 24;
      for (let i = 0; i < TIERS; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const cx = rx + 67 + col * 136;
        const cy = 150 + row * 100;
        h.circle(cx, cy, 30).fill(COLOURS[i]!).stroke({ color: T.text, width: 2, alpha: 0.5 });
        this.ladderNums[i]!.position.set(cx, cy + 1);
        this.ladderNames[i]!.position.set(cx, cy + 34);
      }
      this.scoreText.text = String(j.score);
      this.bestText.text = `Best ${this.best}`;
      this.comboText.text = j.combo > 1 ? `combo x${j.combo}` : "";
    }
  }
}
