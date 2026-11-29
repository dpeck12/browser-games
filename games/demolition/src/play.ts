import { Button, MusicBed, MuteButton, Particles, PauseMenu, Scene, Shake, TeachOverlay, bodyStyle, darken, displayFamily, displayStyle, drawPanel, themeCase, type Game, type GameAudio, type Meta, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { dailyLevel } from "./daily";
import { LEVELS } from "./levels";
import { createMeta, dailyButtonLabel, dailyShare, isReturning, recordClear, streakLine } from "./meta";
import { PPM, SiteView } from "./render";
import { LandingTracker, type Landing, SFX, blastTrauma, blastVoice, starPitch, thudVolume } from "./sfx";
import { Demolition, GROUND_Y, type Result } from "./sim/world";
import { TEACH_ID, shouldTeach, teachSteps } from "./teach";
import { theme } from "./theme";

/**
 * plan      place charges (drag from the tray), then tap Detonate
 * fuse      short countdown, charges flash
 * blast     physics runs until everything settles
 * results   stars + Retry / Next (ad break when leaving)
 * paused    shared pause menu: Resume / Home (Home abandons the attempt and reloads the level the game opens on)
 * busy      as in the other games
 */
type Mode = "plan" | "fuse" | "blast" | "results" | "paused" | "busy";

const FUSE_S = 0.6;
const PICK_RADIUS_M = 0.6;
/** Pixi particles take 0xRRGGBB numbers. */
const num = (hex: string): number => parseInt(hex.slice(1), 16);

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
  private meta: Meta;
  /** True while today's daily job is loaded (a generated tower, not a campaign level). */
  private isDaily = false;
  /** Lines from the meta layer for the results panel, and the text the Copy result button copies. */
  private metaLines: string[] = [];
  private shareText = "";
  /** Planning screen, returning players only: today's daily job. */
  private readonly dailyButton = new Button(theme, "Daily job", "secondary", 220);
  private resumeTo: Mode = "plan";
  private stepAcc = 0;
  private fuseTicks = 0;
  private starsShown = 0;
  private landings: Landing[] = [];
  private landCooldown = 0;
  private readonly landing = new LandingTracker();
  private readonly mute: MuteButton;
  private readonly music: MusicBed;
  /** Ghost-hand demo of the first level (drag a charge, tap Detonate); once per save. */
  private readonly teach: TeachOverlay;
  private readonly breaks: RunBreaks;
  private readonly shake = new Shake(16, 0, 2);
  private readonly particles = new Particles(240);
  private readonly shaken = new Container();

  private readonly hud = new Container();
  private readonly ui = new Graphics();
  private readonly title = new Text({ text: "", style: displayStyle(theme, 32, { fill: theme.colors.text }) });
  private readonly goal = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: theme.colors.textMuted }) });
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: theme.colors.text }) });
  private readonly detonateText = new Text({ text: themeCase(theme, "Detonate!"), style: displayStyle(theme, theme.scale.button, { fill: theme.colors.onPrimary }) });
  private readonly panel = new Container();
  /** Rebuilt by showPaused (the view width changes on resize); null when not paused. */
  private pauseMenu: PauseMenu | null = null;
  private pauseRect: Rect = { x: 0, y: 8, w: 88, h: 88 };
  private muteRect: Rect = { x: 0, y: 8, w: 88, h: 88 };
  private trayRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private detonateRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private buttons: Array<Rect & { onTap: () => void; label: string }> = [];

  private readonly onVisibility = () => {
    if (document.hidden && (this.mode === "plan" || this.mode === "blast" || this.mode === "fuse")) this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    startLevel?: number,
  ) {
    super(game);
    this.mute = new MuteButton(audio, 88);
    this.music = MusicBed.forAudio(audio, "toppleCrew");
    this.breaks = new RunBreaks(portal);
    this.teach = new TeachOverlay(game.storage, TEACH_ID, { color: theme.colors.text, textColor: theme.colors.text, panelColor: theme.colors.surface, fontFamily: displayFamily(theme) });
    this.progress = game.storage.get<Progress>("progress-v1", { unlocked: 0, stars: {} });
    this.meta = createMeta(game.storage);
    this.levelIndex = clampLevel(startLevel ?? this.progress.unlocked);
    // Anyone who has already cleared a level knows the controls.
    if (!shouldTeach(0, this.progress)) this.teach.markTaught();
    this.view = new SiteView(game.designHeight, theme);
    this.title.position.set(24, 14);
    this.goal.position.set(24, 58);
    this.hint.anchor.set(0.5);
    this.detonateText.anchor.set(0.5);
    this.hud.addChild(this.ui, this.title, this.goal, this.hint, this.detonateText, this.dailyButton.root, this.teach.root);
    this.dailyButton.root.visible = false;
    this.shaken.addChild(this.view.root, this.particles.root);
    // Mute is the last child, so it is visible and tappable on every screen.
    this.root.addChild(this.shaken, this.hud, this.panel, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.loadLevel(this.levelIndex);
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  markReady(): void {
    // Saves may come from the portal's own backend, set just before this call.
    this.meta = createMeta(this.game.storage);
    this.dailyButton.setText(dailyButtonLabel(this.meta));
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
    this.muteRect = { x: w - 200, y: 8, w: 88, h: 88 };
    this.mute.place(this.muteRect.x, this.muteRect.y);
    this.mute.place(w - 200, 8);
    this.dailyButton.place(w - 330, 52);
    this.teach.place(w, h);
    this.restartTeach();
    if (this.mode === "results") this.showResults();
    if (this.mode === "paused") this.showPaused();
  }

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [{ ...this.muteRect, label: "mute" }];
    if (this.mode === "plan" || this.mode === "fuse" || this.mode === "blast") out.push({ ...this.pauseRect, label: "pause" });
    if (this.mode === "plan") {
      out.push({ ...this.trayRect, label: "charge tray" }, { ...this.detonateRect, label: "Detonate" });
      if (this.dailyButton.root.visible) out.push({ ...this.dailyButton.bounds, label: "daily job" });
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
    // A press on the mute button is that button's alone: it must not also place a charge, pause or tap through.
    const muteTap = input.pointerPressed && this.mute.contains(p);
    if (muteTap) this.mute.toggle();
    if (input.wasPressed("KeyM")) {
      this.audio.toggleMute();
      this.mute.draw();
    }
    // The demo only shows while planning with the portal ready: never while paused, in an ad break or in results.
    const teachOn = this.mode === "plan" && this.sdkReady && this.teach.active;
    this.teach.root.visible = teachOn;
    // Skip is a button: its press never also places a charge, pauses or taps Detonate.
    const onSkip = teachOn && !muteTap && input.pointerPressed && this.teach.skipContains(p);
    if (onSkip) this.teach.skip();
    const pressed = input.pressed && !muteTap && !onSkip;
    this.music.update(this.mode === "plan" || this.mode === "fuse" || this.mode === "blast");
    const pausePressed = input.wasPressed("Escape") || input.wasPressed("KeyP") || (pressed && hit(this.pauseRect, p));

    switch (this.mode) {
      case "plan":
        if (pausePressed) return this.pause();
        if (this.sdkReady) this.updatePlanning(p, pressed);
        break;
      case "fuse": {
        const ticks = Math.floor(this.modeTime / 0.2);
        if (ticks > this.fuseTicks) {
          this.fuseTicks = ticks;
          this.audio.play(SFX.fuse, { pitch: 1 + ticks * 0.12 });
        }
        if (this.modeTime >= FUSE_S) {
          this.site.detonate(this.charges);
          this.site.time = 0;
          this.explode();
          this.setMode("blast");
        }
        break;
      }
      case "blast":
        if (pausePressed) return this.pause();
        this.stepAcc += dt;
        while (this.stepAcc >= 1 / 60) {
          this.site.step();
          this.stepAcc -= 1 / 60;
          this.trackLandings();
        }
        if (this.site.settled || this.modeTime > 9) this.finish();
        break;
      case "results":
        this.updateStars();
        if (pressed) this.buttons.find((b) => hit(b, p))?.onTap();
        break;
      case "paused": {
        // Only the two buttons act; a stray tap does nothing. P, Esc and the pause button still resume.
        const choice = pressed ? this.pauseMenu?.tapAt(p) : null;
        if (pausePressed || choice === "resume") this.resume();
        else if (choice === "home") this.goHome();
        break;
      }
      default:
        break;
    }

    this.landCooldown = Math.max(0, this.landCooldown - dt);
    this.shake.update(dt);
    this.shake.apply(this.shaken);
    this.particles.update(dt);
    const shown = this.dragging ? [...this.charges, this.dragging] : this.charges;
    if (this.mode === "plan" && this.sdkReady && this.teach.active) this.teach.update(dt);
    this.view.draw(this.site, shown, dt, this.mode === "fuse" ? this.modeTime : 0);
    this.drawHud();
  }

  // --- planning -------------------------------------------------------------------

  private updatePlanning(p: { x: number; y: number }, pressed: boolean): void {
    const input = this.game.input;
    const world = this.view.toWorld(p.x, p.y);
    const left = this.site.level.charges - this.charges.length;

    if (pressed) {
      if (this.dailyButton.root.visible && this.dailyButton.contains(p)) {
        // Leaving a half-planned level for the daily job: the portal is told gameplay stopped.
        if (this.started) this.portal.gameplayStop();
        this.loadLevel(this.levelIndex, true);
        return;
      }
      if (hit(this.detonateRect, p) && this.charges.length > 0) {
        this.begin();
        if (this.teach.progress.step?.kind === "tap") this.teach.complete();
        this.fuseTicks = 0;
        this.audio.play(SFX.fuse);
        this.setMode("fuse");
        return;
      }
      if (hit(this.trayRect, p) && left > 0) {
        this.begin();
        this.dragging = world;
        this.audio.play(SFX.pickup);
      } else {
        // Pick up a placed charge to move or remove it.
        const i = this.charges.findIndex((c) => Math.hypot(c.x - world.x, c.y - world.y) < PICK_RADIUS_M);
        if (i >= 0) {
          this.begin();
          this.dragging = this.charges.splice(i, 1)[0]!;
          this.audio.play(SFX.pickup);
        }
      }
    }
    if (this.dragging && input.held) {
      this.dragging = { x: world.x, y: Math.min(world.y, GROUND_Y - 0.2) };
    }
    if (this.dragging && input.released) {
      // Dropped back on the tray (or below ground): charge returns to the tray.
      if (!hit(this.trayRect, p) && world.y < GROUND_Y) {
        this.charges.push(this.dragging);
        if (this.teach.progress.step?.kind === "drag") this.teach.complete();
        this.audio.play(SFX.place);
      } else this.audio.play(SFX.pickup, { pitch: 0.8 });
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

  /** Load a campaign level, or today's daily job (the campaign position `i` is kept for the way back). */
  private loadLevel(i: number, daily = false): void {
    this.levelIndex = clampLevel(i);
    this.isDaily = daily;
    this.metaLines = [];
    this.shareText = "";
    this.dailyButton.setText(dailyButtonLabel(this.meta));
    const lv = daily ? dailyLevel(this.meta.today()) : LEVELS[this.levelIndex]!;
    this.site = new Demolition(lv);
    // Let the structure settle onto its welds before the player sees it.
    for (let k = 0; k < 20; k++) this.site.step();
    this.charges = [];
    this.dragging = null;
    this.result = null;
    this.started = false;
    this.starsShown = 0;
    this.landing.reset();
    this.panel.removeChildren();
    this.buttons = [];
    this.title.text = themeCase(theme, daily ? `Daily job · ${this.meta.today()}` : `${this.levelIndex + 1}/${LEVELS.length} · ${lv.name}`);
    this.goal.text = `Drop ${Math.round(lv.goal * 100)}% of the blocks on the target · don't hit the cottage`;
    this.setMode("plan");
    if (daily) return;
    if (this.teach.active) {
      // Only level 1 is ever demonstrated: anywhere else the demo is over.
      if (this.levelIndex !== 0) this.teach.markTaught();
    } else if (this.levelIndex === 0 && !this.teach.progress.taught) {
      this.teach.start(this.teachSteps());
    }
  }

  private teachSteps() {
    return teachSteps(LEVELS[0]!, this.game.viewWidth, this.trayRect, this.detonateRect);
  }

  /** Re-aim the demo after a resize, keeping the step the player is on. */
  private restartTeach(): void {
    const cur = this.teach.progress.step;
    if (!cur || !this.site) return;
    const steps = this.teachSteps();
    this.teach.start(cur.kind === "drag" ? steps : steps.slice(1));
  }

  private finish(): void {
    this.portal.gameplayStop();
    this.result = this.site.result(this.charges.length);
    const id = this.site.level.id;
    if (this.result.cleared) {
      // The daily job is not part of the campaign save (a new id every day would grow it).
      if (!this.isDaily) {
        this.progress.stars[id] = Math.max(this.progress.stars[id] ?? 0, this.result.stars);
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(this.levelIndex + 1, LEVELS.length - 1));
        this.game.storage.set("progress-v1", this.progress);
      }
      const rec = recordClear(this.meta, { kind: this.isDaily ? "daily" : "campaign", levelId: id, levelIndex: this.levelIndex, result: this.result });
      this.metaLines = [...(this.isDaily ? [streakLine(this.meta, rec.streak)] : []), ...rec.lines].filter((l) => l !== "");
      this.shareText = this.isDaily ? dailyShare(this.meta, this.result, this.site.level.charges) : "";
    }
    this.breaks.runEnded();
    this.audio.play(this.result.cleared ? SFX.cleared : SFX.failed);
    this.setMode("results");
    this.showResults();
  }

  /** Blast: one bang per charge, shake and debris scaled by the charge count. */
  private explode(): void {
    const n = this.charges.length;
    this.charges.forEach((_, i) => this.audio.play(SFX.blast, blastVoice(i, n)));
    this.shake.add(blastTrauma(n));
    const ox = this.view.arena.x;
    const colors = [num(theme.materials.fire!), num(theme.materials.wood!), num(theme.colors.textMuted), num(theme.colors.onPrimary)];
    for (const c of this.charges) {
      this.particles.burst(ox + c.x * PPM, c.y * PPM, { count: 14, colors, speed: [120, 420], size: [3, 8], life: [0.4, 0.9], gravity: 700 });
    }
  }

  /** Dust and a thud where falling blocks stop. Capped per step and by a short cooldown. */
  private trackLandings(): void {
    const bodies = this.site.blocks.map(({ body }) => {
      const p = body.getPosition();
      return { x: p.x, y: p.y, vy: body.getLinearVelocity().y };
    });
    this.landings.length = 0;
    this.landing.update(bodies, this.landings);
    if (this.landings.length === 0) return;
    const ox = this.view.arena.x;
    const dust = num(theme.colors.textMuted);
    let loudest = 0;
    for (const l of this.landings.slice(0, 3)) {
      loudest = Math.max(loudest, l.speed);
      this.particles.burst(ox + l.x * PPM, l.y * PPM + 18, { count: 4, colors: [dust], speed: [30, 110], spread: Math.PI, angle: -Math.PI / 2, size: [3, 7], life: [0.3, 0.6], gravity: 120 });
    }
    if (this.landCooldown <= 0) {
      this.audio.play(SFX.thud, { volume: thudVolume(loudest) });
      this.landCooldown = 0.08;
    }
  }

  /** Stars light up one by one on the results panel, each with a chime and a burst. */
  private updateStars(): void {
    const r = this.result;
    if (!r || !r.cleared || this.starsShown >= r.stars) return;
    if (this.modeTime < 0.3 + 0.35 * this.starsShown) return;
    this.starsShown++;
    this.audio.play(SFX.star, { pitch: starPitch(this.starsShown) });
    const w = this.game.viewWidth;
    const y = Math.round((this.game.designHeight - 560) / 2) + 70;
    this.particles.burst(w / 2 + (this.starsShown - 2) * 60, y, { count: 14, colors: [num(theme.materials.gold!), num(theme.colors.onPrimary)], speed: [100, 320], size: [3, 7], life: [0.4, 0.8], gravity: 400 });
  }

  private showResults(): void {
    const r = this.result!;
    const w = this.game.viewWidth;
    const lines = [
      `${r.onTarget} of ${r.total} blocks on target (needed ${Math.ceil(this.site.level.goal * r.total)})`,
      r.cottageSafe ? "Cottage untouched ★" : "Cottage got a dent",
      r.chargesUsed < this.site.level.charges ? "Charges to spare ★" : `Used all ${r.chargesUsed} charges`,
      // At most two meta lines (streak, then the first hat or achievement), so the buttons keep their room.
      ...this.metaLines.slice(0, 2),
    ];
    this.openPanel(r.cleared ? `${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)}` : "Still standing!", lines.join("\n"), undefined, 560);
    const last = this.levelIndex === LEVELS.length - 1;
    const cy = 470;
    if (this.isDaily) {
      // Daily job: Retry, Copy result (once cleared), and the way back to the campaign.
      const back = (): void => void this.leaveResults(clampLevel(this.progress.unlocked));
      if (r.cleared) {
        this.addButton(w / 2 - 250, cy, 230, "Retry", "secondary", () => void this.leaveResults(this.levelIndex, true));
        const copy = this.addButton(w / 2, cy, 230, "Copy result", "secondary", () => void this.share(copy));
        this.addButton(w / 2 + 250, cy, 230, "Campaign", "primary", back);
      } else {
        this.addButton(w / 2 - 170, cy, 300, "Retry", "primary", () => void this.leaveResults(this.levelIndex, true));
        this.addButton(w / 2 + 170, cy, 300, "Campaign", "secondary", back);
      }
    } else if (r.cleared) {
      this.addButton(w / 2 - 170, cy, 300, "Retry", "secondary", () => void this.leaveResults(this.levelIndex));
      this.addButton(w / 2 + 170, cy, 300, last ? "Play again" : "Next", "primary", () => void this.leaveResults(last ? 0 : this.levelIndex + 1));
    } else {
      this.addButton(w / 2, cy, 300, "Retry", "primary", () => void this.leaveResults(this.levelIndex));
    }
  }

  private async leaveResults(next: number, daily = false): Promise<void> {
    this.setMode("busy");
    this.panel.removeChildren();
    this.buttons = [];
    // Natural break between attempts, at most before every second one and never before the first.
    await this.breaks.beforeNextRun();
    this.loadLevel(next, daily);
  }

  /** Copy (or share) the daily result. Clipboard access can be blocked in a portal iframe: then the button says so. */
  private async share(button: Button): Promise<void> {
    try {
      if (typeof navigator.share === "function" && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ text: this.shareText });
      else {
        await navigator.clipboard.writeText(this.shareText);
        button.setText("Copied!");
      }
    } catch {
      button.setText("Not copied");
    }
    setTimeout(() => button.setText("Copy result"), 1800);
  }

  private pause(): void {
    if (this.mode === "paused" || this.mode === "busy") return;
    this.resumeTo = this.mode;
    this.portal.gameplayStop();
    this.setMode("paused");
    this.showPaused();
  }

  private showPaused(): void {
    this.panel.removeChildren();
    this.buttons = [];
    this.pauseMenu = new PauseMenu(theme, { w: this.game.viewWidth, h: this.game.designHeight });
    this.pauseMenu.show(LEVELS[this.levelIndex]!.name);
    this.panel.addChild(this.pauseMenu.root);
  }

  /** Pause menu, Home: abandon this attempt and reload the level the game opens on (there is no title screen). */
  private goHome(): void {
    this.pauseMenu = null;
    this.panel.removeChildren();
    this.loadLevel(clampLevel(this.progress.unlocked));
  }

  private resume(): void {
    this.pauseMenu = null;
    this.panel.removeChildren();
    // No ad on resume: breaks only come between attempts (see leaveResults).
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
    // The daily job is offered to returning players only; a first-time player sees the game exactly as before.
    this.dailyButton.root.visible = planning && this.sdkReady && !this.isDaily && isReturning(this.meta, this.progress.unlocked > 0) && !this.teach.root.visible;
    this.detonateText.visible = planning;
    this.hint.visible = planning && this.charges.length === 0 && !this.dragging && !this.teach.root.visible;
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

  private addButton(cx: number, y: number, w: number, label: string, kind: "primary" | "secondary", onTap: () => void): Button {
    const btn = new Button(theme, label, kind, w);
    const h = theme.shape.buttonHeight;
    btn.place(cx, y + h / 2);
    this.panel.addChild(btn.root);
    this.buttons.push({ x: cx - w / 2, y, w, h, onTap, label });
    return btn;
  }
}

function hit(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function clampLevel(i: number): number {
  return Math.max(0, Math.min(LEVELS.length - 1, Math.floor(i)));
}

export { PPM };
