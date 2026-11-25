import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";
import type { GameAudio } from "./audio";
import { MuteButton } from "./mute-button";

function fakeAudio() {
  const a = {
    muted: false,
    toggleMute() {
      a.muted = !a.muted;
      return a.muted;
    },
  };
  return a as unknown as GameAudio & { muted: boolean };
}

describe("MuteButton", () => {
  it("hit-tests its rectangle and toggles the audio", () => {
    const audio = fakeAudio();
    const b = new MuteButton(audio);
    b.place(100, 20);
    expect(b.contains({ x: 110, y: 30 })).toBe(true);
    expect(b.contains({ x: 99, y: 30 })).toBe(false);
    expect(b.toggle()).toBe(true);
    expect(audio.muted).toBe(true);
  });

  it("draws only inside its own square, muted or not (no stray line from the origin)", () => {
    const audio = fakeAudio();
    const b = new MuteButton(audio);
    b.place(1000, 400); // far from (0,0): a path joined to the origin would stretch the bounds there
    for (const muted of [false, true]) {
      audio.muted = muted;
      b.draw();
      const box = (b.root.children[0] as Container).getLocalBounds();
      expect(box.minX).toBeGreaterThanOrEqual(1000 - 1);
      expect(box.minY).toBeGreaterThanOrEqual(400 - 1);
      expect(box.maxX).toBeLessThanOrEqual(1060 + 1);
      expect(box.maxY).toBeLessThanOrEqual(460 + 1);
    }
  });

  it("draws the sound waves with plain line segments, never an arc (arcs left stray lines on a phone)", () => {
    const audio = fakeAudio();
    const b = new MuteButton(audio);
    b.place(100, 20);
    audio.muted = false;
    b.draw();
    const g = b.root.children[0] as unknown as {
      context: { instructions: { action: string; data: { path?: { instructions: { action: string }[] } } }[] };
    };
    const actions: string[] = [];
    for (const ins of g.context.instructions) {
      for (const p of ins.data?.path?.instructions ?? []) actions.push(p.action);
    }
    expect(actions).toContain("lineTo");
    expect(actions).not.toContain("arc");
    expect(actions).not.toContain("arcTo");
  });

  it("does not take taps while it or a parent is hidden", () => {
    const b = new MuteButton(fakeAudio());
    b.place(100, 20);
    const hud = new Container();
    hud.addChild(b.root);
    expect(b.contains({ x: 110, y: 30 })).toBe(true);
    hud.visible = false; // e.g. the title screen hides the whole HUD
    expect(b.contains({ x: 110, y: 30 })).toBe(false);
    hud.visible = true;
    b.root.visible = false;
    expect(b.contains({ x: 110, y: 30 })).toBe(false);
  });
});
