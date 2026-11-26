import type { MusicConfig } from "./music-theory";

/**
 * Generated presets, one per game. They were written from music-theory rules,
 * not by ear: a person has to listen and approve or change them before release
 * (see docs/music.md). All timbres are sine/triangle through low-pass filters.
 */

/** Calm orbit arcade: slow, airy, lydian. */
export const RINGHOP_MUSIC: MusicConfig = {
  name: "ringhop",
  root: 50, // D3
  mode: "lydian",
  bpm: 78,
  progression: [0, 4, 5, 3],
  barsPerChord: 2,
  seed: 1101,
  energy: 0.4,
  volume: 0.2,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.7, transpose: 0, attack: 1.2, release: 1.8, filterHz: 1400, detune: 6 },
    bass: { wave: "sine", minEnergy: 0.2, gain: 0.55, transpose: -12, attack: 0.04, release: 0.6, filterHz: 500, density: 0.2 },
    arp: { wave: "triangle", minEnergy: 0.35, gain: 0.3, transpose: 24, attack: 0.02, release: 0.5, filterHz: 2200, density: 0.55 },
    melody: { wave: "sine", minEnergy: 0.6, gain: 0.35, transpose: 24, attack: 0.05, release: 0.9, filterHz: 2600, density: 0.4 },
  },
};

/** Soft puzzle: pentatonic, slow, mostly pads and a sparse bell-like melody. */
export const BEAM_BLEND_MUSIC: MusicConfig = {
  name: "beam-blend",
  root: 53, // F3
  mode: "major",
  bpm: 66,
  progression: [0, 5, 3, 4],
  barsPerChord: 2,
  seed: 2202,
  energy: 0.3,
  volume: 0.18,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.5, attack: 1.6, release: 2.2, filterHz: 900, detune: 8 },
    melody: { wave: "sine", minEnergy: 0.15, gain: 0.4, transpose: 24, attack: 0.03, release: 1.2, filterHz: 2400, density: 0.35 },
    bass: { wave: "sine", minEnergy: 0.5, gain: 0.45, transpose: -12, attack: 0.08, release: 0.9, filterHz: 400, density: 0 },
    arp: { wave: "sine", minEnergy: 0.7, gain: 0.25, transpose: 24, attack: 0.02, release: 0.8, filterHz: 2000, density: 0.4 },
  },
};

/** Cheerful harbour sim: major, bouncy, light swing and soft drums. */
export const MERGE_DOCK_MUSIC: MusicConfig = {
  name: "merge-dock",
  root: 55, // G3
  mode: "major",
  bpm: 104,
  progression: [0, 4, 5, 3],
  barsPerChord: 1,
  seed: 3303,
  swing: 0.35,
  energy: 0.5,
  volume: 0.2,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.4, attack: 0.3, release: 0.6, filterHz: 1500 },
    bass: { wave: "triangle", minEnergy: 0.1, gain: 0.6, transpose: -12, attack: 0.01, release: 0.25, filterHz: 700, density: 0.5 },
    arp: { wave: "triangle", minEnergy: 0.3, gain: 0.35, transpose: 12, attack: 0.01, release: 0.2, filterHz: 2600, density: 0.75 },
    melody: { wave: "sine", minEnergy: 0.55, gain: 0.4, transpose: 24, attack: 0.02, release: 0.4, filterHz: 3000, density: 0.55 },
  },
  drums: { minEnergy: 0.45, gain: 0.5, kickSteps: [0, 8], hatSteps: [2, 6, 10, 14], hatChance: 0.85 },
};

/** Tense tower defence: phrygian, pulsing bass, drums come in with energy. */
export const RING_KEEP_MUSIC: MusicConfig = {
  name: "ring-keep",
  root: 45, // A2
  mode: "phrygian",
  bpm: 112,
  progression: [0, 1, 0, 5],
  barsPerChord: 1,
  seed: 4404,
  energy: 0.3,
  volume: 0.2,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.5, transpose: 0, attack: 0.5, release: 0.8, filterHz: 800, detune: 10 },
    bass: { wave: "triangle", minEnergy: 0, gain: 0.65, transpose: -12, attack: 0.01, release: 0.2, filterHz: 450, density: 0.7 },
    arp: { wave: "triangle", minEnergy: 0.4, gain: 0.3, transpose: 24, attack: 0.005, release: 0.15, filterHz: 1800, density: 0.9 },
    melody: { wave: "sine", minEnergy: 0.7, gain: 0.35, transpose: 24, attack: 0.02, release: 0.3, filterHz: 2200, density: 0.45 },
  },
  drums: { minEnergy: 0.25, gain: 0.55, kickSteps: [0, 4, 8, 12], hatSteps: [2, 6, 10, 14, 15], hatChance: 0.7 },
};

/** Gentle idle colony: mixolydian, very slow, sparse and warm. */
export const PEBBLE_COLONY_MUSIC: MusicConfig = {
  name: "pebble-colony",
  root: 52, // E3
  mode: "mixolydian",
  bpm: 60,
  progression: [0, 3, 0, 4, 5],
  barsPerChord: 2,
  seed: 5505,
  energy: 0.3,
  volume: 0.17,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.65, attack: 2, release: 2.5, filterHz: 1100, detune: 5 },
    melody: { wave: "triangle", minEnergy: 0.1, gain: 0.3, transpose: 12, attack: 0.04, release: 1.4, filterHz: 1800, density: 0.3 },
    bass: { wave: "sine", minEnergy: 0.4, gain: 0.5, transpose: -12, attack: 0.1, release: 1, filterHz: 350, density: 0 },
    arp: { wave: "sine", minEnergy: 0.6, gain: 0.22, transpose: 24, attack: 0.02, release: 0.9, filterHz: 2000, density: 0.35 },
  },
};

