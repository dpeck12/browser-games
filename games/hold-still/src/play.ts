import { Button, MusicPlayer, MuteButton, Particles, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, drawHalftone, drawHardShadowCircle, drawHardShadowRect, drawPanel, gameAudioHost, themeCase, type Game, type GameAudio, type Meta, type TapTarget } from "@bg/core";
import { MoveStopWatch, shouldTeach } from "./teach-watch";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { META, buy, nextPrice, normalise, recordRun, type MetaId, type Progress } from "./meta";
import { createReturnMeta, dailySeed, isReturning, recordReturnRun, shopLevels, titleLine } from "./return-loop";
import { BOSS_HP, DURATION, H, PLAYER_R, STEP, UPGRADES, W, choose, newRun, novaRadius, runCoins, step, xpNeeded, type State, type UpgradeId } from "./sim/arena";
import { PLAYERS, type Player } from "./sim/bots";
import { ENEMY } from "./enemies";
import { SFX } from "./sfx";
import { theme } from "./theme";

const T = theme.colors;
const S = theme.scale;
const M = theme.materials;
/** Pixi particles take 0xRRGGBB numbers. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);

/**
 * title     Play and Shop
 * shop      spend coins on permanent upgrades
 * playing   steer with one thumb; stand still to shoot
 * paused    run frozen (window blur, tab hidden): the shared pause menu with Resume and Home; also the "Ready?" gate after an ad, where a tap starts
 * levelup   pick 1 of 3 upgrades (the sim is paused)
 * over      run summary
 */
type Mode = "title" | "shop" | "playing" | "paused" | "levelup" | "over" | "busy";

const STICK = 70;
const CARD_W = 330;
const CARD_H = 300;

export class PlayScene extends Scene {
  private mode: Mode = "title";
  private time = 0;
  private modeTime = 0;
  private sdkReady = false;
  private progress: Progress;
  private run: State;
  private acc = 0;
  private anchor: { x: number; y: number } | null = null;
  private stick = { x: 0, y: 0 };
  private bot: Player | null = null;
  private shotCount = 0;
  private lastCoins = 0;
  private tapConsumed = false;
  private hurtFlash = 0;
  /** Return loop (#250): daily run, streak, daily coin bonus and achievements. Shown only once a run has finished. */
  private readonly rmeta: Meta;
  /** True while the run (and its Play again) is the daily run: the date seed, the result goes on the daily. */
  private daily = false;

