import {
  Button, EndPanel, MusicBed, MuteButton, Particles, PauseButton, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, darken, displayStyle, drawPanel, drawToyScenery, goalFraction, itchLinks, lightColour, mix, objectRadius, outlineColour, themeCase,
  type AutoplayStep, type Game, type GameAudio, type Meta, type SoundName,
} from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { theme } from "./theme";
import { SKINS, Wordbook, createMeta, recordRound, seedFor, titleLine, type RoundRecord } from "./meta";
import { MODES, RULES, advance, expired, finish, inLastCall, newBoard, submit, wordOf, type Board, type ModeId, type SubmitResult } from "./sim/board";
import { chooseMove } from "./sim/bot";
import { COLS, ROWS, findPath, findWords, touching } from "./sim/solver";
import type { WordList } from "./sim/words";

/**
 * title     title screen: Play, Daily board, Long Words (when unlocked), Wordbook, tile skin
 * playing   the round: swipe, tap or type words; the clock starts at the first word
 * over      round result with Play again, Share (daily) and Home
 * paused    pause menu with Resume and Home
 * book      the Wordbook
 */
type Mode = "title" | "playing" | "over" | "paused" | "book";

const GRID_X = 80;
const GRID_Y = 104;
const CELL = 104;
const TILE = 96;
/** Hit radius: 0.42 of a cell around a tile centre, so diagonal moves are forgiving (design doc 1.4). */
const HIT = CELL * 0.42;
const BAR = { x: GRID_X, y: 632, w: COLS * CELL, h: 72 };
/** Fall speed: 0.12 s per cell. */
const FALL = CELL / 0.12;
const POP = 0.15;
const HINT_AFTER = 6;
const TUTORIAL_SEED = 2026;
const T = theme.colors;
const S = theme.scale;
/** Pixi particles take 0xRRGGBB numbers. */
const num = (c: string): number => parseInt(c.replace("#", "").slice(0, 6), 16);
/** Major scale steps, one octave up after 7 (design doc 1.4). */
const LADDER = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];

interface SkinLook {
  fill: string;
  edge: string;
  text: string;
}

function skinLook(id: string): SkinLook {
  const m = theme.materials;
  const pick = (fill: string, text: string): SkinLook => ({ fill, edge: darken(fill, 0.3), text });
  switch (id) {
    case "skin-wood":
      return pick(mix(m.wood!, T.onPrimary, 0.35), T.ink);
    case "skin-slate":
      return pick(mix(m.stone!, T.ink, 0.35), T.onPrimary);
    case "skin-gold":
      return pick(mix(m.gold!, T.onPrimary, 0.45), T.ink);
    case "skin-ink":
      return pick(mix(T.ink, T.onPrimary, 0.12), T.onPrimary);
    case "skin-neon":
      return pick(mix(m.glow!, T.onPrimary, 0.3), T.ink);
    case "skin-moon":
      return pick(mix(m.cloud!, T.onPrimary, 0.55), T.ink);
    case "skin-stamp":
      return pick(mix(m.brick!, T.onPrimary, 0.25), T.onPrimary);
    default:
      return pick(mix(T.bg, T.onPrimary, 0.78), T.text);
  }
}

interface TileView {
  id: number;
  c: Container;
  face: Graphics;
  txt: Text;
  gold: boolean;
  tx: number;
  ty: number;
  key: string;
}

interface Pop {
  c: Container;
  t: number;
}

interface Floater {
  text: Text;
  life: number;
}