/** Blast Chain: a calm thinking puzzle. Dorian, slow, soft pad and a sparse bell melody, no drums. */
export const BLAST_CHAIN_MUSIC: MusicConfig = {
  name: "blast-chain",
  root: 50, // D3
  mode: "dorian",
  bpm: 76,
  progression: [0, 3, 4, 0],
  barsPerChord: 2,
  seed: 6606,
  energy: 0.3,
  volume: 0.17,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.6, attack: 1.2, release: 1.8, filterHz: 1200, detune: 6 },
    melody: { wave: "triangle", minEnergy: 0.1, gain: 0.35, transpose: 24, attack: 0.02, release: 1.0, filterHz: 2600, density: 0.3 },
    bass: { wave: "sine", minEnergy: 0.4, gain: 0.45, transpose: -12, attack: 0.05, release: 0.8, filterHz: 380, density: 0 },
    arp: { wave: "sine", minEnergy: 0.7, gain: 0.22, transpose: 24, attack: 0.01, release: 0.6, filterHz: 2200, density: 0.4 },
  },
};

/** Block Spin: tidy and bright. Major pentatonic-feel (major), light pulse, soft drums at high energy. */
export const BLOCK_SPIN_MUSIC: MusicConfig = {
  name: "block-spin",
  root: 53, // F3
  mode: "major",
  bpm: 92,
  progression: [0, 5, 3, 4],
  barsPerChord: 1,
  seed: 7707,
  energy: 0.35,
  volume: 0.18,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.4, attack: 0.4, release: 0.7, filterHz: 1400 },
    bass: { wave: "triangle", minEnergy: 0.2, gain: 0.5, transpose: -12, attack: 0.01, release: 0.25, filterHz: 650, density: 0.5 },
    arp: { wave: "sine", minEnergy: 0.3, gain: 0.3, transpose: 24, attack: 0.01, release: 0.2, filterHz: 2600, density: 0.7 },
    melody: { wave: "sine", minEnergy: 0.5, gain: 0.35, transpose: 24, attack: 0.02, release: 0.4, filterHz: 3000, density: 0.5 },
  },
  drums: { minEnergy: 0.6, gain: 0.4, kickSteps: [0, 8], hatSteps: [4, 12], hatChance: 0.7 },
};

/** Hold Still: tense survival. Phrygian, driving bass, drums from the start; raise energy as the run goes on. */
export const HOLD_STILL_MUSIC: MusicConfig = {
  name: "hold-still",
  root: 41, // E2
  mode: "phrygian",
  bpm: 124,
  progression: [0, 1, 0, 6],
  barsPerChord: 1,
  seed: 8808,
  energy: 0.35,
  volume: 0.2,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.4, attack: 0.4, release: 0.6, filterHz: 800, detune: 10 },
    bass: { wave: "triangle", minEnergy: 0, gain: 0.65, transpose: -12, attack: 0.01, release: 0.18, filterHz: 500, density: 0.8 },
    arp: { wave: "triangle", minEnergy: 0.45, gain: 0.28, transpose: 24, attack: 0.005, release: 0.12, filterHz: 2000, density: 0.9 },
    melody: { wave: "sine", minEnergy: 0.75, gain: 0.32, transpose: 24, attack: 0.02, release: 0.25, filterHz: 2400, density: 0.5 },
  },
  drums: { minEnergy: 0.2, gain: 0.55, kickSteps: [0, 4, 8, 12], hatSteps: [2, 6, 10, 14], hatChance: 0.8 },
};

/** Tidal Merge: watery and flowing. Lydian, slow, long pads and a soft rolling arp. */
export const TIDAL_MERGE_MUSIC: MusicConfig = {
  name: "tidal-merge",
  root: 48, // C3
  mode: "lydian",
  bpm: 84,
  progression: [0, 1, 4, 0],
  barsPerChord: 2,
  seed: 9909,
  energy: 0.35,
  volume: 0.17,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.6, attack: 1.6, release: 2.2, filterHz: 1000, detune: 8 },
    arp: { wave: "sine", minEnergy: 0.15, gain: 0.3, transpose: 24, attack: 0.02, release: 0.7, filterHz: 2200, density: 0.55 },
    bass: { wave: "sine", minEnergy: 0.3, gain: 0.45, transpose: -12, attack: 0.08, release: 0.9, filterHz: 380, density: 0.2 },
    melody: { wave: "triangle", minEnergy: 0.6, gain: 0.32, transpose: 24, attack: 0.03, release: 0.8, filterHz: 2400, density: 0.4 },
  },
};

export const MUSIC_PRESETS = {
  ringhop: RINGHOP_MUSIC,
  beamBlend: BEAM_BLEND_MUSIC,
  mergeDock: MERGE_DOCK_MUSIC,
  ringKeep: RING_KEEP_MUSIC,
  pebbleColony: PEBBLE_COLONY_MUSIC,
  blastChain: BLAST_CHAIN_MUSIC,
  blockSpin: BLOCK_SPIN_MUSIC,
  holdStill: HOLD_STILL_MUSIC,
  tidalMerge: TIDAL_MERGE_MUSIC,
} as const satisfies Record<string, MusicConfig>;

export type MusicPresetName = keyof typeof MUSIC_PRESETS;