  private readonly mute: MuteButton;
  private readonly teach: TeachOverlay;
  private readonly teachWatch = new MoveStopWatch();
  private readonly music: MusicPlayer;
  private readonly breaks: RunBreaks;
  private readonly shake = new Shake(12, 0, 2.5);
  private readonly particles = new Particles(300);
  private readonly world = new Container();
  private readonly g = new Graphics();
  /** Static poster ground (halftone and the arena slab), redrawn only when the view width changes. */
  private readonly ground = new Graphics();
  private readonly hud = new Container();
  private readonly hudG = new Graphics();
  private readonly timerText = new Text({ text: "", style: displayStyle(theme, 44, { stroke: { color: T.ink, width: 5 } }) });
  private readonly bannerText = new Text({ text: themeCase(theme, "A big one is coming"), style: displayStyle(theme, 52, { fill: T.danger, stroke: { color: T.ink, width: 6 } }) });
  /** Seconds the boss warning stays on screen. */
  private bannerTime = 0;
  private readonly stillText = new Text({ text: "", style: bodyStyle(theme, S.caption, { fill: T.textMuted, stroke: { color: T.ink, width: 4 } }) });
  private readonly pauseLayer = new Container();
  /** The shared pause menu (Resume and Home). Rebuilt in `layout` when the view width changes. */
  private pauseMenu = new PauseMenu(theme, { w: 1280, h: H });
  private pauseMenuW = 1280;
  private pauseSubtitle = "";
  /** "menu" while the Resume/Home menu is up; "ready" for the tap-to-play gate after an ad. */
  private pauseKind: "menu" | "ready" = "menu";
  private readonly pauseG = new Graphics();
  private readonly pauseTitle = new Text({ text: "Paused", style: displayStyle(theme, S.heading, { fill: T.accent, stroke: { color: T.ink, width: 6 } }) });
  private readonly pauseHint = new Text({ text: "Tap to resume", style: bodyStyle(theme, S.body, { align: "center", stroke: { color: T.ink, width: 4 } }) });
  private readonly onBlur = (): void => this.pauseRun();
  private readonly onVisibility = (): void => {
    if (document.hidden) this.pauseRun();
  };
  private readonly overlay = new Container();
  private readonly overlayDim = new Graphics();
  private readonly cards = new Container();
  private readonly cardG = new Graphics();
  private readonly cardTexts: Text[] = [];
  private readonly title = new Text({ text: "", style: displayStyle(theme, S.title, { fill: T.onPrimary }) });
  private readonly body = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "center", lineHeight: 42 }) });
  private readonly playButton = new Button(theme, "Loading…", "primary", 340);
  private readonly shopButton = new Button(theme, "Upgrades", "secondary", 340);
  private readonly dailyButton = new Button(theme, "Daily run", "secondary", 340);
  private readonly againButton = new Button(theme, "Play again", "primary", 300);
  private readonly menuButton = new Button(theme, "Menu", "secondary", 300);
  private readonly backButton = new Button(theme, "Back", "secondary", 240);
  private readonly shopRows: Array<{ id: MetaId; button: Button; text: Text }> = [];
  private readonly coinText = new Text({ text: "", style: displayStyle(theme, S.button, { fill: T.primary }) });
  private readonly legal = new Text({
    text: "Terms & Privacy: Hold Still saves your upgrades in this browser. No personal information is collected.",
    style: bodyStyle(theme, S.legal, { fill: T.textMuted, align: "center", wordWrap: true, wordWrapWidth: 1180, lineHeight: 36 }),
  });

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.teach = new TeachOverlay(game.storage, "first-run", { color: T.text, textColor: T.text, panelColor: T.surface, fontFamily: displayFamily(theme) });
    this.music = new MusicPlayer(gameAudioHost(audio));
    this.breaks = new RunBreaks(portal);
    this.progress = normalise(game.storage.get<Partial<Progress> | null>("progress", null));
    this.rmeta = createReturnMeta(game.storage);
    this.run = newRun(this.seed(), this.progress.levels);
    this.build();
  }

  override enter(): void {
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.toTitle();
  }

  override exit(): void {
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /**
   * Freeze a run in progress (window blur, tab hidden, or a fresh run after an ad). Never resumes by itself: the
   * pause screen stays until a deliberate tap. The level-up cards already freeze the sim, so that mode is left alone.
   */
  private pauseRun(title = "Paused", hint = "Tap to resume"): void {
    if (this.mode !== "playing") return;
    this.mode = "paused";
    this.modeTime = 0;
    this.anchor = null;
    this.acc = 0;
    this.portal.gameplayStop();
    this.music.stop(0.3);
    if (title === "Paused") {
      this.pauseKind = "menu";
      this.pauseSubtitle = `${Math.floor(this.run.t)} s into the run`;
      this.pauseMenu.show(this.pauseSubtitle);
    } else {
      this.pauseKind = "ready";
      this.pauseTitle.text = title;
      this.pauseHint.text = hint;
      this.pauseLayer.visible = true;
    }
    this.layout();
  }

  /** Pause menu, Home: abandon this run and go back to the title screen. */
  private goHome(): void {
    this.toTitle();
  }

  private resumeRun(): void {
    this.mode = "playing";
    this.modeTime = 0;
    this.anchor = null;
    this.acc = 0;
    this.pauseLayer.visible = false;
    this.pauseMenu.hide();
    this.portal.gameplayStart();
    this.music.play("holdStill", { energy: 0.35 + 0.6 * Math.min(1, this.run.t / DURATION) });
  }

  markReady(): void {
    this.progress = normalise(this.game.storage.get<Partial<Progress> | null>("progress", null));
    this.sdkReady = true;
    this.playButton.setText("Play");
    if (this.mode === "title") this.refreshTitle();
  }

  /** Dev only: the "kiter" bot steers and picks upgrades, so a whole run can be watched. */
  enableBot(): void {
    this.bot = PLAYERS.kiter!();
  }

  override tapTargets(): TapTarget[] {
    if (this.mode === "levelup") return this.run.choices.map((_, i) => ({ ...this.cardRect(i), label: "upgrade" }));
    return [];
  }

  // --- frame ---------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    this.modeTime += dt;
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);

    this.tapConsumed = false;
    if (input.pointerPressed && this.mute.contains(p)) {
      this.mute.toggle();
      this.tapConsumed = true;
    }
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // Skip is a button press: it never also starts the stick or any other action.
    if (input.pointerPressed && this.mode === "playing" && this.teach.skipContains(p)) {
      this.teach.skip();
      this.tapConsumed = true;
    }
    const tap = input.pressed && !this.tapConsumed;

    switch (this.mode) {
      case "title":
        if (tap && this.sdkReady && this.playButton.contains(p)) {
          this.daily = false;
          this.play();
        } else if (tap && this.sdkReady && this.dailyButton.root.visible && this.dailyButton.contains(p)) {
          this.daily = true;
          this.play();
        } else if (tap && this.shopButton.contains(p)) this.toShop();
        break;

      case "shop":
        if (tap && this.backButton.contains(p)) this.toTitle();
        else if (tap) {
          for (const r of this.shopRows) {
            if (r.button.contains(p) && buy(this.progress, r.id)) {
              this.save();
              this.audio.play("coin");
              this.refreshShop();
            }
          }
        }
        break;

      case "playing":
        // P or Esc pauses on purpose (before, only a blur or a hidden tab did, so a desktop player had no pause).
        if (this.game.blocked || input.wasPressed("Escape") || input.wasPressed("KeyP")) this.pauseRun();
        else this.updatePlaying(dt, p, tap);
        break;

      case "paused":
        // A fresh press only (not a drag that was already down), never within 0.3 s of pausing, never while hidden.
        if (this.game.blocked || document.hidden || this.modeTime <= 0.3) break;
        if (this.pauseKind === "ready") {
          if (input.pointerPressed && !this.tapConsumed) this.resumeRun();
        } else if (input.wasPressed("Escape") || input.wasPressed("KeyP")) {
          this.resumeRun();
        } else if (input.pointerPressed && !this.tapConsumed) {
          const choice = this.pauseMenu.tapAt(p);
          if (choice === "resume") this.resumeRun();
          else if (choice === "home") this.goHome();
        }
        break;

      case "levelup":
        if (this.bot) {
          // Dev bot: waits a moment so the cards can be looked at.
          if (this.modeTime > 0.8) {
            choose(this.run, this.run.choices[0]!);
            this.afterChoice();
          }
        } else if (tap && this.modeTime > 0.25) {
          const i = this.run.choices.findIndex((_, k) => this.inRect(p, this.cardRect(k)));
          if (i >= 0) {
            choose(this.run, this.run.choices[i]!);
            this.audio.play(SFX.pick);
            this.afterChoice();
          }
        }
        break;

      case "over":
        if (tap && this.modeTime > 0.7) {
          if (this.againButton.contains(p)) void this.playAgain();
          else if (this.menuButton.contains(p)) this.toTitle();
        }
        break;
    }

    // The ghost hand shows only while the run is really playing: not paused, not over the level-up cards, not during an ad.
    this.teach.root.visible = this.teach.active && this.mode === "playing" && !this.game.blocked;
    if (this.teach.root.visible) this.teach.update(dt);

    this.shake.update(dt);
    this.shake.apply(this.world);
    this.particles.update(dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.bannerTime = Math.max(0, this.bannerTime - dt);
    this.bannerText.visible = this.bannerTime > 0 && this.hud.visible;
    this.bannerText.alpha = Math.min(1, this.bannerTime * 2) * (0.75 + 0.25 * Math.sin(this.time * 14));
    this.draw();
  }

  override resize(): void {
    this.layout();
  }

  private updatePlaying(dt: number, p: { x: number; y: number }, tap: boolean): void {
    const input = this.game.input;
    // Virtual stick: touch anywhere, drag to steer, let go to stand still. Keys work too.
    if (tap) this.anchor = { x: p.x, y: p.y };
    if (!input.held) this.anchor = null;
    let mx = 0;
    let my = 0;
    if (this.anchor) {
      const dx = p.x - this.anchor.x;
      const dy = p.y - this.anchor.y;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        // Drag further than the stick radius and the anchor follows, so the thumb never runs out of room.
        if (len > STICK * 1.6) {
          this.anchor.x += (dx / len) * (len - STICK * 1.6);
          this.anchor.y += (dy / len) * (len - STICK * 1.6);
        }
        mx = dx / STICK;
        my = dy / STICK;
      }
    }
    if (input.isDown("ArrowLeft") || input.isDown("KeyA")) mx -= 1;
    if (input.isDown("ArrowRight") || input.isDown("KeyD")) mx += 1;
    if (input.isDown("ArrowUp") || input.isDown("KeyW")) my -= 1;
    if (input.isDown("ArrowDown") || input.isDown("KeyS")) my += 1;
    if (this.bot) [mx, my] = this.bot(this.run);
    this.stick = { x: mx, y: my };
    // The player moved and then stopped (or let go after a drag): that is the lesson.
    if (this.teach.active && this.teachWatch.update(dt, Math.hypot(mx, my))) this.teach.complete();

    // The music builds over the run (checked twice a second, not every frame).
    if (Math.floor(this.run.t * 2) !== Math.floor((this.run.t - dt) * 2)) this.music.setEnergy(0.35 + 0.6 * Math.min(1, this.run.t / DURATION), 3);
    this.acc = Math.min(this.acc + dt, STEP * 5);
    while (this.acc >= STEP && this.mode === "playing") {
      this.acc -= STEP;
      step(this.run, mx, my);
      this.handleEvents();
      if (this.run.choices.length > 0) {
        this.mode = "levelup";
        this.modeTime = 0;
        this.anchor = null;
        this.showCards();
      }
      if (this.run.over) {
        this.endRun();
        break;
      }
    }
  }

  private handleEvents(): void {
    const s = this.run;
    for (const e of s.events) {
      switch (e) {
        case "shoot":
          if (this.shotCount++ % 3 === 0) this.audio.play(SFX.shoot);
          break;
        case "hurt":
          this.audio.play(SFX.hurt);
          this.music.duck(0.6, 0.2, 0.5);
          this.shake.add(0.5);
          this.hurtFlash = 0.25;
          break;
        case "gem":
          this.audio.play(SFX.gem);
          break;
        case "nova":
          this.audio.play(SFX.nova);
          this.shake.add(0.2);
          break;
        case "levelup":
          this.audio.play(SFX.levelup);
          break;
        case "dead":
          this.audio.play(SFX.dead);
          break;
        case "boss":
          this.audio.play(SFX.boss);
          this.music.duck(0.4, 1.2, 1.5);
          this.shake.add(0.5);
          this.bannerTime = 2.8;
          break;
        case "win":
          this.audio.play(SFX.win);
          break;
      }
    }
    s.events.length = 0;
    // Kill bursts, in the colour of what died. The boss gets a big one.
    const ox = (this.game.viewWidth - W) / 2;
    for (const d of s.deaths) {
      const boss = d.kind === "boss";
      const colour = num(ENEMY[d.kind]);
      this.particles.burst(ox + d.x, d.y, { count: boss ? 50 : 8, colors: [colour, num(T.text)], speed: boss ? [120, 460] : [60, 220], size: boss ? [4, 10] : [2, 5], life: boss ? [0.5, 1.1] : [0.2, 0.5], gravity: 0 });
      if (boss) this.shake.add(0.8);
      else this.audio.play(SFX.kill, { volume: 0.7 });
    }
    s.deaths.length = 0;
  }

  // --- flow ----------------------------------------------------------------

  private seed(): number {
    return this.daily ? dailySeed(this.rmeta) : (Math.random() * 1e9) >>> 0;
  }

  private save(): void {
    this.game.storage.set("progress", this.progress);
  }

  private toTitle(): void {
    this.mode = "title";
    this.modeTime = 0;
    this.daily = false;
    this.portal.gameplayStop();
    this.music.stop(1);
    this.world.visible = false;
    this.hud.visible = false;
    this.cards.visible = false;
    this.pauseLayer.visible = false;
    this.pauseMenu.hide();
    this.overlay.visible = true;
    this.refreshTitle();
  }

  private refreshTitle(): void {
    this.title.text = "Hold Still";
    const best = this.progress.bestTime > 0 ? `Best ${Math.floor(this.progress.bestTime)} s · ${this.progress.bestKills} kills · ${this.progress.wins} wins` : "";
    const returning = isReturning(this.progress);
    this.body.text = ["Drag to move. Let go to stand still.", "You only shoot while standing still.", `Survive ${DURATION} seconds.`, "", best, ...(returning ? [titleLine(this.rmeta)] : [])].join("\n");
    this.coinText.text = `${this.progress.coins} coins`;
    this.show(returning ? [this.playButton, this.dailyButton, this.shopButton] : [this.playButton, this.shopButton], true);
    this.legal.visible = true;
    this.layout();
  }

  private toShop(): void {
    this.mode = "shop";
    this.modeTime = 0;
    this.title.text = "Upgrades";
    this.body.text = "";
    this.show([this.backButton], false);
    this.legal.visible = false;
    for (const r of this.shopRows) {
      r.button.root.visible = true;
      r.text.visible = true;
    }
    this.refreshShop();
    this.layout();
  }

  private refreshShop(): void {
    this.coinText.text = `${this.progress.coins} coins`;
    this.shopRows.forEach((r) => {
      const item = META.find((m) => m.id === r.id)!;
      const lvl = this.progress.levels[r.id];
      const cost = nextPrice(this.progress, r.id);
      r.text.text = `${item.name}  ${"●".repeat(lvl)}${"○".repeat(item.max - lvl)}\n${item.text}`;
      r.button.setText(cost === null ? "Max" : `${cost}`);
    });
  }

  private show(buttons: Button[], showCoins: boolean): void {
    for (const b of [this.playButton, this.dailyButton, this.shopButton, this.againButton, this.menuButton, this.backButton]) b.root.visible = buttons.includes(b);
    for (const r of this.shopRows) {
      r.button.root.visible = false;
      r.text.visible = false;
    }
    this.coinText.visible = showCoins || buttons.includes(this.backButton);
  }

  /** "Play again": every second run a commercial break comes first; after an ad the player taps Play for a fresh start. */
  private async playAgain(): Promise<void> {
    this.mode = "busy";
    // After an ad the new run is set up but frozen on a "Tap to play" screen, so the player does not land on the title.
    if (await this.breaks.beforeNextRun()) {
      this.play();
      this.pauseRun("Ready?", "Tap to play");
    } else this.play();
  }

  private play(): void {
    this.run = newRun(this.seed(), this.progress.levels);
    // Dev only: ?t=88 starts the run at 88 s (to look at the boss without playing for a minute and a half).
    if (import.meta.env.DEV) {
      const t = Number(new URLSearchParams(location.search).get("t"));
      if (t > 0) this.run.t = t;
    }
    this.acc = 0;
    this.anchor = null;
    this.mode = "playing";
    this.modeTime = 0;
    this.overlay.visible = false;
    this.pauseLayer.visible = false;
    this.cards.visible = false;
    this.world.visible = true;
    this.hud.visible = true;
    this.portal.gameplayStart();
    this.music.play("holdStill", { energy: 0.35 });
    // First run of a fresh save only. Anyone who has already finished a run never sees it.
    this.teachWatch.reset();
    if (shouldTeach(this.progress.runs, this.teach.progress.taught) && !this.bot) {
      const vw = this.game.viewWidth;
      this.teach.start([{ kind: "drag", from: { x: vw / 2 - 70, y: 540 }, to: { x: vw / 2 + 70, y: 540 }, label: "Drag to move, stop to shoot" }]);
    } else if (!this.teach.progress.taught) this.teach.markTaught();
  }

  private afterChoice(): void {
    this.cards.visible = false;
    this.mode = "playing";
    this.modeTime = 0;
    this.acc = 0;
    this.anchor = null;
  }

  private endRun(): void {
    this.portal.gameplayStop();
    this.music.stop(1);
    this.breaks.runEnded();
    const s = this.run;
    const coins = runCoins(s);
    this.lastCoins = coins;
    recordRun(this.progress, s.t, s.kills, s.won, coins);
    // Dev bot runs (tests, autoplay) never touch the return loop: the bonus and the daily are for people.
    const rec = this.bot ? { lines: [], bonus: 0 } : recordReturnRun(this.rmeta, { kills: s.kills, won: s.won, daily: this.daily, upgradeLevels: shopLevels(this.progress.levels) });
    this.progress.coins += rec.bonus;
    this.save();
    this.mode = "over";
    this.modeTime = 0;
    this.cards.visible = false;
    this.overlay.visible = true;
    this.title.text = s.won ? "You held on!" : "Overrun";
    this.body.text = [`${Math.floor(s.t)} s of ${DURATION}   ·   ${s.kills} kills   ·   level ${s.level}`, `+${coins} coins`, `Best ${Math.floor(this.progress.bestTime)} s`, ...rec.lines].join("\n");
    this.coinText.text = `${this.progress.coins} coins`;
    this.show([this.againButton, this.menuButton], true);
    this.legal.visible = false;
    this.layout();
  }

  // --- cards ---------------------------------------------------------------

  private cardRect(i: number): { x: number; y: number; w: number; h: number } {
    const n = this.run.choices.length;
    const total = n * CARD_W + (n - 1) * 24;
    return { x: this.game.viewWidth / 2 - total / 2 + i * (CARD_W + 24), y: 230, w: CARD_W, h: CARD_H };
  }

  private inRect(p: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }): boolean {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  private showCards(): void {
    this.cards.visible = true;
    const g = this.cardG.clear();
    g.rect(0, 0, this.game.viewWidth, H).fill({ color: T.overlay, alpha: 0.7 });
    this.run.choices.forEach((id, i) => {
      const r = this.cardRect(i);
      const up = UPGRADES.find((u) => u.id === (id as UpgradeId))!;
      const have = this.run.taken[up.id] ?? 0;
      drawPanel(g, theme, r.x, r.y, r.w, r.h);
      g.roundRect(r.x + 12, r.y + 12, r.w - 24, 8, 4).fill(T.primary);
      const t = this.cardTexts[i]!;
      t.visible = true;
      t.text = `${up.name}\n${up.text}\n\n${have > 0 ? `Level ${have} → ${have + 1}` : "New"}`;
      t.position.set(r.x + r.w / 2, r.y + r.h / 2 + 4);
    });
    for (let i = this.run.choices.length; i < this.cardTexts.length; i++) this.cardTexts[i]!.visible = false;
  }

  // --- layout and drawing --------------------------------------------------

  private build(): void {
    this.world.addChild(this.ground, this.g, this.particles.root);
    this.timerText.anchor.set(0.5, 0);
    this.stillText.anchor.set(0.5, 0);
    this.bannerText.anchor.set(0.5);
    this.bannerText.visible = false;
    this.hud.addChild(this.hudG, this.timerText, this.stillText, this.bannerText, this.teach.root);
    for (let i = 0; i < 3; i++) {
      const t = new Text({ text: "", style: bodyStyle(theme, S.caption, { align: "center", lineHeight: 38, wordWrap: true, wordWrapWidth: 290 }) });
      t.anchor.set(0.5);
      this.cardTexts.push(t);
    }
    this.cards.addChild(this.cardG, ...this.cardTexts);
    this.cards.visible = false;
    this.title.anchor.set(0.5);
    this.body.anchor.set(0.5);
    this.legal.anchor.set(0.5, 1);
    this.coinText.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.title, this.body, this.coinText, this.legal, this.playButton.root, this.dailyButton.root, this.shopButton.root, this.againButton.root, this.menuButton.root, this.backButton.root);
    META.forEach((m) => {
      const button = new Button(theme, "", "primary", 200, 88);
      const text = new Text({ text: "", style: bodyStyle(theme, S.body, { align: "left", lineHeight: 38 }) });
      text.anchor.set(0, 0.5);
      this.shopRows.push({ id: m.id, button, text });
      this.overlay.addChild(button.root, text);
    });
    // Mute is the last child, so it is visible and tappable on every screen.
    this.pauseTitle.anchor.set(0.5);
    this.pauseHint.anchor.set(0.5);
    this.pauseLayer.addChild(this.pauseG, this.pauseTitle, this.pauseHint);
    this.pauseLayer.visible = false;
    this.root.addChild(this.world, this.hud, this.cards, this.pauseLayer, this.pauseMenu.root, this.overlay, this.mute.root);
  }

  private layout(): void {
    const vw = this.game.viewWidth;
    if (vw !== this.pauseMenuW) {
      // The menu is sized when built, so a changed view width needs a new one in the same place.
      const old = this.pauseMenu;
      const was = old.visible;
      this.pauseMenu = new PauseMenu(theme, { w: vw, h: H });
      this.pauseMenuW = vw;
      this.root.addChildAt(this.pauseMenu.root, this.root.getChildIndex(old.root));
      this.root.removeChild(old.root);
      old.root.destroy({ children: true });
      if (was) this.pauseMenu.show(this.pauseSubtitle);
    }
    const od = this.overlayDim.clear().rect(0, 0, vw, H).fill(this.mode === "over" ? { color: T.overlay, alpha: 0.85 } : T.bg);
    // Poster title screen: halftone ground and a flat slab with a hard shadow behind the title.
    if (this.mode !== "over") drawHalftone(od, 0, 0, vw, H, T.secondary, { pitch: 20, maxRadius: 10, heavy: "edges", maxDots: 900 });
    const ty = this.mode === "shop" ? 70 : 130;
    drawHardShadowRect(od, theme, vw / 2 - 300, ty - 62, 600, 124, theme.shape.panel);
    od.roundRect(vw / 2 - 300, ty - 62, 600, 124, theme.shape.panel).fill(T.primary).stroke({ color: T.ink, width: theme.shape.outline });
    this.ground.clear();
    drawHalftone(this.ground, 0, 0, vw, H, T.secondary, { pitch: 20, maxRadius: 10, heavy: "edges", maxDots: 900 });
    const gox = (vw - W) / 2;
    drawHardShadowRect(this.ground, theme, gox + 16, 16, W - 32, H - 32, 14, 12);
    this.ground.roundRect(gox + 16, 16, W - 32, H - 32, 14).fill(T.surface).stroke({ color: T.primary, width: 6 });
    this.title.position.set(vw / 2, this.mode === "shop" ? 70 : 130);
    this.body.position.set(vw / 2, 316);
    this.coinText.position.set(vw / 2, this.mode === "shop" ? 130 : 462);
    this.legal.position.set(vw / 2, 712);
    // Three buttons for a returning player, two for a new one.
    const three = this.dailyButton.root.visible;
    this.playButton.place(three ? vw / 2 - 360 : vw / 2 - 190, 560);
    this.dailyButton.place(vw / 2, 560);
    this.shopButton.place(three ? vw / 2 + 360 : vw / 2 + 190, 560);
    this.againButton.place(vw / 2 - 170, 560);
    this.menuButton.place(vw / 2 + 170, 560);
    this.backButton.place(vw / 2, 640);
    this.shopRows.forEach((r, i) => {
      const y = 215 + i * 100;
      r.text.position.set(vw / 2 - 360, y);
      r.button.place(vw / 2 + 280, y);
    });
    this.pauseG.clear().rect(0, 0, vw, H).fill({ color: T.overlay, alpha: 0.75 });
    this.pauseTitle.position.set(vw / 2, H / 2 - 50);
    this.pauseHint.position.set(vw / 2, H / 2 + 30);
    this.timerText.position.set(vw / 2, 12);
    this.bannerText.position.set(vw / 2, 150);
    this.stillText.position.set(vw / 2, 60);
    this.mute.place(vw - 104, 12);
    // Skip sits bottom-centre, clear of the timer, hearts, boss banner and mute button.
    this.teach.placeSkip(vw / 2 - 75, 612);
  }

  private draw(): void {
    const s = this.run;
    const vw = this.game.viewWidth;
    const g = this.g.clear();
    if (this.world.visible) {
      // The arena is the 1280 x 720 design area, centred when the view is wider.
      const ox = (vw - W) / 2;
      const p = s.player;
      // Nova ring.
      if (s.stats.nova > 0 && s.novaFlash >= 0) {
        const k = s.novaFlash / 0.4;
        g.circle(ox + p.x, p.y, novaRadius(s.stats.nova) * (0.3 + 0.7 * k)).stroke({ color: M.glow!, width: 8 * (1 - k) + 1, alpha: 1 - k });
      }
      for (const gem of s.gems) g.poly([ox + gem.x, gem.y - 8, ox + gem.x + 6, gem.y, ox + gem.x, gem.y + 8, ox + gem.x - 6, gem.y]).fill(M.slime!);
      for (const e of s.enemies) {
        const c = e.hit > 0 ? T.text : ENEMY[e.kind];
        drawHardShadowCircle(g, theme, ox + e.x, e.y, e.r, 6);
        if (e.kind === "boss") {
          // A big pulsing body with a ring and a health bar over it.
          g.circle(ox + e.x, e.y, e.r + 8 + Math.sin(this.time * 6) * 3).stroke({ color: T.danger, width: 4, alpha: 0.7 });
          g.circle(ox + e.x, e.y, e.r).fill(c).stroke({ color: T.text, width: 4 });
          g.circle(ox + e.x - 12, e.y - 6, 5).fill(T.ink).circle(ox + e.x + 12, e.y - 6, 5).fill(T.ink);
          g.roundRect(ox + e.x - 40, e.y - e.r - 22, 80, 10, 5).fill({ color: T.ink, alpha: 0.6 }).roundRect(ox + e.x - 40, e.y - e.r - 22, 80 * Math.max(0, e.hp / BOSS_HP), 10, 5).fill(T.danger);
          continue;
        }
        if (e.kind === "dasher") g.poly([ox + e.x + e.r, e.y, ox + e.x - e.r * 0.7, e.y - e.r * 0.8, ox + e.x - e.r * 0.7, e.y + e.r * 0.8]).fill(c);
        else if (e.kind === "bat") {
          // Bat: a diamond body with two flapping wings, so it reads differently from the round brute.
          const x = ox + e.x;
          const flap = Math.sin(this.time * 18 + e.id) * 0.25;
          g.poly([x - e.r * 1.5, e.y - e.r * (0.5 + flap), x - e.r * 0.4, e.y - e.r * 0.2, x - e.r * 0.4, e.y + e.r * 0.4]).fill(c);
          g.poly([x + e.r * 1.5, e.y - e.r * (0.5 + flap), x + e.r * 0.4, e.y - e.r * 0.2, x + e.r * 0.4, e.y + e.r * 0.4]).fill(c);
          g.poly([x, e.y - e.r * 0.8, x + e.r * 0.6, e.y, x, e.y + e.r * 0.8, x - e.r * 0.6, e.y]).fill(c);
        } else g.circle(ox + e.x, e.y, e.r).fill(c);
      }
      for (const sh of s.shots) g.circle(ox + sh.x, sh.y, 5).fill(T.primary);
      // Player: glows while standing still (shooting), dims while moving.
      const standing = p.still >= 0.12;
      if (standing) g.circle(ox + p.x, p.y, PLAYER_R + 10 + Math.sin(this.time * 12) * 2).fill({ color: T.primary, alpha: 0.3 });
      const blink = p.invuln > 0 && Math.floor(this.time * 16) % 2 === 0;
      drawHardShadowCircle(g, theme, ox + p.x, p.y, PLAYER_R, 6);
      g.circle(ox + p.x, p.y, PLAYER_R).fill(blink ? T.danger : standing ? T.text : M.metal!).stroke({ color: T.primary, width: 3 });
      // Virtual stick.
      if (this.anchor) {
        g.circle(this.anchor.x, this.anchor.y, STICK).stroke({ color: T.text, width: 3, alpha: 0.25 });
        const k = Math.min(1, Math.hypot(this.stick.x, this.stick.y));
        const a = Math.atan2(this.stick.y, this.stick.x);
        g.circle(this.anchor.x + Math.cos(a) * k * STICK, this.anchor.y + Math.sin(a) * k * STICK, 26).fill({ color: T.text, alpha: 0.35 });
      }
      if (this.hurtFlash > 0) g.rect(0, 0, vw, H).fill({ color: T.danger, alpha: this.hurtFlash * 0.6 });
    }
    // HUD.
    const h = this.hudG.clear();
    if (this.hud.visible) {
      h.roundRect(24, 24, 40 + s.stats.maxHp * 44, 56, 16).fill({ color: T.ink, alpha: 0.55 });
      for (let i = 0; i < s.stats.maxHp; i++) h.circle(58 + i * 44, 52, 14).fill(i < s.player.hp ? T.danger : darken(T.danger, 0.7));
      const need = xpNeeded(s.level);
      h.roundRect(24, 96, 300, 18, 9).fill({ color: T.ink, alpha: 0.55 }).roundRect(24, 96, 300 * Math.min(1, s.xp / need), 18, 9).fill(M.slime!);
      this.timerText.text = `${Math.max(0, Math.ceil(DURATION - s.t))}`;
      this.stillText.text = s.player.still >= 0.12 ? "shooting" : "moving: not shooting";
    }
  }
}
