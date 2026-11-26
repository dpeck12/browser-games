import type { SoundSpec } from "@bg/core";

/** Hold Still sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** The auto-attack fires (played on every third shot so it does not buzz). */
  shoot: { wave: "square", from: 880, to: 520, duration: 0.06, volume: 0.14 } satisfies SoundSpec,
  /** An enemy touches the player. */
  hurt: { wave: "sawtooth", from: 200, to: 60, duration: 0.28, volume: 0.45, noise: 0.5 } satisfies SoundSpec,
  /** A gem is picked up. */
  gem: { wave: "sine", from: 900, to: 1350, duration: 0.08, volume: 0.2 } satisfies SoundSpec,
  /** The nova upgrade goes off. */
  nova: { wave: "sine", from: 140, to: 520, duration: 0.35, volume: 0.35, noise: 0.5, attack: 0.04 } satisfies SoundSpec,
  /** Level up. */
  levelup: { wave: "triangle", from: 440, to: 880, duration: 0.3, volume: 0.32 } satisfies SoundSpec,
  /** An upgrade card is chosen. */
  pick: { wave: "square", from: 660, to: 990, duration: 0.1, volume: 0.22 } satisfies SoundSpec,
  /** An enemy dies (played quietly; kills can come in bunches). */
  kill: { wave: "triangle", from: 300, to: 120, duration: 0.07, volume: 0.12 } satisfies SoundSpec,
  /** The boss arrives: a low horn. */
  boss: { wave: "sawtooth", from: 90, to: 60, duration: 0.9, volume: 0.45, noise: 0.15, attack: 0.08 } satisfies SoundSpec,
  /** Survived the whole run. */
  win: { wave: "triangle", from: 520, to: 1040, duration: 0.55, volume: 0.4 } satisfies SoundSpec,
  /** Overrun. */
  dead: { wave: "sawtooth", from: 330, to: 55, duration: 0.7, volume: 0.4, noise: 0.3 } satisfies SoundSpec,
};
