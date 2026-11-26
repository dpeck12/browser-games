import type { SoundSpec } from "@bg/core";

/** Isle Rivals sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** Your squad leaves a town: a short rising whoosh. */
  send: { wave: "sine", from: 260, to: 520, duration: 0.14, volume: 0.22, noise: 0.35, attack: 0.02 } satisfies SoundSpec,
  /** Your squad reaches a town and does not take it (reinforces, or loses the fight): a soft thud. */
  arrive: { wave: "triangle", from: 300, to: 170, duration: 0.09, volume: 0.22, noise: 0.2 } satisfies SoundSpec,
  /** You take an island. */
  capture: { wave: "triangle", from: 500, to: 900, duration: 0.25, volume: 0.35 } satisfies SoundSpec,
  /** The rival takes one of your islands. */
  lost: { wave: "sawtooth", from: 260, to: 90, duration: 0.3, volume: 0.32, noise: 0.3 } satisfies SoundSpec,
  /** Match won. */
  win: { wave: "triangle", from: 520, to: 1040, duration: 0.55, volume: 0.4 } satisfies SoundSpec,
  /** Match lost. */
  lose: { wave: "triangle", from: 360, to: 110, duration: 0.6, volume: 0.35 } satisfies SoundSpec,
  /** You select one of your towns. */
  select: { wave: "square", from: 660, to: 880, duration: 0.05, volume: 0.18 } satisfies SoundSpec,
};
