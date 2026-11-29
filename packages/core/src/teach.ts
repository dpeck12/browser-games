import { Container, Graphics, Text } from "pixi.js";
import type { SafeStorage } from "./storage";
import { BUTTON_LABEL } from "./test-hook-types";

/**
 * First-minute teaching: a ghost hand that shows the first action by doing it, so the player learns the
 * goal and the controls without reading text. It never blocks input, it is skippable, and once it has been
 * finished or skipped it is remembered in the save and never shows again.
 *
 * Usage in a scene:
 *   const teach = new TeachOverlay(storage, "first-run");          // field
 *   hud.addChild(teach.root);                                      // buildHud
 *   teach.start([{ kind: "tap", at: { x: 640, y: 400 }, label: "Tap to drop a crate" }]);   // when play begins
 *   teach.update(dt);                                              // every frame (pass real dt, not the fixed step)
 *   if (input.pressed && teach.skipContains(p)) teach.skip();      // treat as a button press
 *   teach.complete();                                              // when the player does the shown action
 *   teach.place(w, h);                                             // resize: puts Skip in the top-centre
 */

export type TeachStep =
  | { kind: "tap"; at: { x: number; y: number }; label?: string }
  /** Press and keep pressed (a long press: Ringhop's "hold to drop in"). */
  | { kind: "hold"; at: { x: number; y: number }; label?: string }
  | { kind: "drag"; from: { x: number; y: number }; to: { x: number; y: number }; label?: string };

/** Seconds one loop of the demo takes, including the pause at the end. */
export const TEACH_LOOP = 2.4;
/** Seconds the finger needs to arrive at the target (tap) or travel (drag). */
const APPROACH = 0.7;
const TRAVEL = 1.1;
/** Seconds a hold demo keeps the finger down. */
const HOLD = 1.2;

export interface HandPose {
  x: number;
  y: number;
  /** True while the finger is "down" (drawn smaller, with a ring). */
  pressed: boolean;
  alpha: number;
}

/** Where the ghost hand is `t` seconds into the demo of `step`. Pure, so it can be tested without a renderer. */
export function handPose(step: TeachStep, t: number): HandPose {
  const u = ((t % TEACH_LOOP) + TEACH_LOOP) % TEACH_LOOP;
  const easeOut = (v: number) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;
  if (step.kind === "tap" || step.kind === "hold") {
    // Slides in from below-right, presses (briefly for a tap, HOLD seconds for a hold), fades out.
    const startX = step.at.x + 90;
    const startY = step.at.y + 120;
    const k = easeOut(u / APPROACH);
    const x = startX + (step.at.x - startX) * k;
    const y = startY + (step.at.y - startY) * k;
    const pressed = u >= APPROACH && u < APPROACH + (step.kind === "hold" ? HOLD : 0.45);
    const alpha = u < 0.2 ? u / 0.2 : u > TEACH_LOOP - 0.35 ? Math.max(0, (TEACH_LOOP - u) / 0.35) : 1;
    return { x, y, pressed, alpha };
  }
  // Drag: slides to the start, presses, travels to the end, lets go, fades.
  const press = 0.5;
  if (u < press) {
    const k = easeOut(u / press);
    return { x: step.from.x + 90 * (1 - k), y: step.from.y + 120 * (1 - k), pressed: false, alpha: Math.min(1, u / 0.2) };
  }
  if (u < press + TRAVEL) {
    const k = easeOut((u - press) / TRAVEL);
    return { x: step.from.x + (step.to.x - step.from.x) * k, y: step.from.y + (step.to.y - step.from.y) * k, pressed: true, alpha: 1 };
  }
  const alpha = Math.max(0, 1 - (u - press - TRAVEL) / (TEACH_LOOP - press - TRAVEL));
  return { x: step.to.x, y: step.to.y, pressed: false, alpha };
}

/**
 * The state of a teaching sequence: which step is showing, and whether it has already been taught.
 * Persistence is one boolean per sequence id under `taught:<id>`, so it survives reloads and never
 * shows twice. No rendering in here.
 */
export class TeachProgress {
  private steps: TeachStep[] = [];
  private index = 0;

  constructor(
    private readonly storage: SafeStorage,
    readonly id: string,
  ) {}