interface Progress {
  v: 1;
  skin: string;
}

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private modeTime = 0;
  private board: Board | null = null;
  private daily = false;
  private modeId: ModeId = "classic";
  private rec: RoundRecord | null = null;
  private shareText = "";
  /** The tiles of the current grid in cell order, found by id. */
  private readonly views = new Map<number, TileView>();
  private pops: Pop[] = [];
  private floaters: Floater[] = [];
  private path: number[] = [];
  private typed = "";
  private swiping = false;
  /** True while a new round waits for RunBreaks (an ad may be playing): input is ignored. */
  private busy = false;
  /** modeTime of the last word, or of the round start: the hint appears 6 s after it. */
  private lastActive = 0;
  private swipeMoves = 0;
  private beganRemaining = 0;
  private lastWordAt = 0;
  private gridVersion = 0;
  private hintCache: { version: number; cell: number | null } = { version: -1, cell: null };
  private botCache: { version: number; path: number[] } = { version: -1, path: [] };
  private flash: { text: string; ok: boolean; t: number } | null = null;
  private skin: string;
  private readonly meta: Meta;
  private readonly book: Wordbook;
  private readonly breaks: RunBreaks;
  private readonly music: MusicBed;
  private readonly mute: MuteButton;
  private readonly pauseButton = new PauseButton(T.text);
  private readonly teach: TeachOverlay;
  private readonly end = new EndPanel(theme);
  private readonly shake = new Shake(5, 0.01, 1.8, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
  private readonly particles = new Particles(300);
  /** world is moved sideways to the middle of a wide view; shaker is the layer the screen shake moves. */
  private readonly world = new Container();
  private readonly shaker = new Container();
  private readonly tilesLayer = new Container();
  private readonly tilesMask = new Graphics();
  private readonly lineGfx = new Graphics();
  private readonly barGfx = new Graphics();
  private readonly barText = new Text({ text: "", style: displayStyle(theme, 48, { align: "center" }) });
  private readonly hud = new Container();
  private readonly modeText = new Text({ text: "", style: displayStyle(theme, 40, { fill: T.accent }) });
  private readonly timeText = new Text({ text: "", style: displayStyle(theme, 80, { stroke: { color: T.bg, width: 0 } }) });
  private readonly scoreText = new Text({ text: "", style: displayStyle(theme, 56, { fill: T.primary }) });
  private readonly chainText = new Text({ text: "", style: bodyStyle(theme, S.body, { fill: T.textMuted }) });
  private readonly listText = new Text({ text: "", style: bodyStyle(theme, S.body, { lineHeight: 44 }) });
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly panel = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, S.title, { fill: T.primary, stroke: { color: T.ink, width: theme.shape.outline + 3 } }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 42, wordWrap: true, wordWrapWidth: 1040 }) });
  private readonly metaText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, align: "center", lineHeight: 36 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 300);
  private readonly dailyButton = new Button(theme, "Daily board", "secondary", 300);
  private readonly longButton = new Button(theme, "Long Words", "secondary", 300);
  private readonly bookButton = new Button(theme, "Wordbook", "secondary", 300);
  private readonly skinButton = new Button(theme, "Skin", "secondary", 300);
  private readonly retryButton = new Button(theme, "Play again", "primary", 300);
  private readonly shareButton = new Button(theme, "Copy result", "secondary", 300);
  private readonly homeButton = new Button(theme, "Home", "secondary", 300);
  private readonly backButton = new Button(theme, "Back", "primary", 300);
  private readonly allButtons = [this.playButton, this.dailyButton, this.longButton, this.bookButton, this.skinButton, this.retryButton, this.shareButton, this.homeButton, this.backButton];
  /** The pause menu covers the whole view, so it is rebuilt when the view width changes. */
  private pauseMenu = new PauseMenu(theme);
  private pauseMenuW = 1280;
  private xOff = 0;
  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    private readonly words: WordList,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "letterfall");
    this.teach = new TeachOverlay(game.storage, "first-word", { color: T.text, textColor: T.onPrimary, panelColor: T.ink });
    this.meta = createMeta(game.storage);
    this.book = new Wordbook(game.storage);
    // Ads only through RunBreaks: one break per 3 finished rounds, never before round 3 (design doc 2.4).
    this.breaks = new RunBreaks(portal, 3);
    this.skin = this.loadSkin();
    this.buildHud();
    this.shaker.addChild(this.tilesLayer, this.lineGfx, this.particles.root, this.hud, this.overlay);
    this.world.addChild(this.shaker);
    // Mute is the last child, so it is visible and tappable on every screen.
    // Soft toy scenery: two shelves of fat blocks on the table behind the grid, drawn once.
    this.root.addChild(drawToyScenery(new Graphics(), theme, -300, 1580, 720, 420, 8821), this.world, this.pauseButton.root, this.pauseMenu.root, this.mute.root);
    if (import.meta.env.DEV) (window as unknown as { __letterfall: () => Board | null }).__letterfall = () => this.board;
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
    this.playButton.setText("Play");
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  override resize(): void {
    const vw = this.game.viewWidth;
    this.xOff = (vw - 1280) / 2;
    this.world.position.x = this.xOff;
    this.mute.place(vw - 104, 12);
    this.pauseButton.place(vw - 204, 12);
    this.placePauseMenu();
  }

  private placePauseMenu(): void {
    const vw = this.game.viewWidth;
    if (vw === this.pauseMenuW) return;
    const old = this.pauseMenu;
    const wasOpen = old.visible;
    const at = this.root.getChildIndex(old.root);
    this.pauseMenu = new PauseMenu(theme, { w: vw, h: 720 });
    this.pauseMenuW = vw;
    if (wasOpen) this.pauseMenu.show(this.pauseSubtitle());
    this.root.removeChild(old.root);
    this.root.addChildAt(this.pauseMenu.root, at);
  }

  private pauseSubtitle(): string {
    return this.daily ? "Daily board" : MODES[this.modeId].title;
  }

  // --- saves -----------------------------------------------------------------------------------------------------

  private loadSkin(): string {
    const raw = this.game.storage.get<unknown>("progress", null) as Partial<Progress> | null;
    const id = raw && raw.v === 1 && typeof raw.skin === "string" ? raw.skin : "skin-paper";
    return SKINS.some((s) => s.id === id) && this.meta.has(id) ? id : "skin-paper";
  }

  private saveSkin(): void {
    this.game.storage.set("progress", { v: 1, skin: this.skin } satisfies Progress);
  }

  private unlockedSkins(): string[] {
    return SKINS.filter((s) => this.meta.has(s.id)).map((s) => s.id);
  }

  private skinName(): string {
    return SKINS.find((s) => s.id === this.skin)?.name ?? "Paper";
  }

  // --- update ----------------------------------------------------------------------------------------------------

  update(dt: number): void {
    this.modeTime += dt;
    const input = this.game.input;
    if (this.game.blocked && this.mode === "playing") this.pause();

    const ps = this.game.toDesign(input.pointer.x, input.pointer.y);
    const p = { x: ps.x - this.xOff, y: ps.y };
    let press = input.pointerPressed;
    if (press && this.teach.skipContains(p)) {
      this.teach.skip();
      press = false;
    } else if (press && this.mute.contains(ps)) {
      this.mute.toggle();
      press = false;
    }
    const confirm = input.wasPressed("Space") || input.wasPressed("Enter");

    if (this.busy) {
      this.updateEffects(dt);
      return;
    }
    switch (this.mode) {
      case "title":
        if (press) this.titleTap(p);
        else if (confirm) void this.start(false, "classic");
        break;
      case "playing":
        this.updatePlaying(dt, p, ps, press);
        break;
      case "over":
        if (this.modeTime > 0.6 && press) {
          if (this.retryButton.contains(p)) void this.start(this.daily, this.modeId);
          else if (this.homeButton.contains(p)) this.toTitle();
          else if (this.daily && this.shareButton.contains(p)) this.copyShare();
        } else if (this.modeTime > 0.6 && confirm) void this.start(this.daily, this.modeId);
        break;
      case "book":
        if ((press && this.backButton.contains(p)) || input.wasPressed("Escape") || confirm) this.toTitle();
        break;
      case "paused":
        // Resume and Home are the only buttons. A stray tap does nothing; P, Esc, Space and Enter still resume.
        if (input.wasPressed("Escape") || input.wasPressed("KeyP") || confirm) this.resume();
        else if (press) {
          const choice = this.pauseMenu.tapAt(ps);
          if (choice === "resume") this.resume();
          else if (choice === "home") this.goHome();
        }
        break;
    }

    // Music only during a round, and not while an ad has the game blocked.
    this.music.update(this.mode === "playing" && !this.game.blocked);
    this.updateEffects(dt);
    const showTeach = this.mode === "playing" && !this.game.blocked && this.teach.active;
    this.teach.root.visible = showTeach;
    if (showTeach) this.teach.update(dt);
  }

  private updatePlaying(dt: number, p: { x: number; y: number }, ps: { x: number; y: number }, press: boolean): void {
    const board = this.board;
    if (!board) return;
    const input = this.game.input;
    if (input.wasPressed("Escape") || (input.wasPressed("KeyP") && this.path.length === 0)) {
      this.pause();
      return;
    }
    if (press && this.pauseButton.contains(ps)) {
      this.pause();
      return;
    }

    advance(board, dt);
    // The clock ran out: a swipe begun before 0 s may finish within the grace time, otherwise the round ends.
    if (board.over || (expired(board) && !this.swiping && this.path.length === 0)) {
      this.finishRound();
      return;
    }
    if (expired(board) && !this.swiping) {
      // A path left in tap mode when time ran out is dropped.
      this.clearPath();
    }

    if (press) this.pressAt(p);
    else if (this.swiping && input.held) this.dragTo(p);
    if (this.swiping && !input.held) this.releaseSwipe();
    if (input.released && this.swiping) this.releaseSwipe();
    this.typing();
    this.updateHud();
  }

  // --- input: swipe, tap, typing -------------------------------------------------------------------------------

  /** The cell under a point in grid space, within the forgiving hit circle, or -1. */
  private cellAt(p: { x: number; y: number }): number {
    const gx = p.x - GRID_X;
    const gy = p.y - GRID_Y;
    if (gx < 0 || gy < 0 || gx >= COLS * CELL || gy >= ROWS * CELL) return -1;
    const col = Math.floor(gx / CELL);
    const row = Math.floor(gy / CELL);
    const dx = gx - (col + 0.5) * CELL;
    const dy = gy - (row + 0.5) * CELL;
    return dx * dx + dy * dy <= HIT * HIT ? row * COLS + col : -1;
  }

  private pressAt(p: { x: number; y: number }): void {
    const board = this.board!;
    this.typed = "";
    // The word bar clears a tap-mode path.
    if (this.path.length > 0 && p.x >= BAR.x && p.x <= BAR.x + BAR.w && p.y >= BAR.y && p.y <= BAR.y + BAR.h) {
      this.clearPath();
      return;
    }
    const cell = this.cellAt(p);
    if (cell < 0) return;
    if (this.path.length === 0) {
      this.beginSwipe(cell);
      return;
    }
    // Tap mode: tap the last tile again to submit; tap a touching tile to add it; tap the one before to step back.
    const last = this.path[this.path.length - 1]!;
    if (cell === last) {
      this.commit(this.path.length >= board.mode.minLen);
    } else if (this.path.length > 1 && cell === this.path[this.path.length - 2]) {
      this.path.pop();
      this.audio.play("click", { pitch: 0.6, volume: 0.4 });
      this.refreshSelection();
    } else if (!this.path.includes(cell) && touching(last, cell)) {
      this.path.push(cell);
      this.noteFor(this.path.length);
      this.refreshSelection();
    } else {
      this.clearPath();
      this.beginSwipe(cell);
    }
  }

  private beginSwipe(cell: number): void {
    this.swiping = true;
    this.swipeMoves = 0;
    this.beganRemaining = this.board!.remaining;
    this.path = [cell];
    this.noteFor(1);
    this.refreshSelection();
  }

  private dragTo(p: { x: number; y: number }): void {
    const cell = this.cellAt(p);
    if (cell < 0 || this.path.length === 0) return;
    const last = this.path[this.path.length - 1]!;
    if (cell === last) return;
    if (this.path.length > 1 && cell === this.path[this.path.length - 2]) {
      this.path.pop();
      this.swipeMoves++;
      this.audio.play("click", { pitch: 0.6, volume: 0.4 });
      this.refreshSelection();
    } else if (!this.path.includes(cell) && touching(last, cell)) {
      this.path.push(cell);
      this.swipeMoves++;
      this.noteFor(this.path.length);
      this.refreshSelection();
    }
  }

  private releaseSwipe(): void {
    this.swiping = false;
    // A single tile pressed and let go starts tap mode; a drag submits.
    if (this.swipeMoves > 0) this.commit(this.path.length >= this.board!.mode.minLen);
  }

  /** Typing mode: letters pick a path that spells what is typed; Enter submits; Backspace removes the last letter. */
  private typing(): void {
    const input = this.game.input;
    const board = this.board;
    if (!board || this.swiping) return;
    const cells = board.grid.map((t) => t.ch);
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCharCode(97 + i);
      if (!input.wasPressed(`Key${ch.toUpperCase()}`)) continue;
      const text = this.typed + ch;
      const found = findPath(cells, text);
      if (found) {
        this.typed = text;
        this.path = found;
        this.noteFor(found.length);
        this.refreshSelection();
      }
    }
    if (input.wasPressed("Backspace")) {
      this.typed = this.typed.slice(0, -1);
      this.path = this.typed ? (findPath(cells, this.typed) ?? []) : [];
      this.refreshSelection();
    }
    if (input.wasPressed("Enter") && this.path.length > 0) this.commit(this.path.length >= board.mode.minLen);
  }

  private noteFor(len: number): void {
    const step = LADDER[Math.min(len - 1, LADDER.length - 1)]!;
    this.audio.play("click", { pitch: 2 ** (step / 12), volume: 0.5 });
  }

  private clearPath(): void {
    this.path = [];
    this.typed = "";
    this.swiping = false;
    this.refreshSelection();
  }

  // --- scoring -----------------------------------------------------------------------------------------------------

  /** Submit the current path. A path that is too short is cancelled without any penalty. */
  private commit(long: boolean): void {
    const board = this.board!;
    const path = this.path;
    const began = this.beganRemaining || board.remaining;
    this.clearPath();
    if (path.length === 0) return;
    if (!long) return;
    const word = wordOf(board, path);
    const from = path.map((i) => this.centreOf(i));
    const r = submit(board, path, this.swipeBegan(began));
    if (r.ok) this.onWord(r, from);
    else this.onReject(r, word);
  }

  private swipeBegan(began: number): number {
    return began;
  }

  private onWord(r: Extract<SubmitResult, { ok: true }>, from: { x: number; y: number }[]): void {
    const board = this.board!;
    this.teach.complete();
    this.lastWordAt = board.elapsed;
    this.lastActive = this.modeTime;
    this.audio.play(r.word.length >= 7 ? "win" : "coin", { volume: 0.7 });
    if (r.word.length >= 7) this.shake.add(0.5);
    const look = skinLook(this.skin);
    for (const c of from) this.particles.burst(c.x, c.y, { count: 6, colors: [num(look.fill), num(look.edge), num(T.primary)], speed: [90, 280], gravity: 900, size: [3, 6], life: [0.3, 0.6] });
    const mid = from[Math.floor(from.length / 2)]!;
    this.floater(`+${r.points}${r.gold ? " x2" : ""}${r.bonusSeconds > 0 ? `  +${r.bonusSeconds}s` : ""}`, mid.x, mid.y, r.gold ? T.accent : T.primary);
    this.flash = { text: r.word, ok: true, t: 0.5 };
    this.syncTiles(r.redealt);
    this.updateList();
  }

  private onReject(r: Extract<SubmitResult, { ok: false }>, word: string): void {
    if (r.reason === "short" || r.reason === "time") return;
    this.audio.play("hit", { pitch: 0.7, volume: 0.35 });
    this.shake.add(0.2);
    this.flash = { text: r.reason === "dup" ? `${word} (dup)` : word, ok: false, t: 0.45 };
  }

  private floater(text: string, x: number, y: number, colour: string): void {
    const t = new Text({ text, style: displayStyle(theme, 44, { fill: colour, stroke: { color: T.bg, width: 6 } }) });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.shaker.addChild(t);
    this.floaters.push({ text: t, life: 0.9 });
  }

  // --- round flow --------------------------------------------------------------------------------------------------

  private async start(daily: boolean, modeId: ModeId): Promise<void> {
    // RunBreaks decides whether a break is due (and never throws). An ad that ran needs a fresh tap, so the round waits for it.
    if (this.mode === "over") {
      this.busy = true;
      let adRan = false;
      try {
        adRan = await this.breaks.beforeNextRun();
      } finally {
        this.busy = false;
      }
      if (adRan) {
        this.toTitle();
        return;
      }
    }
    this.daily = daily;
    this.modeId = modeId;
    const first = !daily && modeId === "classic" && this.meta.stat("rounds") === 0;
    const seed = first ? TUTORIAL_SEED : seedFor(this.meta, daily);
    this.board = newBoard(this.words, seed, modeId);
    this.mode = "playing";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.hud.visible = true;
    this.pauseButton.root.visible = true;
    this.end.hide();
    this.rec = null;
    this.path = [];
    this.typed = "";
    this.swiping = false;
    this.flash = null;
    this.lastWordAt = 0;
    this.lastActive = 0;
    this.modeText.text = daily ? "Daily board" : MODES[modeId].title;
    this.particles.root.clear();
    this.clearViews();
    this.syncTiles(true);
    this.updateList();
    this.updateHud();
    this.portal.gameplayStart();
    this.startTeach();
  }

  /** The first round of a fresh save shows one swipe through a clear 4-letter word. Does nothing once taught. */
  private startTeach(): void {
    const board = this.board!;
    const found = findWords(board.grid.map((t) => t.ch), board.words, { minLen: 4, maxLen: 4 });
    let best: number[] | null = null;
    for (const path of found.values()) if (!best || (path[0]! % COLS) < (best[0]! % COLS)) best = path;
    if (!best) {
      this.teach.markTaught();
      return;
    }
    const a = this.centreOf(best[0]!);
    const b = this.centreOf(best[best.length - 1]!);
    // The line of text is the HUD's own (see updateHud), not the overlay's caption: the caption sits over the start tile and runs off the grid.
    this.teach.start([{ kind: "drag", from: a, to: b }]);
    this.teach.placeSkip(700, 640);
  }

  private finishRound(): void {
    const board = this.board!;
    finish(board);
    this.clearPath();
    this.portal.gameplayStop();
    this.breaks.runEnded();
    const words = board.found.map((f) => f.word);
    this.rec = recordRound(this.meta, this.book, { score: board.score, words, longest: board.longest }, this.daily);
    this.shareText = this.daily ? this.meta.share({ title: "Letterfall daily", score: board.score, extra: [`Words ${words.length}`, `Longest ${board.longest}`] }) : "";
    this.mode = "over";
    this.modeTime = 0;
    this.hud.visible = true;
    this.pauseButton.root.visible = false;
    this.showOverlay(
      expired(board) ? "Time's up" : "Round over",
      `Score ${board.score}   ·   Words ${words.length}   ·   Longest ${board.longest} ${board.longest === 1 ? "letter" : "letters"}\nNew words in your Wordbook: ${this.rec.newWords}`,
    );
    this.metaText.text = this.rec.lines.slice(0, 4).join("\n");
    this.metaText.position.set(640, 340);
    const next = SKINS.find((s) => !this.meta.has(s.id));
    this.end.show(next ? { label: `Next skin: ${next.name}`, fraction: goalFraction(this.meta.stat(next.stat), next.target) } : null, import.meta.env.VITE_PORTAL === "itch" ? itchLinks("letterfall") : []);
    this.end.place(640, 520);
    if (this.daily) {
      this.retryButton.place(340, 600);
      this.shareButton.place(640, 600);
      this.homeButton.place(940, 600);
    } else {
      this.retryButton.place(490, 600);
      this.homeButton.place(790, 600);
    }
    this.showButtons(this.daily ? [this.retryButton, this.shareButton, this.homeButton] : [this.retryButton, this.homeButton]);
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.daily = false;
    this.board = null;
    this.rec = null;
    this.clearPath();
    this.clearViews();
    this.end.hide();
    this.portal.gameplayStop();
    this.hud.visible = false;
    this.pauseButton.root.visible = false;
    this.showOverlay("Letterfall", "Swipe through touching letters to spell words.\nThe letters you use fall away and new ones drop in.");
    this.metaText.text = titleLine(this.meta);
    this.metaText.position.set(640, 330);
    const long = this.meta.stat("longest") >= 7 || this.meta.stat("rounds") >= 10;
    this.skinButton.setText(`Skin: ${this.skinName()}`);
    if (long) {
      this.playButton.place(340, 470);
      this.dailyButton.place(640, 470);
      this.longButton.place(940, 470);
    } else {
      this.playButton.place(490, 470);
      this.dailyButton.place(790, 470);
    }
    this.bookButton.place(490, 575);
    this.skinButton.place(790, 575);
    this.showButtons(long ? [this.playButton, this.dailyButton, this.longButton, this.bookButton, this.skinButton] : [this.playButton, this.dailyButton, this.bookButton, this.skinButton]);
  }

  private titleTap(p: { x: number; y: number }): void {
    if (this.playButton.contains(p)) void this.start(false, "classic");
    else if (this.dailyButton.contains(p)) void this.start(true, "classic");
    else if (this.longButton.root.visible && this.longButton.contains(p)) void this.start(false, "long");
    else if (this.bookButton.contains(p)) this.showBook();
    else if (this.skinButton.contains(p)) {
      const list = this.unlockedSkins();
      this.skin = list[(list.indexOf(this.skin) + 1) % list.length] ?? "skin-paper";
      this.saveSkin();
      this.skinButton.setText(`Skin: ${this.skinName()}`);
    }
  }

  private showBook(): void {
    this.mode = "book";
    this.modeTime = 0;
    const longest = this.book.longest(8);
    this.showOverlay("Wordbook", `${this.book.size} different ${this.book.size === 1 ? "word" : "words"} found`);
    this.metaText.text = longest.length ? `Longest words:\n${longest.join("   ")}` : "Spell a word to start your Wordbook.";
    this.metaText.position.set(640, 340);
    this.backButton.place(640, 575);
    this.showButtons([this.backButton]);
  }

  private copyShare(): void {
    const text = this.shareText;
    const ok = (): void => {
      this.metaText.text = `${this.metaText.text}\nResult copied`;
    };
    try {
      void navigator.clipboard?.writeText(text).then(ok, () => undefined);
    } catch {
      // No clipboard in a portal iframe: nothing to do.
    }
  }

  private pause(): void {
    // A swipe in progress is cancelled with no penalty.
    this.clearPath();
    this.mode = "paused";
    this.portal.gameplayStop();
    this.pauseMenu.show(this.pauseSubtitle());
  }

  private resume(): void {
    this.mode = "playing";
    this.portal.gameplayStart();
    this.pauseMenu.hide();
  }

  private goHome(): void {
    this.pauseMenu.hide();
    this.toTitle();
  }

  // --- drawing -----------------------------------------------------------------------------------------------------

  private buildHud(): void {
    this.tilesMask.rect(GRID_X - 8, GRID_Y - 8, COLS * CELL + 16, ROWS * CELL + 16).fill(0xffffff);
    this.tilesLayer.mask = this.tilesMask;
    this.world.addChild(this.tilesMask);
    drawPanel(this.barGfx, theme, BAR.x, BAR.y, BAR.w, BAR.h);
    this.barText.anchor.set(0.5);
    this.barText.position.set(BAR.x + BAR.w / 2, BAR.y + BAR.h / 2);
    this.modeText.position.set(GRID_X, 36);
    this.timeText.position.set(680, 70);
    this.scoreText.position.set(680, 168);
    this.chainText.position.set(680, 244);
    this.listText.position.set(680, 296);
    this.hud.addChild(this.barGfx, this.barText, this.modeText, this.timeText, this.scoreText, this.chainText, this.listText, this.teach.root);

    this.overlayDim.rect(-640, 0, 2560, 720).fill({ color: T.overlay, alpha: 0.6 });
    drawPanel(this.panel, theme, 50, 40, 1180, 600);
    this.title.anchor.set(0.5);
    this.title.position.set(640, 125);
    this.body.anchor.set(0.5);
    this.body.position.set(640, 235);
    this.metaText.anchor.set(0.5, 0);
    this.metaText.position.set(640, 330);
    this.overlay.addChild(this.overlayDim, this.panel, this.title, this.body, this.metaText, this.end.root);
    for (const b of this.allButtons) this.overlay.addChild(b.root);
    this.hud.visible = false;
  }

  private showOverlay(title: string, body: string): void {
    this.title.text = themeCase(theme, title);
    this.body.text = body;
    this.overlay.visible = true;
  }

  private showButtons(list: Button[]): void {
    for (const b of this.allButtons) b.root.visible = list.includes(b);
  }

  private updateHud(): void {
    const board = this.board;
    if (!board) return;
    const last = inLastCall(board);
    const secs = Math.max(0, Math.ceil(board.remaining));
    this.timeText.text = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    this.timeText.style.fill = last ? T.danger : T.text;
    this.scoreText.text = `Score ${board.score}`;
    this.chainText.text = last ? `Last call: x${RULES.lastCallMult}` : board.chain > 0 && board.elapsed - this.lastWordAt < RULES.chainWindow ? `Chain x${board.chain + 1}  (+${Math.min(board.chain, RULES.chainMax) * 10}%)` : board.started ? "" : this.teach.active ? "Swipe letters. Lift to score." : "The clock starts at your first word";
    this.chainText.style.fill = last ? T.danger : T.textMuted;
  }

  private updateList(): void {
    const board = this.board;
    if (!board) return;
    this.listText.text = board.found
      .slice(-7)
      .reverse()
      .map((f) => `${f.word.toUpperCase()}   ${f.points}${f.gold ? "  x2" : ""}`)
      .join("\n");
  }

  private centreOf(cell: number): { x: number; y: number } {
    return { x: GRID_X + (cell % COLS) * CELL + CELL / 2, y: GRID_Y + Math.floor(cell / COLS) * CELL + CELL / 2 };
  }

  private clearViews(): void {
    for (const v of this.views.values()) v.c.destroy({ children: true });
    this.views.clear();
    for (const p of this.pops) p.c.destroy({ children: true });
    this.pops = [];
    this.gridVersion++;
  }

  /** Make the tile views match the board grid: removed tiles pop, new tiles fall in from above their column. */
  private syncTiles(all: boolean): void {
    const board = this.board;
    if (!board) return;
    const live = new Set(board.grid.map((t) => t.id));
    for (const [id, v] of this.views) {
      if (!live.has(id)) {
        this.views.delete(id);
        if (all) v.c.destroy({ children: true });
        else this.pops.push({ c: v.c, t: 0 });
      }
    }
    const fresh = new Array<number>(COLS).fill(0);
    for (const t of board.grid) if (!this.views.has(t.id)) fresh[board.grid.indexOf(t) % COLS]!++;
    board.grid.forEach((t, i) => {
      let v = this.views.get(t.id);
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      if (!v) {
        v = this.makeTile(t.id, t.ch, t.gold);
        // New tiles enter above the grid, as far above as there are new tiles in the column.
        v.c.position.set(GRID_X + col * CELL + CELL / 2, GRID_Y + (row - fresh[col]!) * CELL + CELL / 2);
        this.views.set(t.id, v);
        this.tilesLayer.addChild(v.c);
      }
      v.tx = GRID_X + col * CELL + CELL / 2;
      v.ty = GRID_Y + row * CELL + CELL / 2;
    });
    this.gridVersion++;
    this.refreshSelection();
  }

  private makeTile(id: number, ch: string, gold: boolean): TileView {
    const c = new Container();
    const face = new Graphics();
    const txt = new Text({ text: ch.toUpperCase(), style: displayStyle(theme, 56, { fill: T.text }) });
    txt.anchor.set(0.5);
    c.addChild(face, txt);
    return { id, c, face, txt, gold, tx: 0, ty: 0, key: "" };
  }

  private drawTile(v: TileView, selected: boolean, hinted: boolean): void {
    const key = `${selected ? 1 : 0}${hinted ? 1 : 0}${this.skin}`;
    if (v.key === key) return;
    v.key = key;
    const look = skinLook(this.skin);
    const gold = v.gold;
    const lift = selected ? -6 : 0;
    const fill = selected ? T.primary : gold ? mix(theme.materials.gold!, T.onPrimary, 0.35) : look.fill;
    const edge = selected ? darken(T.primary, 0.3) : gold ? darken(theme.materials.gold!, 0.1) : look.edge;
    const r = objectRadius(theme, TILE, TILE);
    const g = v.face.clear();
    g.roundRect(-TILE / 2, -TILE / 2 + 6 + lift, TILE, TILE, r).fill(edge);
    g.roundRect(-TILE / 2, -TILE / 2 + lift, TILE, TILE, r).fill(fill);
    // Soft toy gloss: a short bright bar near the top left of the face.
    g.roundRect(-TILE / 2 + 14, -TILE / 2 + 9 + lift, TILE * 0.46, 11, 5.5).fill({ color: lightColour(theme), alpha: 0.4 });
    if (theme.shape.outline > 0) g.roundRect(-TILE / 2, -TILE / 2 + lift, TILE, TILE, r).stroke({ color: outlineColour(theme, fill), width: theme.shape.outline });
    if (hinted && !selected) g.roundRect(-TILE / 2 - 4, -TILE / 2 - 4, TILE + 8, TILE + 8, r + 4).stroke({ color: T.accent, width: 5 });
    if (gold) {
      // A star in the corner, so gold is never colour alone.
      const cx = TILE / 2 - 20;
      const cy = -TILE / 2 + 20 + lift;
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? 12 : 5;
        pts.push(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      g.poly(pts).fill(T.ink);
    }
    v.txt.style.fill = selected ? T.onPrimary : gold ? T.ink : look.text;
    v.txt.position.set(0, lift);
  }

  /** Redraw the selected tiles, the line through them and the word bar. */
  private refreshSelection(): void {
    const board = this.board;
    const sel = new Set(this.path.map((i) => board?.grid[i]?.id));
    const hint = this.hintCell();
    for (const [id, v] of this.views) {
      const cell = board ? board.grid.findIndex((t) => t.id === id) : -1;
      this.drawTile(v, sel.has(id), cell >= 0 && cell === hint);
    }
    const g = this.lineGfx.clear();
    if (this.path.length > 1) {
      const pts = this.path.map((i) => this.centreOf(i));
      g.moveTo(pts[0]!.x, pts[0]!.y);
      for (const q of pts.slice(1)) g.lineTo(q.x, q.y);
      g.stroke({ color: T.primary, alpha: 0.55, width: 14, cap: "round", join: "round" });
    }
    this.drawBar();
  }

  private drawBar(): void {
    const board = this.board;
    if (this.flash && this.flash.t > 0) {
      this.barText.text = this.flash.text.toUpperCase();
      this.barText.style.fill = this.flash.ok ? T.positive : T.danger;
    } else {
      this.barText.text = board && this.path.length ? wordOf(board, this.path).toUpperCase() : "";
      this.barText.style.fill = T.text;
    }
  }

  /** After 6 s with no word, one tile that starts a valid word pulses (design doc 1.1). */
  private hintCell(): number | null {
    return this.hintCache.version === this.gridVersion ? this.hintCache.cell : null;
  }

  private computeHint(): number | null {
    const board = this.board;
    if (!board) return null;
    if (this.hintCache.version !== this.gridVersion) {
      const first = [...findWords(board.grid.map((t) => t.ch), board.words, { firstOnly: true, minLen: board.mode.minLen }).values()][0];
      this.hintCache = { version: this.gridVersion, cell: first ? first[0]! : null };
    }
    return this.hintCache.cell;
  }

  private updateEffects(dt: number): void {
    this.shake.update(dt);
    this.shake.apply(this.shaker);
    this.particles.update(dt);
    for (const v of this.views.values()) {
      v.c.x = v.tx;
      if (v.c.y < v.ty) v.c.y = Math.min(v.ty, v.c.y + FALL * dt);
      else v.c.y = v.ty;
    }
    this.pops = this.pops.filter((p) => {
      p.t += dt;
      const k = Math.max(0, 1 - p.t / POP);
      p.c.scale.set(k);
      if (p.t >= POP) {
        p.c.destroy({ children: true });
        return false;
      }
      return true;
    });
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt;
      f.text.y -= 60 * dt;
      f.text.alpha = Math.max(0, f.life / 0.9);
      if (f.life <= 0) {
        f.text.destroy();
        return false;
      }
      return true;
    });
    if (this.flash && this.flash.t > 0) {
      this.flash.t -= dt;
      if (this.flash.t <= 0) this.drawBar();
    }
    // The hint pulses a tile when nothing has been spelled for a while.
    const board = this.board;
    if (this.mode === "playing" && board && this.path.length === 0 && this.modeTime - this.lastActive > HINT_AFTER) {
      const before = this.hintCache.version === this.gridVersion;
      this.computeHint();
      if (!before) this.refreshSelection();
    }
  }

  // --- test and bot hooks ------------------------------------------------------------------------------------------

  /** The next press a bot would make (design pixels): taps through the best word tile by tile, then taps the last tile to submit. */
  override autoplayStep(): AutoplayStep | null {
    const at = (x: number, y: number): AutoplayStep => ({ x: x + this.xOff, y });
    const btn = (b: Button): AutoplayStep => {
      const r = b.bounds;
      return at(r.x + r.w / 2, r.y + r.h / 2);
    };
    if (this.mode === "title") return btn(this.playButton);
    if (this.mode === "over") return btn(this.retryButton);
    if (this.mode === "book") return btn(this.backButton);
    if (this.mode === "paused") return null;
    const board = this.board;
    if (this.mode !== "playing" || !board) return null;
    if (this.botCache.version !== this.gridVersion) {
      this.botCache = { version: this.gridVersion, path: chooseMove(board, "best")?.path ?? [] };
    }
    const target = this.botCache.path;
    if (target.length === 0) return null;
    const cur = this.path;
    const prefix = cur.length <= target.length && cur.every((c, i) => c === target[i]);
    if (!prefix) return at(BAR.x + BAR.w / 2, BAR.y + BAR.h / 2);
    if (cur.length === target.length) {
      const c = this.centreOf(target[target.length - 1]!);
      return at(c.x, c.y);
    }
    const c = this.centreOf(target[cur.length]!);
    return at(c.x, c.y);
  }

  /** Games that hit-test by hand report their live tap areas for the layout checks. */
  override tapTargets(): { x: number; y: number; w: number; h: number; label?: string }[] {
    const out: { x: number; y: number; w: number; h: number; label?: string }[] = [];
    if (this.mode === "playing") {
      for (let i = 0; i < COLS * ROWS; i++) {
        const c = this.centreOf(i);
        out.push({ x: c.x - HIT + this.xOff, y: c.y - HIT, w: HIT * 2, h: HIT * 2, label: "tile" });
      }
    }
    return out;
  }
}

/** Sound names this scene plays, kept so a rename in core fails the typecheck here. */
export const SOUND_USED: readonly SoundName[] = ["click", "coin", "win", "hit"];
