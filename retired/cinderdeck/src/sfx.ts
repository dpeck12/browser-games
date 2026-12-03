import type { SoundSpec } from "@bg/core";

/** Cinderdeck sounds. Synthesised in code, so there is no sample licence to track; edit by ear at sfxr.me. */
export const SFX = {
  /** A card is raised: a paper slide. */
  raise: { wave: "triangle", from: 520, to: 700, duration: 0.07, volume: 0.14, noise: 0.5 } satisfies SoundSpec,
  /** An attack lands: a metal strike. Pitch is raised a step per attack in a turn by the caller. */
  strike: { wave: "square", from: 420, to: 160, duration: 0.12, volume: 0.3, noise: 0.35 } satisfies SoundSpec,
  /** Block gained: a clink. */
  block: { wave: "sine", from: 1400, to: 1100, duration: 0.14, volume: 0.22 } satisfies SoundSpec,
  /** Burn applied: a soft whoosh. */
  burn: { wave: "sawtooth", from: 300, to: 700, duration: 0.3, volume: 0.14, noise: 0.8, attack: 0.05 } satisfies SoundSpec,
  /** Damage taken: a low thump. */
  hurt: { wave: "sine", from: 140, to: 50, duration: 0.25, volume: 0.5, noise: 0.25 } satisfies SoundSpec,
  /** An enemy swings and your block takes it. */
  guarded: { wave: "triangle", from: 900, to: 600, duration: 0.1, volume: 0.2 } satisfies SoundSpec,
  /** Block broken: glass cracks. */
  crack: { wave: "square", from: 1800, to: 500, duration: 0.18, volume: 0.2, noise: 0.7 } satisfies SoundSpec,
  /** An enemy falls: a low chime. */
  kill: { wave: "triangle", from: 392, to: 262, duration: 0.35, volume: 0.3 } satisfies SoundSpec,
  /** A card is chosen as a reward: a soft thud. */
  pick: { wave: "sine", from: 220, to: 110, duration: 0.16, volume: 0.35 } satisfies SoundSpec,
  /** Heal. */
  heal: { wave: "sine", from: 520, to: 780, duration: 0.25, volume: 0.22 } satisfies SoundSpec,
  /** Junk lands in the discard. */
  junk: { wave: "sawtooth", from: 180, to: 120, duration: 0.15, volume: 0.18, noise: 0.6 } satisfies SoundSpec,
  /** The run is won: a rising chord. */
  win: { wave: "triangle", from: 392, to: 784, duration: 0.8, volume: 0.4, attack: 0.05 } satisfies SoundSpec,
  /** The run is lost: one low note. */
  lose: { wave: "sawtooth", from: 110, to: 55, duration: 0.9, volume: 0.35, noise: 0.2 } satisfies SoundSpec,
  /** The enemy turn begins: a short low tick. */
  turn: { wave: "sine", from: 200, to: 160, duration: 0.08, volume: 0.15 } satisfies SoundSpec,
  /** A vault card unlocks. */
  unlock: { wave: "triangle", from: 520, to: 1040, duration: 0.4, volume: 0.3 } satisfies SoundSpec,
};
