import type { SoundSpec } from "@bg/core";
import { CHAIN_BASE_HZ } from "./combo";

/**
 * Sounds added for the escalating feedback (#314). Kept out of sfx.ts. Every pitch stays at or below about 1 kHz so nothing
 * sits above the music's melody range by more than an octave (the melody runs E3 to B4, 165 to 494 Hz).
 */
export const COMBO_SFX = {
  /** The match note; the scene plays it at the chain's pitch ratio (`chainHz(step) / CHAIN_BASE_HZ`). */
  note: { wave: "sine", from: CHAIN_BASE_HZ, to: CHAIN_BASE_HZ, duration: 0.22, volume: 0.26 } satisfies SoundSpec,
  /** A word appears (Sweet, Great, Wonderful): two soft rising notes' worth in one slide. */
  word: { wave: "triangle", from: 392, to: 588, duration: 0.28, volume: 0.2 } satisfies SoundSpec,
  /** Two bonus tiles swapped together. */
  combo: { wave: "sawtooth", from: 240, to: 55, duration: 0.45, volume: 0.3, noise: 0.5 } satisfies SoundSpec,
  /** A lucky tile cleared. */
  lucky: { wave: "triangle", from: 523, to: 784, duration: 0.45, volume: 0.24 } satisfies SoundSpec,
  /** A decoration dropped. */
  decor: { wave: "sine", from: 392, to: 784, duration: 0.6, volume: 0.22 } satisfies SoundSpec,
};
