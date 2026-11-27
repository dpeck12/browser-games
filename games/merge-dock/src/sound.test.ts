import type { GameAudio } from "@bg/core";
import { describe, expect, it, vi } from "vitest";
import { DockSound, LEVELS, SAMPLE_FILES, loadDockSamples, mergeRate } from "./sound";

function fakeAudio(loopHandle: { stop: ReturnType<typeof vi.fn> } | null = { stop: vi.fn() }) {
  const playSample = vi.fn(() => true);
  const playSampleLoop = vi.fn(() => loopHandle);
  const loadSample = vi.fn(async () => undefined);
  return { audio: { playSample, playSampleLoop, loadSample } as unknown as GameAudio, playSample, playSampleLoop, loadSample, loopHandle };
}

describe("Merge Dock sound: recorded files only (Playgama 3.3.1 and 3.3.2)", () => {
  it("loads every cue at start-up through GameAudio with a relative URL, and leaves the 1.1 MB music for the first day", () => {
    const { audio, loadSample } = fakeAudio();
    loadDockSamples(audio);
    expect(loadSample.mock.calls.map((c) => String((c as unknown[])[0])).sort()).toEqual(Object.keys(SAMPLE_FILES).filter((n) => n !== "music").sort());
    const sound = new DockSound(audio);
    for (let i = 0; i < 20; i++) sound.update(0.1, "title");
    expect(loadSample).toHaveBeenCalledTimes(Object.keys(SAMPLE_FILES).length - 1);
    for (let i = 0; i < 20; i++) sound.update(0.1, "playing");
    expect(loadSample).toHaveBeenCalledTimes(Object.keys(SAMPLE_FILES).length);
    expect(loadSample.mock.calls.filter((c) => (c as unknown[])[0] === "music")).toEqual([["music", SAMPLE_FILES.music]]);
    for (const url of Object.values(SAMPLE_FILES)) expect(url).toMatch(/^\.\/(sfx|music)\/[a-z]+\.ogg$/);
  });

  it("the merge pop climbs with the crate tier", () => {
    const rates = [1, 2, 3, 4, 5, 6].map(mergeRate);
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeGreaterThan(rates[i - 1]!);
    expect(mergeRate(99)).toBe(mergeRate(8));
    expect(mergeRate(1)).toBeGreaterThan(0.85);
    expect(mergeRate(8)).toBeLessThan(1.4);
  });

  it("every cue plays one recorded sample through GameAudio (so mute and ad breaks cover it)", () => {
    const { audio, playSample } = fakeAudio();
    const s = new DockSound(audio);
    s.cue({ kind: "merge", tier: 3 });
    s.cue({ kind: "deliver" });
    s.cue({ kind: "ship-arrive" });
    s.cue({ kind: "sail", happy: true });
    s.cue({ kind: "sail", happy: false });
    s.cue({ kind: "lost" });
    expect(playSample.mock.calls as unknown[]).toEqual([
      ["pop", LEVELS.pop, mergeRate(3)],
      ["thunk", LEVELS.thunk, 1],
      ["horn", LEVELS.horn, 1],
      ["happy", LEVELS.happy, 1],
      ["sad", LEVELS.sad, 1],
      ["lost", LEVELS.lost, 1],
    ]);
  });

  it("music loops only while a day is played, and stops on other screens", () => {
    const { audio, playSample, playSampleLoop, loopHandle } = fakeAudio();
    const s = new DockSound(audio);
    for (let i = 0; i < 600; i++) s.update(0.1, "title");
    for (let i = 0; i < 600; i++) s.update(0.1, "paused");
    expect(playSample).not.toHaveBeenCalled();
    expect(playSampleLoop).not.toHaveBeenCalled();
    for (let i = 0; i < 300; i++) s.update(0.1, "playing");
    expect(playSampleLoop).toHaveBeenCalledOnce();
    expect((playSampleLoop.mock.calls[0] as unknown[])[0]).toBe("music");
    expect(playSample).not.toHaveBeenCalled();
    s.update(0.1, "paused");
    expect(loopHandle!.stop).toHaveBeenCalledOnce();
    // Back to play: a new loop starts.
    s.update(0.1, "playing");
    expect(playSampleLoop).toHaveBeenCalledTimes(2);
  });

  it("keeps trying to start the music until audio is unlocked and the file has decoded", () => {
    const { audio, playSampleLoop } = fakeAudio(null);
    const s = new DockSound(audio);
    for (let i = 0; i < 5; i++) s.update(0.1, "playing");
    expect(playSampleLoop).toHaveBeenCalledTimes(5);
  });

  it("fetches the music once, when the first day starts, not on the title screen", () => {
    const { audio, loadSample } = fakeAudio();
    const s = new DockSound(audio);
    s.update(0.1, "title");
    expect(loadSample).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) s.update(0.1, "playing");
    expect(loadSample.mock.calls).toEqual([["music", SAMPLE_FILES.music]]);
  });

  it("the mix keeps the music well under the cues", () => {
    for (const [name, level] of Object.entries(LEVELS)) expect(level, name).toBeLessThanOrEqual(1);
    expect(LEVELS.music).toBeLessThan(LEVELS.thunk / 2);
  });

  it("no source file synthesises sound or uses the procedural music player", () => {
    const files = import.meta.glob("./*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(5);
    for (const [name, text] of Object.entries(files)) {
      if (name.endsWith(".test.ts")) continue;
      expect(text, name).not.toMatch(/createOscillator|MusicPlayer|audio\.play\(|SoundSpec|TODO\(sound\)/);
    }
  });
});
