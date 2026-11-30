import type { SoundSpec } from "@bg/core";

/** Tidal Merge sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** A piece leaves the dropper: a soft plop. */
  drop: { wave: "sine", from: 520, to: 260, duration: 0.09, volume: 0.28 } satisfies SoundSpec,
  /** Two pieces become one. Play with a pitch that rises with the tier. */
  merge: { wave: "sine", from: 420, to: 760, duration: 0.16, volume: 0.32 } satisfies SoundSpec,
  /** Two top-tier pieces vanish for the bonus. */
  big: { wave: "triangle", from: 520, to: 1320, duration: 0.6, volume: 0.42, attack: 0.02 } satisfies SoundSpec,
  /** The pile stayed over the line: a low gurgle. */
  over: { wave: "sine", from: 320, to: 70, duration: 0.7, volume: 0.4, noise: 0.35 } satisfies SoundSpec,
  /** Button taps. */
  click: { wave: "square", from: 900, to: 700, duration: 0.05, volume: 0.2 } satisfies SoundSpec,
};

/** Pitch multiplier for a merge into `tier` (0-9): higher tiers sound higher, one whole tone apart. */
export const mergePitch = (tier: number): number => 2 ** ((tier * 2) / 12);
