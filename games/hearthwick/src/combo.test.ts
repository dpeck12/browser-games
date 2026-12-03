import { describe, expect, it } from "vitest";
import { CHAIN_BASE_HZ, CHAIN_PITCH_CAP, CHAIN_WORDS, PENTATONIC, chainFx, chainHz, chainSemitones, chainWord } from "./combo";
import { COMBO_SFX } from "./sfx-combo";

describe("the chain pitch ladder", () => {
  it("climbs the pentatonic scale one rung per step and repeats the top rung after the cap", () => {
    const ladder = Array.from({ length: CHAIN_PITCH_CAP + 4 }, (_, i) => chainSemitones(i + 1));
    expect(ladder.slice(0, 7)).toEqual([0, 2, 4, 7, 9, 12, 14]);
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]!).toBeGreaterThanOrEqual(ladder[i - 1]!);
    expect(ladder.slice(CHAIN_PITCH_CAP)).toEqual([14, 14, 14, 14]);
  });

  it("only ever lands on a pentatonic note, so a chain stays pleasant", () => {
    for (let step = 1; step <= 40; step++) expect(PENTATONIC as readonly number[]).toContain(chainSemitones(step) % 12);
  });

  it("stays between the base note and 14 semitones above it, however long the chain", () => {
    const top = CHAIN_BASE_HZ * 2 ** (14 / 12);
    for (const step of [-3, 0, 1, 2, 7, 8, 20, 500]) {
      expect(chainHz(step)).toBeGreaterThanOrEqual(CHAIN_BASE_HZ);
      expect(chainHz(step)).toBeLessThanOrEqual(top + 1e-9);
    }
    expect(top).toBeLessThan(760);
  });

  it("keeps every combo sound at or below 1 kHz, the music's melody tops out at B4 (494 Hz)", () => {
    for (const spec of Object.values(COMBO_SFX)) {
      expect(Math.max(spec.from, spec.to)).toBeLessThanOrEqual(1000);
    }
  });
});

describe("chain words and effects", () => {
  it("shows Sweet at 3, Great at 4 and Wonderful from 5, and nothing below", () => {
    expect([1, 2, 3, 4, 5, 9].map(chainWord)).toEqual(["", "", "Sweet", "Great", "Wonderful", "Wonderful"]);
    expect(CHAIN_WORDS.length).toBe(3);
  });

  it("grows particles, size and shake with the step, and caps them", () => {
    const fx = [1, 2, 3, 4, 5, 6, 7, 12].map((s) => chainFx(s, false));
    for (let i = 1; i < fx.length; i++) {
      expect(fx[i]!.perTile).toBeGreaterThanOrEqual(fx[i - 1]!.perTile);
      expect(fx[i]!.sizeMax).toBeGreaterThanOrEqual(fx[i - 1]!.sizeMax);
      expect(fx[i]!.shake).toBeGreaterThanOrEqual(fx[i - 1]!.shake);
    }
    // Past the sixth step particles, size and shake stop growing.
    expect(fx[7]).toMatchObject({ perTile: fx[5]!.perTile, sizeMax: fx[5]!.sizeMax, shake: fx[5]!.shake });
    expect(Math.max(...fx.map((f) => f.shake))).toBeLessThanOrEqual(0.9);
  });

  it("adds a flash and a pause from step 4 and slow-mo from step 6", () => {
    expect(chainFx(3, false)).toMatchObject({ flash: 0, pause: 0, slow: 0 });
    expect(chainFx(4, false).flash).toBeGreaterThan(0);
    expect(chainFx(4, false).pause).toBeGreaterThan(0);
    expect(chainFx(5, false).slow).toBe(0);
    expect(chainFx(6, false).slow).toBeGreaterThan(0);
  });

  it("with reduced motion has no shake, flash, pause or slow-mo, but keeps the words", () => {
    for (const step of [2, 4, 6, 9]) {
      const fx = chainFx(step, true);
      expect(fx).toMatchObject({ shake: 0, flash: 0, pause: 0, slow: 0 });
      expect(fx.label).toBe(chainFx(step, false).label);
    }
    expect(chainFx(5, true).label).toBe("Wonderful!  x5");
    expect(chainFx(1, true).label).toBe("");
    expect(chainFx(2, true).label).toBe("x2");
  });
});
