import type { MusicConfig } from "@bg/core";

/**
 * Cinderdeck: tense, about 90 bpm, low strings and a muted drum (feel profile: dark, untimed, session-based).
 * Phrygian for the dread, a slow bass, drums only when the energy is raised (when a fight turns bad or at the boss).
 * Generated in code through the shared music system, so there is no sample licence to track.
 */
export const CINDERDECK_MUSIC: MusicConfig = {
  name: "cinderdeck",
  root: 38, // D2
  mode: "phrygian",
  bpm: 90,
  progression: [0, 1, 0, 5],
  barsPerChord: 2,
  seed: 4242,
  energy: 0.3,
  volume: 0.17,
  layers: {
    pad: { wave: "sawtooth", minEnergy: 0, gain: 0.35, attack: 1.4, release: 1.8, filterHz: 650, detune: 8 },
    bass: { wave: "triangle", minEnergy: 0.15, gain: 0.55, transpose: -12, attack: 0.03, release: 0.5, filterHz: 420, density: 0.5 },
    melody: { wave: "sine", minEnergy: 0.5, gain: 0.26, transpose: 12, attack: 0.05, release: 0.9, filterHz: 1800, density: 0.25 },
  },
  drums: { minEnergy: 0.45, gain: 0.4, kickSteps: [0, 8], hatSteps: [4, 12], hatChance: 0.4 },
};
