import { MUSIC_PRESETS, SOUNDS, type GameAudio } from "@bg/core";
import { describe, expect, it, vi } from "vitest";
import { DockSound, SFX, TIDE_EVERY, mergePop } from "./sound";

function fakeAudio() {
  const play = vi.fn();
  return { audio: { play } as unknown as GameAudio, play };
}

describe("Merge Dock sound (#144)", () => {
  it("the merge pop climbs with the crate tier", () => {
    const pitches = [1, 2, 3, 4, 5, 6].map((t) => mergePop(t).from);
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]!).toBeGreaterThan(pitches[i - 1]!);
    expect(mergePop(99).from).toBe(mergePop(8).from);
  });

  it("every cue plays one sound through GameAudio (so mute and ad breaks cover it)", () => {
    const { audio, play } = fakeAudio();
    const s = new DockSound(audio);
    s.cue({ kind: "merge", tier: 3 });
    s.cue({ kind: "deliver" });
    s.cue({ kind: "ship-arrive" });
    s.cue({ kind: "sail", happy: true });
    s.cue({ kind: "sail", happy: false });
    s.cue({ kind: "lost" });
    expect(play.mock.calls.map((c) => c[0])).toEqual([mergePop(3), SFX.thunk, SFX.horn, SFX.happy, SFX.sad, SFX.lost]);
  });

  it("the tide swells every few seconds while a day is played, and never on other screens", () => {
    const { audio, play } = fakeAudio();
    const s = new DockSound(audio);
    for (let i = 0; i < 600; i++) s.update(0.1, "title");
    for (let i = 0; i < 600; i++) s.update(0.1, "paused");
    expect(play).not.toHaveBeenCalled();
    // The music is not exercised here (it needs a real audio context); only the tide is counted.
    const swells = () => play.mock.calls.filter((c) => c[0] === SFX.tide).length;
    try {
      for (let i = 0; i < 300; i++) s.update(0.1, "playing");
    } catch {
      /* the music player needs Web Audio; ignore it in this environment */
    }
    expect(swells()).toBeGreaterThanOrEqual(Math.floor(30 / TIDE_EVERY) - 1);
  });

  it("levels match Ringhop: same music bed volume, and no cue louder than the core fallback sounds", () => {
    expect(MUSIC_PRESETS.mergeDock.volume).toBe(MUSIC_PRESETS.ringhop.volume);
    const loudestCore = Math.max(...Object.values(SOUNDS).map((x) => x.volume ?? 1));
    for (const [name, spec] of Object.entries(SFX)) expect(spec.volume, name).toBeLessThanOrEqual(loudestCore);
    expect(mergePop(8).volume).toBeLessThanOrEqual(loudestCore);
    // The tide is background: much quieter than any event cue.
    expect(SFX.tide.volume).toBeLessThan(SFX.thunk.volume / 3);
  });

  it("no source file has a TODO(sound) left", () => {
    const files = import.meta.glob("./*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(5);
    for (const [name, text] of Object.entries(files)) if (!name.endsWith(".test.ts")) expect(text, name).not.toContain("TODO(sound)");
  });
});
