import type { GameAudio } from "@bg/core";
import { describe, expect, it, vi } from "vitest";
import { SFX, playCue, type Cue } from "./sfx";

describe("Floppy Knights sound cues (#163)", () => {
  const cues: Cue[] = [
    { kind: "swing" },
    { kind: "swing", own: false },
    { kind: "hit", head: false, blocked: false },
    { kind: "hit", head: true, blocked: false },
    { kind: "hit", head: false, blocked: true },
    { kind: "brace" },
    { kind: "round", won: true },
    { kind: "round", won: false },
    { kind: "advance" },
  ];

  it("every cue plays exactly one sound through GameAudio, without throwing", () => {
    for (const cue of cues) {
      const play = vi.fn();
      expect(() => playCue({ play } as unknown as GameAudio, cue)).not.toThrow();
      expect(play).toHaveBeenCalledTimes(1);
    }
  });

  it("the cue table is complete and every spec is valid", () => {
    for (const k of ["swing", "hit", "headHit", "blocked", "brace", "roundWon", "roundLost", "advance"] as const) {
      const s = SFX[k];
      expect(s.duration).toBeGreaterThan(0);
      expect(s.from).toBeGreaterThan(0);
      expect(s.to).toBeGreaterThan(0);
      expect(s.volume ?? 0.5).toBeLessThanOrEqual(1);
    }
  });

  it("picks the sound by head and block, and won vs lost", () => {
    const sound = (cue: Cue) => {
      const play = vi.fn();
      playCue({ play } as unknown as GameAudio, cue, () => 0.5);
      return play.mock.calls[0]![0];
    };
    expect(sound({ kind: "hit", head: true, blocked: false })).toBe(SFX.headHit);
    expect(sound({ kind: "hit", head: false, blocked: false })).toBe(SFX.hit);
    expect(sound({ kind: "hit", head: true, blocked: true })).toBe(SFX.blocked);
    expect(sound({ kind: "round", won: true })).toBe(SFX.roundWon);
    expect(sound({ kind: "round", won: false })).toBe(SFX.roundLost);
  });

  it("the rival's swing is quieter than yours", () => {
    const play = vi.fn();
    playCue({ play } as unknown as GameAudio, { kind: "swing", own: false }, () => 0.5);
    expect(play.mock.calls[0]![1].volume).toBeLessThan(1);
  });
});
