import type { SoundSpec } from "@bg/core";

/** Scrapyard Climb sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** Gas pressed: a short rev blip (one-shot, never looped). */
  engine: { wave: "sawtooth", from: 70, to: 120, duration: 0.14, volume: 0.16, noise: 0.25, attack: 0.02 } satisfies SoundSpec,
  /** Booster lights: a short rush. */
  boost: { wave: "sine", from: 200, to: 600, duration: 0.3, volume: 0.25, noise: 0.7, attack: 0.08 } satisfies SoundSpec,
  /** Wheels come down after a jump: a dull thump (volume scales with airtime). */
  landing: { wave: "triangle", from: 150, to: 60, duration: 0.14, volume: 0.35, noise: 0.35 } satisfies SoundSpec,
  /** Head hits the ground or the truck flips: crunch. */
  crash: { wave: "sawtooth", from: 180, to: 35, duration: 0.5, volume: 0.5, noise: 0.7 } satisfies SoundSpec,
  /** Ran out of speed: a soft sag. */
  stuck: { wave: "triangle", from: 300, to: 110, duration: 0.4, volume: 0.25 } satisfies SoundSpec,
  /** A part bought in the garage: coin-like click. */
  buy: { wave: "square", from: 660, to: 990, duration: 0.12, volume: 0.22 } satisfies SoundSpec,
  /** Course finished. */
  finish: { wave: "triangle", from: 520, to: 1040, duration: 0.55, volume: 0.4 } satisfies SoundSpec,
  /** Passed the previous best distance: a bright chime. */
  star: { wave: "sine", from: 880, to: 1760, duration: 0.25, volume: 0.28 } satisfies SoundSpec,
};

/** Landing volume multiplier: a longer jump lands harder, 0.5 to 1. */
export function landingVolume(airtime: number): number {
  return Math.max(0.5, Math.min(1, 0.5 + airtime * 0.5));
}