  /** True once the sequence was finished or skipped, on this device. */
  get taught(): boolean {
    return this.storage.get<boolean>(`taught:${this.id}`, false);
  }

  get active(): boolean {
    return this.index < this.steps.length;
  }

  get step(): TeachStep | null {
    return this.active ? this.steps[this.index]! : null;
  }

  /** Begin the sequence. Does nothing when already taught or when there are no steps. Returns whether it started. */
  start(steps: TeachStep[]): boolean {
    if (this.taught || steps.length === 0) return false;
    this.steps = steps;
    this.index = 0;
    return true;
  }

  /** The player did the shown action: move to the next step, and remember the whole sequence after the last. */
  complete(): void {
    if (!this.active) return;
    this.index++;
    if (!this.active) this.finish();
  }

  /** The player skipped. Remembered, like finishing. */
  skip(): void {
    if (!this.active) return;
    this.index = this.steps.length;
    this.finish();
  }

  /** The player did the thing before the demo got a chance to show: remember it as taught, show nothing. */
  markTaught(): void {
    this.index = this.steps.length;
    this.finish();
  }

  private finish(): void {
    this.storage.set(`taught:${this.id}`, true);
  }
}

export interface TeachOptions {
  /** Hand and ring colour. */
  color?: string;
  /** Caption and Skip text colour. */
  textColor?: string;
  /** Font family for the caption and Skip button. */
  fontFamily?: string;
  /** Skip button fill (use the theme's surface colour so the text colour reads on it). Default dark. */
  panelColor?: string;
  /**
   * Draw Skip as a small soft pill instead of a full-size button, for screens where it competes with what the player must
   * read first. The tap target stays the full 88 px; only what is drawn shrinks and fades.
   */
  quietSkip?: boolean;
}

/** Skip text size in design units: never below the 31-unit readable minimum. */
const SKIP_FONT = 31;
/** What a quiet Skip draws inside its tap target. */
const QUIET_SKIP = { w: 112, h: 56, alpha: 0.55, textAlpha: 0.8 } as const;

/** The ghost-hand overlay. Add `root` to the HUD layer; it draws in design coordinates. */
export class TeachOverlay {
  readonly root = new Container();
  readonly progress: TeachProgress;
  private readonly hand = new Graphics();
  private readonly trail = new Graphics();
  private readonly caption: Text;
  private readonly skipBox = new Graphics();
  /** Quiet Skip only: the full-size tap target, drawn almost transparent. */
  private readonly skipHit = new Graphics();
  private readonly skipText: Text;
  private skipRect = { x: 0, y: 0, w: 150, h: 88 };
  private time = 0;
  private readonly color: string;
  private readonly panelColor: string;
  private readonly quiet: boolean;
  /** Quiet Skip size multiplier (1 = normal), see `setSkipBoost`. */
  private boost = 1;

  constructor(storage: SafeStorage, id: string, opts: TeachOptions = {}) {
    this.progress = new TeachProgress(storage, id);
    this.quiet = opts.quietSkip ?? false;
    this.color = opts.color ?? "#ffffff";
    this.panelColor = opts.panelColor ?? "#000000";
    const fill = opts.textColor ?? "#ffffff";
    const fontFamily = opts.fontFamily ?? "sans-serif";
    this.caption = new Text({
      text: "",
      style: { fill, fontFamily, fontSize: 34, fontWeight: "700", stroke: { color: "#000000", width: 6 }, align: "center" },
    });
    this.caption.anchor.set(0.5);
    this.skipText = new Text({ text: "Skip", style: { fill, fontFamily, fontSize: SKIP_FONT, fontWeight: "700" } });
    this.skipText.anchor.set(0.5);
    if (this.quiet) this.skipText.alpha = QUIET_SKIP.textAlpha;
    // A loud Skip is its own tap target. A quiet one draws a small pill, so a separate near-invisible graphic covers the
    // full tap target and carries the label that display tests use to measure it.
    (this.quiet ? this.skipHit : this.skipBox).label = BUTTON_LABEL;
    this.root.addChild(this.trail, this.hand, this.caption, this.skipHit, this.skipBox, this.skipText);
    this.root.visible = false;
    this.root.eventMode = "none";
  }

  get active(): boolean {
    return this.progress.active;
  }

