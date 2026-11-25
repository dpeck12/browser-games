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
