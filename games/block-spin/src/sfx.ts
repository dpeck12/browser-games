import type { SoundSpec } from "@bg/core";

/** Block Spin sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** A piece lands on the board: a short wooden thunk. */
  place: { wave: "triangle", from: 240, to: 130, duration: 0.09, volume: 0.35, noise: 0.25 } satisfies SoundSpec,
  /** A row lights up before it clears. Pitch it up for each extra row. */
  clear: { wave: "sine", from: 660, to: 990, duration: 0.2, volume: 0.32 } satisfies SoundSpec,
  /** The board turns a quarter turn. */
  turn: { wave: "sine", from: 180, to: 480, duration: 0.3, volume: 0.28, noise: 0.6, attack: 0.1 } satisfies SoundSpec,
  /** No room left, new best. */
  win: { wave: "triangle", from: 520, to: 1040, duration: 0.5, volume: 0.38 } satisfies SoundSpec,
  /** No room left. */
  lose: { wave: "triangle", from: 360, to: 110, duration: 0.55, volume: 0.35 } satisfies SoundSpec,
};
