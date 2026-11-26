import { describe, expect, it, vi } from "vitest";
import { GameAudio } from "./audio";

describe("GameAudio samples", () => {
  it("playSample returns false until a sample is loaded and the context exists", () => {
    const audio = new GameAudio();
    expect(audio.playSample("move")).toBe(false);
  });

  it("playSampleLoop returns null until a sample is loaded and the context exists", () => {
    const audio = new GameAudio();
    expect(audio.playSampleLoop("music")).toBeNull();
  });

  it("playSampleLoop loops through the master gain and stop fades out once", () => {
    const param = () => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
    const sources: { loop: boolean; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: (n: unknown) => unknown }[] = [];
    const node = () => ({ connect: (n: unknown) => n, gain: param() });
    const ctx = {
      currentTime: 2,
      createGain: node,
      createBufferSource: () => {
        const s = { loop: false, buffer: null as unknown, start: vi.fn(), stop: vi.fn(), connect: (n: unknown) => n };
        sources.push(s);
        return s;
      },
    };
    const audio = new GameAudio();
    const inner = audio as unknown as { ctx: unknown; master: unknown; samples: Map<string, unknown> };
    inner.ctx = ctx;
    inner.master = node();
    inner.samples.set("music", {});
    const handle = audio.playSampleLoop("music", 0.3, 2);
    expect(handle).not.toBeNull();
    expect(sources).toHaveLength(1);
    expect(sources[0]!.loop).toBe(true);
    expect(sources[0]!.start).toHaveBeenCalledOnce();
    handle!.stop(1);
    handle!.stop(1);
    expect(sources[0]!.stop).toHaveBeenCalledOnce();
    expect(sources[0]!.stop.mock.calls[0]![0]).toBeGreaterThan(3);
  });

  it("loadSample ignores a missing file and leaves the fallback in charge", async () => {
    const audio = new GameAudio();
    await audio.loadSample("move", "./does-not-exist.ogg");
    expect(audio.playSample("move")).toBe(false);
  });
});
