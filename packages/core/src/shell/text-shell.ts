/**
 * The text-first shell's controller: one scene of text with choice buttons and an optional timer. Pure logic, no
 * DOM. `dom.ts` draws a snapshot of it; a test can drive it with plain calls.
 *
 * Rules (from the design docs for The Last Ferry and The Brass Oracle):
 * - Text types in at a steady rate. A choice made while it is still typing completes the text first and does not
 *   count as a choice, so a fast tap never picks something the player has not read.
 * - A choice is taken once. The buttons lock until the next scene is shown.
 * - A destructive choice needs a second activation within `confirmWindow` seconds; any other action disarms it.
 * - A timed scene starts its clock when the text is complete, and the clock never runs while paused or hidden.
 *   When it expires, the scene's default choice is taken (a real choice, such as "say nothing"), not a penalty.
 * - Keys 1 to 9 choose, Enter or Space completes the text.
 */
import { Countdown, type CountdownStage } from "./countdown";
import { TextReveal } from "./reveal";

export interface TextChoice {
  id: string;
  label: string;
  /** Needs a second activation to confirm (for example "hand over the list"). */
  destructive?: boolean;
  disabled?: boolean;
}

export interface TextScene {
  id: string;
  text: string;
  speaker?: string;
  choices: readonly TextChoice[];
  /** Seconds to choose. Omit for an untimed scene. */
  timedSeconds?: number;
  /** Choice taken when the clock runs out. Default: the last choice. */
  defaultChoiceId?: string;
}

export type ChooseHow = "tap" | "key" | "timeout";

export interface TextShellOptions {
  /** Characters per second. Default 40. */
  cps?: number;
  /** Show text at once. */
  instant?: boolean;
  /** False turns timed scenes into untimed ones (the player's accessibility setting). Default true. */
  timed?: boolean;
  /** Seconds a destructive choice stays armed. Default 1.5. */
  confirmWindow?: number;
  onChoose?: (sceneId: string, choiceId: string, how: ChooseHow) => void;
}

export interface ChoiceView {
  index: number;
  id: string;
  label: string;
  key: string;
  destructive: boolean;
  disabled: boolean;
  armed: boolean;
}

export interface TextShellSnapshot {
  sceneId: string | null;
  speaker: string | undefined;
  text: string;
  revealDone: boolean;
  /** Choices are shown from the start but only act once the text is complete; the snapshot says which. */
  choicesActive: boolean;
  choices: ChoiceView[];
  locked: boolean;
  paused: boolean;
  timer: { fraction: number; remaining: number; stage: CountdownStage } | null;
}

export class TextShell {
  private scene: TextScene | null = null;
  private reveal: TextReveal | null = null;
  private timer: Countdown | null = null;
  private locked = false;
  private paused = false;
  private armedIndex = -1;
  private armedLeft = 0;
  private timerStarted = false;
  private pendingTimeout = false;

  constructor(private readonly opts: TextShellOptions = {}) {}

  showScene(scene: TextScene): void {
    this.scene = scene;
    this.reveal = new TextReveal(scene.text, { cps: this.opts.cps, instant: this.opts.instant });
    this.timer = null;
    this.timerStarted = false;
    this.pendingTimeout = false;
    this.locked = false;
    this.armedIndex = -1;
    if (this.reveal.done) this.startTimer();
  }

  tick(dt: number): void {
    if (!this.scene || this.paused || !Number.isFinite(dt) || dt <= 0) return;
    if (this.armedIndex >= 0) {
      this.armedLeft -= dt;
      if (this.armedLeft <= 0) this.armedIndex = -1;
    }
    let startedNow = false;
    if (this.reveal && !this.reveal.done) {
      this.reveal.advance(dt);
      if (this.reveal.done) {
        this.startTimer();
        startedNow = true;
      }
    }
    // The clock starts when the text is complete, so the frame that finished the text does not also spend time.
    if (!startedNow) this.timer?.tick(dt);
    if (this.pendingTimeout) {
      this.pendingTimeout = false;
      this.takeTimeout();
    }
  }

  /**
   * The player activates choice `index`. Returns true only when a choice was taken. Completing the text, arming a
   * destructive choice and ignored input all return false.
   */
  choose(index: number, how: ChooseHow = "tap"): boolean {
    const s = this.scene;
    if (!s || this.locked || this.paused) return false;
    if (this.reveal && !this.reveal.done) {
      this.reveal.skip();
      this.startTimer();
      return false;
    }
    const c = s.choices[index];
    if (!c || c.disabled) return false;
    if (c.destructive && this.armedIndex !== index) {
      this.armedIndex = index;
      this.armedLeft = this.opts.confirmWindow ?? 1.5;
      return false;
    }
    this.take(c, how);
    return true;
  }

  /** A key press. Returns true when it was used (a choice taken or the text completed). */
  pressKey(key: string): boolean {
    if (!this.scene || this.locked || this.paused) return false;
    if (key === "Enter" || key === " ") {
      if (this.reveal && !this.reveal.done) {
        this.reveal.skip();
        this.startTimer();
        return true;
      }
      return false;
    }
    if (/^[1-9]$/.test(key)) {
      const i = Number(key) - 1;
      if (i >= (this.scene.choices.length ?? 0)) return false;
      const wasTyping = !!this.reveal && !this.reveal.done;
      const taken = this.choose(i, "key");
      return taken || wasTyping || this.armedIndex === i;
    }
    return false;
  }

  pause(): void {
    this.paused = true;
    this.reveal?.pause();
    this.timer?.pause();
  }

  resume(): void {
    this.paused = false;
    this.reveal?.resume();
    this.timer?.resume();
  }

  snapshot(): TextShellSnapshot {
    const s = this.scene;
    const done = this.reveal?.done ?? false;
    return {
      sceneId: s?.id ?? null,
      speaker: s?.speaker,
      text: this.reveal?.visible() ?? "",
      revealDone: done,
      choicesActive: !!s && done && !this.locked && !this.paused,
      choices: (s?.choices ?? []).map((c, index) => ({
        index,
        id: c.id,
        label: c.label,
        key: String(index + 1),
        destructive: !!c.destructive,
        disabled: !!c.disabled,
        armed: this.armedIndex === index,
      })),
      locked: this.locked,
      paused: this.paused,
      timer: this.timer ? { fraction: this.timer.fraction, remaining: this.timer.remaining, stage: this.timer.stage } : null,
    };
  }

  private startTimer(): void {
    const s = this.scene;
    if (!s || this.timerStarted || s.timedSeconds === undefined || this.opts.timed === false) return;
    this.timerStarted = true;
    this.timer = new Countdown({
      seconds: s.timedSeconds,
      onExpire: () => {
        // Defer to the end of `tick` so the timeout and a same-tick tap cannot both be taken.
        this.pendingTimeout = true;
      },
    });
    if (this.paused) this.timer.pause();
  }

  private takeTimeout(): void {
    const s = this.scene;
    if (!s || this.locked) return;
    const byId = s.defaultChoiceId ? s.choices.find((c) => c.id === s.defaultChoiceId) : undefined;
    const fallback = [...s.choices].reverse().find((c) => !c.disabled);
    const c = byId && !byId.disabled ? byId : fallback;
    if (c) this.take(c, "timeout");
  }

  private take(c: TextChoice, how: ChooseHow): void {
    const s = this.scene;
    if (!s) return;
    this.locked = true;
    this.armedIndex = -1;
    this.timer?.stop();
    this.opts.onChoose?.(s.id, c.id, how);
  }
}
