import type { MusicConfig, SoundSpec } from "@bg/core";

/** Hearthwick sounds. Synthesised, so there is nothing to license. Wooden and woolly: short sine and triangle taps. */
export const SFX = {
  /** A tile is picked up. */
  select: { wave: "sine", from: 520, to: 600, duration: 0.05, volume: 0.16 } satisfies SoundSpec,
  /** A swap slides. */
  swap: { wave: "triangle", from: 300, to: 220, duration: 0.09, volume: 0.22 } satisfies SoundSpec,
  /** A swap that makes nothing: a low double tap, played twice by the scene. */
  invalid: { wave: "triangle", from: 170, to: 150, duration: 0.07, volume: 0.2 } satisfies SoundSpec,
  /** A match. The scene steps its pitch up one rung per cascade step (cap 8). */
  match: { wave: "sine", from: 440, to: 440, duration: 0.2, volume: 0.28 } satisfies SoundSpec,
  /** A bonus tile is made. */
  chime: { wave: "sine", from: 880, to: 1320, duration: 0.35, volume: 0.24 } satisfies SoundSpec,
  /** A rope, bell or hearth goes off. */
  whoosh: { wave: "sawtooth", from: 320, to: 70, duration: 0.3, volume: 0.28, noise: 0.5 } satisfies SoundSpec,
  /** Frost cracks. */
  thaw: { wave: "square", from: 1400, to: 600, duration: 0.09, volume: 0.1, noise: 0.6 } satisfies SoundSpec,
  /** A lantern reaches the bottom. */
  lantern: { wave: "triangle", from: 660, to: 990, duration: 0.3, volume: 0.24 } satisfies SoundSpec,
  /** Level cleared: the scene plays it as three rising notes. */
  win: { wave: "triangle", from: 520, to: 1040, duration: 0.5, volume: 0.32 } satisfies SoundSpec,
  /** A building is lit: a warm low chord root. */
  lit: { wave: "sine", from: 196, to: 196, duration: 1.1, volume: 0.3 } satisfies SoundSpec,
  /** Out of moves: one soft low note. */
  fail: { wave: "sine", from: 150, to: 120, duration: 0.7, volume: 0.22 } satisfies SoundSpec,
  /** A booster or the reward. */
  coin: { wave: "triangle", from: 700, to: 1050, duration: 0.18, volume: 0.22 } satisfies SoundSpec,
};

/**
 * Hearthwick's music: slow (70 bpm), soft plucked and felted tones, pentatonic-leaning major. Written from music-theory rules,
 * not chosen by ear: a person has to listen and approve or change it before release (docs/music.md).
 * Melody sits E3 to B4 (transpose 0, filter 1600 Hz) after Dan said "too high pitched" (3 Dec 2026, #313); was transpose 24, 2200 Hz.
 */
export const HEARTHWICK_MUSIC: MusicConfig = {
  name: "hearthwick",
  root: 52, // E3
  mode: "major",
  bpm: 70,
  progression: [0, 5, 3, 4],
  barsPerChord: 2,
  seed: 4141,
  energy: 0.3,
  volume: 0.16,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.55, attack: 1.4, release: 2, filterHz: 1100, detune: 5 },
    melody: { wave: "triangle", minEnergy: 0.15, gain: 0.32, transpose: 0, attack: 0.02, release: 1.1, filterHz: 1600, density: 0.3 },
    bass: { wave: "sine", minEnergy: 0.25, gain: 0.4, transpose: -12, attack: 0.05, release: 0.8, filterHz: 420, density: 0 },
  },
};
