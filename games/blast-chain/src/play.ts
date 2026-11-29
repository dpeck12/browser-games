import { Button, MusicPlayer, artCircle, artLine, artTexture, MuteButton, Particles, PauseButton, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, displayFamily, displayStyle, drawPanel, gameAudioHost, type Game, type GameAudio, type Meta, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { dailyPuzzle, dayKey, emptyDaily, puzzleNumber, recordDaily, type DailySave } from "./daily";
import { clearShare, createMeta, recordClear, streakLine } from "./meta";
import { COLS, ROWS, cleared, generatePuzzle, newBoard, seeds, solve, spark, stars, type BoardState, type Puzzle } from "./sim/chain";
import { SFX } from "./sfx";
import { teachCell } from "./teach-step";
import { theme } from "./theme";

/**
 * title      title screen: today's puzzle, or a practice board
 * playing    waiting for a tap on a square
 * chain      the blast is running; taps are ignored until it ends
 * result     board cleared: stars, share
 */
type Mode = "title" | "playing" | "chain" | "paused" | "result" | "busy";

const CELL = 88;
const WAVE_DELAY = 0.17;
const FIRST_HINT = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? "Press a square to preview, lift to drop a spark" : "Tap any square to drop a spark";
const T = theme.colors;
const S = theme.scale;
/** Particles take numeric colours. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);
/** Bomb colour by blast radius 1 to 3: glow, fire, crystal (theme materials). */
const RADIUS_COLOURS = [theme.entities[1], theme.entities[3], theme.entities[2]];

interface Pending {
  at: number;
  wave: number[];
  index: number;
}

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private sdkReady = false;
  private time = 0;
  private modeTime = 0;
  private daily: DailySave;
  private meta: Meta;
  private today = dayKey(new Date());
  private puzzle: Puzzle;
  private isDaily = true;
  private board: BoardState;
  /** Bombs still drawn. Lags the sim while the blast animates. */
  private shown = new Set<number>();
  private pending: Pending[] = [];
  private chainEnd = 0;
  /** True on a touch screen (no hover), where a press previews and a lift fires. */
  private readonly coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  private armed = false;
  private flash = new Map<number, number>();
  private rings: Array<{ x: number; y: number; r: number; at: number }> = [];
  /** Text the Share button copies, set when a daily is cleared. */
  private shareText = "";
  private noticeText = "";
  private noticeUntil = 0;
  private tapConsumed = false;
  /** Which mode the pause menu returns to ("playing" or a blast in flight). */
  private pausedFrom: "playing" | "chain" = "playing";
  private pauseMenuW = 0;

  private readonly teach: TeachOverlay;
  private readonly mute: MuteButton;
  private pauseMenu = new PauseMenu(theme);
  private readonly pauseButton = new PauseButton(T.text);
  /** A hidden tab opens the pause menu, as in the other games. */
  private readonly onVisibility = () => {
    if (document.hidden && (this.mode === "playing" || this.mode === "chain")) this.pause();
  };
  private readonly music: MusicPlayer;
  private readonly breaks: RunBreaks;
  private readonly shake = new Shake(14, 0, 2.5);
  private readonly particles = new Particles(300);
  private readonly world = new Container();
  private readonly boardG = new Graphics();
  private readonly bombG = new Graphics();
  /** Title decoration: blast rings in the corners, the radius lesson as wallpaper (Dark neon). */
  private readonly titleArt = new Graphics();
  private readonly bombLabels: Text[] = [];
  private readonly hud = new Container();
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly heading = new Text({ text: "", style: displayStyle(theme, S.heading - 8, { fill: T.textMuted }) });
  private readonly counter = new Text({ text: "", style: displayStyle(theme, 84, { stroke: { color: T.ink, width: theme.shape.outline + 1 } }) });
  private readonly counterLabel = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center", lineHeight: 38 }) });
  private readonly notice = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.accent, align: "center" }) });
  private readonly title = new Text({ text: "", style: displayStyle(theme, 76, { fill: T.accent, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 42 }) });
  private readonly dailyButton = new Button(theme, "Loading…", "primary", 380);
  private readonly practiceButton = new Button(theme, "Practice board", "secondary", 380);
  private readonly resetButton = new Button(theme, "Reset", "primary", 260);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 260);
  private readonly shareButton = new Button(theme, "Share", "primary", 280);
  private readonly againButton = new Button(theme, "Try again", "primary", 280);
  private readonly menuButton2 = new Button(theme, "Menu", "secondary", 280);

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.teach = new TeachOverlay(game.storage, "first-spark", { color: T.text, textColor: T.text, panelColor: T.surface, fontFamily: displayFamily(theme) });
    this.mute = new MuteButton(audio, 88);
    this.music = new MusicPlayer(gameAudioHost(audio));
    this.breaks = new RunBreaks(portal);
    this.daily = this.loadDaily();
    this.meta = createMeta(game.storage);
    this.puzzle = dailyPuzzle(this.today);
    this.board = newBoard(this.puzzle);
    this.shown = new Set(this.puzzle.bombs.map((_, i) => i));
    this.build();
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Call once the portal SDK is ready; saves may now come from the portal's own backend. */
  markReady(): void {
    this.daily = this.loadDaily();
    this.meta = createMeta(this.game.storage);
    this.sdkReady = true;
    this.dailyButton.setText("Today's puzzle");
    this.refreshTitle();
  }

  override tapTargets(): TapTarget[] {
    if (this.mode === "paused") return [{ ...this.pauseMenu.resumeButton.bounds, label: "resume" }, { ...this.pauseMenu.homeButton.bounds, label: "home" }];
    if (this.mode !== "playing") return [];
    return [{ ...this.boardRect(), label: "board" }];
  }

  /** Dev only: spark each square of the solver's answer. */
  devSolve(): void {
    if (this.mode !== "playing") return;
    for (const [x, y] of solve(this.puzzle.bombs).cells) this.fire(x, y);
  }

  // --- frame ---------------------------------------------------------------

  update(dt: number): void {
    // Everything that runs on these clocks (the blast waves, the notice) stands still while paused.
    if (this.mode !== "paused") {
      this.time += dt;
      this.modeTime += dt;
    }
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);

    // The mute button works on every screen; its tap is hidden from everything else.
    this.tapConsumed = false;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.tapConsumed = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // Skip is a button press too: it never also fires a spark. Hit-tested before the demo is hidden for this frame.
    if (input.pointerPressed && this.teach.skipContains(p)) {
      this.teach.skip();
      this.tapConsumed = true;
    }
    // The pause button is a button press too: it never also drops a spark.
    const onPause = input.pointerPressed && (this.mode === "playing" || this.mode === "chain") && this.pauseButton.contains(p);
    if (onPause) this.tapConsumed = true;
    const tap = input.pressed && !this.tapConsumed;
    let justPaused = false;
    if ((this.mode === "playing" || this.mode === "chain") && (onPause || input.wasPressed("Escape") || input.wasPressed("KeyP") || this.game.blocked)) {
      this.pause();
      justPaused = true;
    }
    this.pauseButton.root.visible = this.mode === "playing" || this.mode === "chain";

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
        if (tap && this.sdkReady && this.dailyButton.contains(p)) void this.startPuzzle(true);
        else if (tap && this.practiceButton.contains(p)) void this.startPuzzle(false);
        break;

      case "playing": {
        if (tap && this.resetButton.contains(p)) this.reset();
        else if (tap && this.menuButton.contains(p)) this.toTitle();
        else if (this.coarse) {
          // Touch has no hover: press to see what the spark would touch, slide to adjust, lift to fire. Lifting off the board cancels.
          if (tap && this.cellAt(p)) this.armed = true;
          if (input.released && this.armed) {
            this.armed = false;
            const cell = this.cellAt(p);
            if (cell) this.fire(cell.x, cell.y);
          }
        } else if (tap) {
          const cell = this.cellAt(p);
          if (cell) this.fire(cell.x, cell.y);
        }
        break;
      }

      case "chain":
        this.runChain();
        break;

      case "result":
        if (!tap || this.modeTime < 0.5) break;
        if (this.shareButton.contains(p) && this.isDaily) void this.share();
        else if (this.againButton.contains(p)) void this.retry();
        else if (this.menuButton2.contains(p)) this.toTitle();
        break;
    }

    // The demo only shows while waiting for a tap; real dt, never blocks input (the overlay has no hit area).
    this.teach.root.visible = this.mode === "playing" && this.teach.active;
    if (this.teach.root.visible) this.teach.update(dt);
    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.draw(p);
  }

  override resize(): void {
    this.layout();
  }

  // --- flow ----------------------------------------------------------------

  private loadDaily(): DailySave {
    const saved = this.game.storage.get<DailySave>("daily", emptyDaily());
    return { done: saved.done ?? {} };
  }

  private pause(): void {
    this.pausedFrom = this.mode === "chain" ? "chain" : "playing";
    this.mode = "paused";
    this.armed = false;
    this.portal.gameplayStop();
    this.music.stop(0.3);
    this.pauseMenu.show(this.heading.text);
  }

  /** Resume exactly where the player left off (no ad, no tap needed). */
  private resume(): void {
    this.mode = this.pausedFrom;
    this.pauseMenu.hide();
    this.portal.gameplayStart();
    if (!this.music.playing) this.music.play("blastChain");
  }

  /** Pause menu, Home: abandon the puzzle and go to the title screen, as the Menu button does. */
  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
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
    if (wasOpen) this.pauseMenu.show(this.heading.text);
    if (at >= 0) {
      this.root.removeChild(old.root);
      this.root.addChildAt(this.pauseMenu.root, at);
    }
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.today = dayKey(new Date());
    this.portal.gameplayStop();
    this.music.stop(1);
    this.hud.visible = false;
    this.world.visible = false;
    this.overlay.visible = true;
    this.pending = [];
    this.refreshTitle();
    this.layout();
  }

  private refreshTitle(): void {
    if (this.mode !== "title") return;
    const best = this.daily.done[this.today];
    const streak = streakLine(this.meta);
    this.title.text = "Blast Chain";
    const lines = [
      "Tap a square to drop a spark. It sets off the bombs touching it,",
      "and each bomb sets off every bomb within its number of squares.",
      "Clear the board with the fewest sparks.",
      "",
      best !== undefined ? `Today's puzzle #${puzzleNumber(this.today)}: solved in ${best}.` : `Puzzle #${puzzleNumber(this.today)} is waiting.`,
      streak,
    ];
    this.body.text = lines.join("\n");
    this.dailyButton.setText(!this.sdkReady ? "Loading…" : best !== undefined ? "Play again" : "Today's puzzle");
    for (const b of [this.dailyButton, this.practiceButton]) b.root.visible = true;
    for (const b of [this.shareButton, this.againButton, this.menuButton2]) b.root.visible = false;
  }

  /** Every second cleared puzzle, the next start is preceded by a commercial break. The tap already happened, so play continues straight after it. */
  private async retry(): Promise<void> {
    this.mode = "busy";
    await this.breaks.beforeNextRun();
    this.reset();
  }

  private async startPuzzle(daily: boolean): Promise<void> {
    this.mode = "busy";
    await this.breaks.beforeNextRun();
    this.isDaily = daily;
    this.today = dayKey(new Date());
    this.puzzle = daily ? dailyPuzzle(this.today) : generatePuzzle((Math.random() * 1e9) >>> 0, Math.floor(Math.random() * 7));
    this.reset();
  }

  private reset(): void {
    this.armed = false;
    this.board = newBoard(this.puzzle);
    this.shown = new Set(this.puzzle.bombs.map((_, i) => i));
    this.pending = [];
    this.flash.clear();
    this.mode = "playing";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.world.visible = true;
    this.rings = [];
    this.chainEnd = 0;
    this.say(FIRST_HINT);
    this.noticeUntil = Infinity;
    this.portal.gameplayStart();
    if (!this.music.playing) this.music.play("blastChain");
    this.layout();
    this.startTeach();
  }

  /** A fresh save sees a ghost hand tap the best square; start() does nothing once it was finished or skipped. */
  private startTeach(): void {
    const cell = teachCell(this.puzzle.bombs);
    if (!cell) return;
    const at = this.cellCentre(cell.x, cell.y);
    this.teach.start([{ kind: "tap", at, label: "Tap a square to drop a spark" }]);
  }

  /** Drop a spark: the sim resolves the whole blast now; the picture catches up wave by wave. */
  private fire(x: number, y: number): void {
    this.teach.complete();
    const hadBombsNearby = seeds(this.puzzle.bombs, this.board.alive, x, y).length > 0;
    const waves = spark(this.board, x, y);
    this.flash.set(y * COLS + x, this.time);
    if (!hadBombsNearby) {
      this.audio.play(SFX.dud);
      this.say("Nothing touching that square");
      return;
    }
    const start = Math.max(this.time, this.chainEnd - 0.55);
    this.pending.push(...waves.map((wave, k) => ({ at: start + k * WAVE_DELAY, wave, index: k })));
    this.chainEnd = start + (waves.length - 1) * WAVE_DELAY + 0.55;
    this.mode = "chain";
    if (this.noticeUntil === Infinity) this.noticeUntil = 0;
  }

  private runChain(): void {
    for (const w of this.pending) {
      if (w.at > this.time) continue;
      for (const i of w.wave) {
        const b = this.puzzle.bombs[i]!;
        this.shown.delete(i);
        const c = this.cellCentre(b.x, b.y);
        this.rings.push({ x: c.x, y: c.y, r: b.r, at: this.time });
        this.particles.burst(c.x, c.y, { count: 14 + b.r * 6, colors: [num(RADIUS_COLOURS[b.r - 1]!), num(T.text), num(T.accent)], speed: [120, 380], size: [3, 8], life: [0.3, 0.8], gravity: 300 });
      }
      this.audio.play(w.index === 0 ? SFX.boom : SFX.chain, { pitch: 1 + Math.min(0.6, w.index * 0.08) });
      this.shake.add(Math.min(0.9, 0.18 + w.wave.length * 0.12));
      w.at = Infinity;
    }
    if (this.time < this.chainEnd) return;
    this.pending = [];
    if (cleared(this.board)) this.onCleared();
    else {
      this.mode = "playing";
      this.modeTime = 0;
    }
  }

  private onCleared(): void {
    this.portal.gameplayStop();
    this.audio.play(SFX.win);
    this.music.duck(0.4, 0.8, 1.2);
    this.breaks.runEnded();
    this.shake.add(0.6);
    const par = this.puzzle.par;
    const sparks = this.board.sparks;
    let improved = false;
    if (this.isDaily) {
      improved = recordDaily(this.daily, this.today, sparks);
      this.game.storage.set("daily", this.daily);
    }
    const n = stars(sparks, par);
    const rec = recordClear(this.meta, { daily: this.isDaily, sparks, par, day: this.today });
    this.shareText = this.isDaily ? clearShare(this.meta, this.today, sparks, par) : "";
    this.mode = "result";
    this.modeTime = 0;
    this.title.text = n === 3 ? "Perfect!" : "Cleared!";
    this.body.text = [
      `${"★".repeat(n)}${"☆".repeat(3 - n)}`,
      `${sparks} ${sparks === 1 ? "spark" : "sparks"}  ·  par ${par}`,
      n < 3 ? "There is a way with fewer. Try again?" : improved && this.isDaily ? "Nobody can do better than that." : "",
      this.isDaily ? streakLine(this.meta, rec.streak) : "",
      // One line for the first badge or achievement won; the buttons below keep their room.
      rec.lines[0] ?? "",
    ].join("\n");
    this.overlay.visible = true;
    this.hud.visible = false;
    this.shareButton.root.visible = this.isDaily;
    this.againButton.root.visible = true;
    this.menuButton2.root.visible = true;
    this.dailyButton.root.visible = false;
    this.practiceButton.root.visible = false;
    this.layout();
    // Big burst from the board centre.
    const c = this.boardCentre();
    this.particles.burst(c.x, c.y, { count: 50, colors: [num(T.accent), num(T.primary), num(T.text)], speed: [200, 520], size: [4, 9], life: [0.5, 1.1], gravity: 400 });
  }

  private async share(): Promise<void> {
    const text = this.shareText;
    try {
      if (typeof navigator.share === "function" && /Mobi|Android/i.test(navigator.userAgent)) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        this.shareButton.setText("Copied!");
        setTimeout(() => this.shareButton.setText("Share"), 1800);
      }
    } catch {
      // Blocked (iframe without permission, or the player dismissed the share sheet): show the text instead.
      this.body.text = `${text}\n\n(Copy it from here)`;
    }
  }

  private say(text: string): void {
    this.noticeText = text;
    this.noticeUntil = this.time + 1.6;
  }

  // --- layout and drawing --------------------------------------------------

  private boardRect(): { x: number; y: number; w: number; h: number } {
    const w = COLS * CELL;
    return { x: this.game.viewWidth / 2 - w / 2, y: 52, w, h: ROWS * CELL };
  }

  private cellCentre(x: number, y: number): { x: number; y: number } {
    const r = this.boardRect();
    return { x: r.x + x * CELL + CELL / 2, y: r.y + y * CELL + CELL / 2 };
  }

  private boardCentre(): { x: number; y: number } {
    const r = this.boardRect();
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  private cellAt(p: { x: number; y: number }): { x: number; y: number } | null {
    const r = this.boardRect();
    const x = Math.floor((p.x - r.x) / CELL);
    const y = Math.floor((p.y - r.y) / CELL);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
  }

  private build(): void {
    for (let i = 0; i < 40; i++) {
      const t = new Text({ text: "", style: displayStyle(theme, 40, { fill: T.text }) });
      t.anchor.set(0.5);
      this.bombLabels.push(t);
      this.world.addChild(t);
    }
    this.world.addChildAt(this.boardG, 0);
    this.world.addChildAt(this.bombG, 1);
    this.world.addChild(this.particles.root);
    this.heading.anchor.set(0, 0);
    this.counter.anchor.set(0.5, 0);
    this.counterLabel.anchor.set(0.5, 0);
    this.notice.anchor.set(0.5);
    this.hud.addChild(this.heading, this.counter, this.counterLabel, this.notice, this.resetButton.root, this.menuButton.root, this.teach.root);

    this.title.anchor.set(0.5);
    this.body.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.titleArt, this.title, this.body);
    for (const b of [this.dailyButton, this.practiceButton, this.shareButton, this.againButton, this.menuButton2]) this.overlay.addChild(b.root);

    // Mute is the last child of the root, so it is visible and tappable on every screen.
    this.hud.addChild(this.pauseButton.root);
    this.root.addChild(this.world, this.hud, this.overlay, this.pauseMenu.root, this.mute.root);
  }

  private layout(): void {
    const vw = this.game.viewWidth;
    const r = this.boardRect();
    this.overlayDim.clear().rect(0, 0, vw, 720).fill({ color: T.overlay, alpha: 0.78 });
    this.titleArt.clear();
    if (this.mode === "title") {
      // Rings of radius 1, 2 and 3 squares around two corner bombs, in the bomb colours; kept clear of the text block and the mute button.
      const spots: [number, number][] = [[vw * 0.05, 700], [vw * 0.92, 120]];
      spots.forEach(([cx, cy], k) => {
        RADIUS_COLOURS.forEach((col, i) => artCircle(this.titleArt, theme, cx, cy, 36 + (i + k) * 28, col, { fill: 0, width: 3, glow: 2 }));
        artCircle(this.titleArt, theme, cx, cy, 22, RADIUS_COLOURS[k % 3]!, { fill: 0.5, width: 4 });
      });
      artTexture(this.titleArt, theme, 0, 0, vw, 720);
    }
    this.title.position.set(vw / 2, 130);
    this.body.position.set(vw / 2, 330);
    const midY = this.mode === "result" ? 520 : 560;
    this.dailyButton.place(vw / 2 - 210, midY);
    this.practiceButton.place(vw / 2 + 210, midY);
    this.shareButton.place(vw / 2 - 300, midY);
    this.againButton.place(vw / 2, midY);
    this.menuButton2.place(vw / 2 + 300, midY);

    const leftX = r.x - 168;
    this.heading.position.set(Math.max(24, leftX - 140), 64);
    this.heading.text = this.isDaily ? `Puzzle #${puzzleNumber(this.today)}` : "Practice";
    this.counter.position.set(leftX, 190);
    this.counterLabel.position.set(leftX, 300);
    this.notice.position.set(vw / 2, 28);
    this.resetButton.place(r.x + r.w + 168, 460);
    this.menuButton.place(r.x + r.w + 168, 570);
    this.mute.place(vw - 104, 12);
    this.pauseButton.place(vw - 204, 12);
    this.placePauseMenu();
    // Skip sits bottom-left, clear of the board, the notice line and the mute button.
    this.teach.placeSkip(24, 610);
    if (this.teach.active && this.mode === "playing") this.startTeach();
  }

  private draw(pointer: { x: number; y: number }): void {
    const r = this.boardRect();
    const g = this.boardG.clear();
    drawPanel(g, theme, r.x - 10, r.y - 10, r.w + 20, r.h + 20);
    // Dark neon: a near-black board with thin grid lines instead of a checkerboard, and scanlines over it.
    g.rect(r.x, r.y, r.w, r.h).fill(T.bg);
    for (let x = 1; x < COLS; x++) g.moveTo(r.x + x * CELL, r.y).lineTo(r.x + x * CELL, r.y + r.h);
    for (let y = 1; y < ROWS; y++) g.moveTo(r.x, r.y + y * CELL).lineTo(r.x + r.w, r.y + y * CELL);
    g.stroke({ color: T.primary, width: 2, alpha: 0.18 });
    artTexture(g, theme, r.x, r.y, r.w, r.h);
    // Preview: the 3x3 a spark would touch, under the pointer.
    const playing = this.mode === "playing";
    const over = playing && (!this.coarse || this.armed) ? this.cellAt(pointer) : null;
    if (over) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = over.x + dx;
        const cy = over.y + dy;
        if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) continue;
        g.rect(r.x + cx * CELL, r.y + cy * CELL, CELL, CELL).fill({ color: T.text, alpha: dx === 0 && dy === 0 ? 0.2 : 0.1 });
      }
    }
    // Spark marker.
    for (const [key, at] of this.flash) {
      const age = this.time - at;
      if (age > 0.6) {
        this.flash.delete(key);
        continue;
      }
      const cx = key % COLS;
      const cy = Math.floor(key / COLS);
      const c = this.cellCentre(cx, cy);
      g.circle(c.x, c.y, CELL * (0.5 + age * 2.2)).stroke({ color: T.accent, width: 5, alpha: 1 - age / 0.6 });
    }

    this.rings = this.rings.filter((ring) => this.time - ring.at < 0.5);
    for (const ring of this.rings) {
      const k = (this.time - ring.at) / 0.5;
      const rad = (ring.r * CELL + CELL / 2) * (1 - (1 - k) ** 3);
      g.circle(ring.x, ring.y, rad).stroke({ color: RADIUS_COLOURS[ring.r - 1]!, width: 6 * (1 - k) + 1, alpha: 1 - k });
    }

    const b = this.bombG.clear();
    let label = 0;
    const bombs = this.puzzle.bombs;
    bombs.forEach((bomb, i) => {
      if (!this.shown.has(i)) return;
      const c = this.cellCentre(bomb.x, bomb.y);
      const bob = Math.sin(this.time * 3 + i) * 1.5;
      artCircle(b, theme, c.x, c.y + bob, 34, RADIUS_COLOURS[bomb.r - 1]!, { fill: 0.3, width: 4 });
      // Fuse tip.
      artLine(b, theme, [c.x + 14, c.y + bob - 30, c.x + 24, c.y + bob - 42], T.textMuted, 3);
      b.circle(c.x + 25, c.y + bob - 44, 5 + Math.sin(this.time * 14 + i) * 1.2).fill(T.accent);
      const t = this.bombLabels[label++];
      if (t) {
        t.visible = true;
        t.text = String(bomb.r);
        t.style.fill = T.text;
        t.position.set(c.x, c.y + bob + 3);
      }
    });
    for (let k = label; k < this.bombLabels.length; k++) this.bombLabels[k]!.visible = false;

    // HUD.
    const par = this.puzzle.par;
    this.counter.text = String(this.board.sparks);
    this.counterLabel.text = `sparks\npar ${par}\n${this.board.alive.size} ${this.board.alive.size === 1 ? "bomb" : "bombs"} left`;
    const live = this.time < this.noticeUntil;
    this.notice.text = live ? this.noticeText : "";
  }
}
