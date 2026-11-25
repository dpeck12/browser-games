/**
 * Unified input for mouse, touch and keyboard.
 *
 * Every game in this repo must be fully playable with one finger on a phone,
 * so the main API is "is the player pressing?" (`held`) plus edge events
 * (`pressed` / `released` this frame). Keyboard keys are also tracked for
 * desktop controls and pause.
 */
export class Input {
  /** True while any pointer or the action key is down. */
  held = false;
  /** True only on the frame the press started. */
  pressed = false;
  /** True only on the frame the press ended. */
  released = false;
  /**
   * Like `pressed`, but only for pointer (mouse or touch) presses, never action
   * keys. Use it to hit-test buttons: a Space press has no meaningful pointer
   * position, so a stale one must not trigger whatever it last rested on.
   */
  pointerPressed = false;
  /** Seconds the current press has lasted (0 when not held). */
  holdTime = 0;
  /** Last pointer position in canvas pixels. */
  pointer = { x: 0, y: 0 };

  private readonly keys = new Set<string>();
  private readonly keysPressed = new Set<string>();
  private pointerDown = false;
  private readonly activePointers = new Set<number>();
  private actionKeyDown = false;
  private wasHeld = false;
  private wasPointerHeld = false;
  private pointerTapSinceUpdate = false;
  /** A press started and ended between two `update()` calls; reported as a one-frame press. */
  private tapSinceUpdate = false;
  private readonly cleanup: Array<() => void> = [];

  constructor(
    private readonly target: HTMLElement,
    /** Keys that count as the main action, e.g. Space for one-touch games. */
    private readonly actionKeys: readonly string[] = ["Space"],
  ) {
    this.listen(target, "pointerdown", (e) => {
      this.activePointers.add((e as PointerEvent).pointerId);
      this.pointerDown = true;
      this.tapSinceUpdate = true;
      this.pointerTapSinceUpdate = true;
      this.setPointer(e as PointerEvent);
    });
    this.listen(target, "pointermove", (e) => this.setPointer(e as PointerEvent));
    // Hold stays on until every finger is up, so a second touch lifting does not drop it.
    const release = (e: Event) => {
      this.activePointers.delete((e as PointerEvent).pointerId);
      this.pointerDown = this.activePointers.size > 0;
    };
    this.listen(window, "pointerup", release);
    this.listen(window, "pointercancel", release);
    this.listen(window, "blur", () => this.clearAll());

    this.listen(window, "keydown", (e) => {
      const ev = e as KeyboardEvent;
      if (PAGE_SCROLL_KEYS.has(ev.code)) ev.preventDefault();
      if (!this.keys.has(ev.code)) this.keysPressed.add(ev.code);
      this.keys.add(ev.code);
      if (this.actionKeys.includes(ev.code)) {
        this.actionKeyDown = true;
        this.tapSinceUpdate = true;
      }
    });
    this.listen(window, "keyup", (e) => {
      const ev = e as KeyboardEvent;
      this.keys.delete(ev.code);
      if (this.actionKeys.includes(ev.code)) this.actionKeyDown = false;
    });
    // Stop the wheel scrolling the portal page around the game.
    this.listen(target, "wheel", (e) => e.preventDefault(), { passive: false });
    target.style.touchAction = "none";
  }

  /** Call once per frame before game logic reads input. */
  update(dtSeconds: number): void {
    // A tap shorter than one frame would otherwise vanish: pointerup clears
    // pointerDown before the frame samples it. Latch it for one frame.
    const now = this.pointerDown || this.actionKeyDown || this.tapSinceUpdate;
    this.tapSinceUpdate = false;
    this.pressed = now && !this.wasHeld;
    this.released = !now && this.wasHeld;
    this.held = now;
    this.holdTime = now ? this.holdTime + dtSeconds : 0;
    this.wasHeld = now;
    const pointerNow = this.pointerDown || this.pointerTapSinceUpdate;
    this.pointerTapSinceUpdate = false;
    this.pointerPressed = pointerNow && !this.wasPointerHeld;
    this.wasPointerHeld = pointerNow;
  }

  /** Call at the end of the frame to clear one-frame key events. */
  endFrame(): void {
    this.keysPressed.clear();
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  destroy(): void {
    for (const off of this.cleanup) off();
    this.cleanup.length = 0;
  }

  private setPointer(e: PointerEvent): void {
    const rect = this.target.getBoundingClientRect();
    this.pointer.x = e.clientX - rect.left;
    this.pointer.y = e.clientY - rect.top;
  }

  private clearAll(): void {
    this.activePointers.clear();
    this.pointerDown = false;
    this.actionKeyDown = false;
    this.keys.clear();
  }

  private listen(
    el: EventTarget,
    type: string,
    fn: (e: Event) => void,
    opts?: AddEventListenerOptions,
  ): void {
    el.addEventListener(type, fn, opts);
    this.cleanup.push(() => el.removeEventListener(type, fn, opts));
  }
}

const PAGE_SCROLL_KEYS = new Set([
  "Space",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
]);