  start(steps: TeachStep[]): boolean {
    const started = this.progress.start(steps);
    this.time = 0;
    this.refresh();
    return started;
  }

  complete(): void {
    this.progress.complete();
    this.time = 0;
    this.refresh();
  }

  skip(): void {
    this.progress.skip();
    this.refresh();
  }

  /** The player already did the action (even with no demo showing): never show it. */
  markTaught(): void {
    this.progress.markTaught();
    this.refresh();
  }

  /** Put the Skip button in the top-centre of a stage `w` wide. Call from resize. */
  place(w: number, _h: number): void {
    this.placeSkip(w / 2 - 75, 20);
  }

  /** Put the Skip button somewhere else (top-left corner, design coordinates) when the top-centre is busy. Height is always 88. */
  placeSkip(x: number, y: number, w = 150): void {
    this.skipRect = { x, y, w, h: 88 };
    this.drawSkip();
  }

  /**
   * Scale a quiet Skip's drawn pill and its text by `k` (at least 1), for a tiny stage such as a 315 px thumbnail where the
   * normal size is unreadable. The tap target does not change and the pill never grows past it. No effect on a loud Skip.
   */
  setSkipBoost(k: number): void {
    const boost = Math.max(1, k);
    if (!this.quiet || boost === this.boost) return;
    this.boost = boost;
    this.skipText.style.fontSize = SKIP_FONT * boost;
    this.drawSkip();
  }

  /** True when the point is on the Skip button and the overlay is showing. */
  skipContains(p: { x: number; y: number }): boolean {
    const r = this.skipRect;
    return this.active && this.root.visible && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  /** Advance the animation. Pass the real frame time, not the fixed step. */
  update(dt: number): void {
    if (!this.active) return;
    this.time += dt;
    const step = this.progress.step!;
    const pose = handPose(step, this.time);
    this.drawHand(step, pose);
  }

  private refresh(): void {
    const step = this.progress.step;
    this.root.visible = step !== null;
    this.caption.text = step?.label ?? "";
    if (step) {
      const at = step.kind === "drag" ? step.from : step.at;
      this.caption.position.set(at.x, at.y - 110);
      this.drawHand(step, handPose(step, 0));
    } else {
      this.hand.clear();
      this.trail.clear();
    }
  }

  private drawSkip(): void {
    const r = this.skipRect;
    const d = this.skipDrawn;
    const alpha = this.quiet ? QUIET_SKIP.alpha : 0.9;
    if (this.quiet) this.skipHit.clear().roundRect(r.x, r.y, r.w, r.h, 18).fill({ color: this.panelColor, alpha: 0.01 });
    this.skipBox.clear().roundRect(d.x, d.y, d.w, d.h, this.quiet ? 14 : 18).fill({ color: this.panelColor, alpha }).stroke({ color: this.color, width: this.quiet ? 2 : 3, alpha: this.quiet ? 0.25 : 0.5 });
    this.skipText.position.set(r.x + r.w / 2, r.y + r.h / 2);
  }

  /** The rectangle Skip is drawn in: the tap target, or a smaller one centred in it for a quiet Skip. */
  get skipDrawn(): { x: number; y: number; w: number; h: number } {
    const r = this.skipRect;
    if (!this.quiet) return { ...r };
    const w = Math.min(r.w, QUIET_SKIP.w * this.boost);
    const h = Math.min(r.h, QUIET_SKIP.h * this.boost);
    return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
  }

  private drawHand(step: TeachStep, pose: HandPose): void {
    const g = this.hand.clear();
    const radius = pose.pressed ? 26 : 34;
    g.circle(pose.x, pose.y, radius).fill({ color: this.color, alpha: 0.85 * pose.alpha });
    g.circle(pose.x, pose.y, radius).stroke({ color: "#000000", width: 4, alpha: 0.5 * pose.alpha });
    if (pose.pressed) {
      g.circle(pose.x, pose.y, radius + 22).stroke({ color: this.color, width: 5, alpha: 0.7 * pose.alpha });
    }
    const t = this.trail.clear();
    if (step.kind === "drag") {
      t.moveTo(step.from.x, step.from.y).lineTo(step.to.x, step.to.y).stroke({ color: this.color, width: 6, alpha: 0.3 });
    }
  }
}
