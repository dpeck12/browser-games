import { describe, expect, it } from "vitest";
import { SFX } from "./sfx";

describe("cue table", () => {
  it("has the four cues with sane specs", () => {
    expect(Object.keys(SFX).sort()).toEqual(["crash", "finish", "start", "tap"]);
    for (const s of Object.values(SFX)) {
      expect(s.duration).toBeGreaterThan(0);
      expect(s.volume).toBeGreaterThan(0);
      expect(s.volume).toBeLessThanOrEqual(1);
      expect(s.from).toBeGreaterThan(0);
    }
  });
});
