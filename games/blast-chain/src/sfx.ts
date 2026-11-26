import type { SoundSpec } from "@bg/core";

/** Blast Chain sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** A spark lands on an empty square (nothing happens). */
  dud: { wave: "square", from: 300, to: 220, duration: 0.07, volume: 0.18 } satisfies SoundSpec,
  /** The first bomb goes off. */
  boom: { wave: "sawtooth", from: 180, to: 45, duration: 0.45, volume: 0.5, noise: 0.7 } satisfies SoundSpec,
  /** Each later wave of the chain. Pitch it up the longer the chain runs. */
  chain: { wave: "sawtooth", from: 260, to: 70, duration: 0.3, volume: 0.4, noise: 0.6 } satisfies SoundSpec,
  /** Board cleared. */
  win: { wave: "triangle", from: 520, to: 1040, duration: 0.55, volume: 0.4 } satisfies SoundSpec,
};
