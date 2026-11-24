import { describe, expect, it } from "vitest";
import { GameAudio } from "./audio";

describe("GameAudio samples", () => {
  it("playSample returns false until a sample is loaded and the context exists", () => {
    const audio = new GameAudio();
    expect(audio.playSample("move")).toBe(false);
  });

  it("loadSample ignores a missing file and leaves the fallback in charge", async () => {
    const audio = new GameAudio();
    await audio.loadSample("move", "./does-not-exist.ogg");
    expect(audio.playSample("move")).toBe(false);
  });
});
