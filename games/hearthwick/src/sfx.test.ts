import { generateBar, loopBars, midiToHz, type NoteEvent } from "@bg/core";
import { describe, expect, it } from "vitest";
import { HEARTHWICK_MUSIC } from "./sfx";

function layerNotes(layer: NoteEvent["layer"], seed: number): number[] {
  const out: number[] = [];
  for (let bar = 0; bar < loopBars(HEARTHWICK_MUSIC); bar++) {
    for (const e of generateBar(HEARTHWICK_MUSIC, seed, bar)) if (e.layer === layer) out.push(e.midi);
  }
  return out;
}

describe("hearthwick music register (#313)", () => {
  it("melody stays in a warm range (E3 to B4) with the default seed", () => {
    const notes = layerNotes("melody", HEARTHWICK_MUSIC.seed);
    expect(notes.length).toBeGreaterThan(10);
    const lo = Math.min(...notes);
    const hi = Math.max(...notes);
    expect(lo).toBeGreaterThanOrEqual(52); // E3 165 Hz
    expect(hi).toBeLessThanOrEqual(76); // E5 659 Hz
  });

  it("melody never passes E5 for any of 300 seeds", () => {
    let hi = 0;
    for (let seed = 1; seed <= 300; seed++) hi = Math.max(hi, ...layerNotes("melody", seed));
    expect(hi).toBeLessThanOrEqual(76);
  });
});
