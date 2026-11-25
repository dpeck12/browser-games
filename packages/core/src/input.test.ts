import { beforeEach, describe, expect, it } from "vitest";
import { Input } from "./input";

/** A minimal fake of the DOM bits Input touches, so it can run under Node. */
function makeInput() {
  const target = Object.assign(new EventTarget(), {
    style: {} as Record<string, string>,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  }) as unknown as HTMLElement;
  const input = new Input(target);
  return { input, target };
}

const fire = (t: EventTarget, type: string, pointerId?: number) => {
  const e = new Event(type);
  if (pointerId !== undefined) Object.assign(e, { pointerId });
  t.dispatchEvent(e);
};

describe("Input press latching", () => {
  beforeEach(() => {
    (globalThis as { window?: EventTarget }).window = new EventTarget();
  });

  it("reports a press that starts and ends between two frames as one pressed frame", () => {
    const { input, target } = makeInput();
    input.update(1 / 60); // idle frame
    fire(target, "pointerdown");
    fire(window, "pointerup"); // released before the next frame samples input
    input.update(1 / 60);
    expect(input.pressed).toBe(true);
    expect(input.held).toBe(true);
    input.update(1 / 60);
    expect(input.pressed).toBe(false);
    expect(input.released).toBe(true);
  });

  it("does not invent a press when nothing happened", () => {
    const { input } = makeInput();
    input.update(1 / 60);
    input.update(1 / 60);
    expect(input.pressed).toBe(false);
    expect(input.held).toBe(false);
  });

  it("latches a quick action-key tap the same way", () => {
    const { input } = makeInput();
    input.update(1 / 60);
    const keydown = Object.assign(new Event("keydown"), { code: "Space" });
    const keyup = Object.assign(new Event("keyup"), { code: "Space" });
    window.dispatchEvent(keydown);
    window.dispatchEvent(keyup);
    input.update(1 / 60);
    expect(input.pressed).toBe(true);
  });
});

describe("Input pointerPressed", () => {
  beforeEach(() => {
    (globalThis as { window?: EventTarget }).window = new EventTarget();
  });

  it("is false for an action-key press and true for a pointer press", () => {
    const { input, target } = makeInput();
    input.update(1 / 60);
    window.dispatchEvent(Object.assign(new Event("keydown"), { code: "Space" }));
    window.dispatchEvent(Object.assign(new Event("keyup"), { code: "Space" }));
    input.update(1 / 60);
    expect(input.pressed).toBe(true);
    expect(input.pointerPressed).toBe(false);

    fire(target, "pointerdown", 1);
    fire(window, "pointerup", 1);
    input.update(1 / 60);
    expect(input.pointerPressed).toBe(true);
    input.update(1 / 60);
    expect(input.pointerPressed).toBe(false);
  });
});

describe("Input multi-touch", () => {
  beforeEach(() => {
    (globalThis as { window?: EventTarget }).window = new EventTarget();
  });

  it("stays held until every finger is up", () => {
    const { input, target } = makeInput();
    fire(target, "pointerdown", 1);
    fire(target, "pointerdown", 2);
    input.update(1 / 60);
    fire(window, "pointerup", 2);
    input.update(1 / 60);
    expect(input.held).toBe(true);
    fire(window, "pointerup", 1);
    input.update(1 / 60);
    expect(input.held).toBe(false);
  });
});
