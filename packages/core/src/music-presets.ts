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

/** Gust: wind and open sky. Major pentatonic, slow, airy pad with a sparse bell melody. */
export const GUST_MUSIC: MusicConfig = {
  name: "gust",
  root: 55, // G3
  mode: "majorPentatonic",
  bpm: 88,
  progression: [0, 2, 3, 1],
  barsPerChord: 2,
  seed: 1010,
  energy: 0.3,
  volume: 0.17,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.6, attack: 1.4, release: 2.0, filterHz: 1500, detune: 7 },
    arp: { wave: "triangle", minEnergy: 0.25, gain: 0.26, transpose: 24, attack: 0.02, release: 0.6, filterHz: 2400, density: 0.5 },
    melody: { wave: "sine", minEnergy: 0.5, gain: 0.32, transpose: 24, attack: 0.04, release: 0.9, filterHz: 2600, density: 0.35 },
  },
};

/** Abyss Serpent: dark and tense. Harmonic minor, low drone, slow pulse, drums only when the floors get hot. */
export const ABYSS_SERPENT_MUSIC: MusicConfig = {
  name: "abyss-serpent",
  root: 43, // G2
  mode: "harmonicMinor",
  bpm: 70,
  progression: [0, 5, 3, 4],
  barsPerChord: 2,
  seed: 1111,
  energy: 0.3,
  volume: 0.18,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.55, attack: 1.2, release: 1.8, filterHz: 700, detune: 12 },
    bass: { wave: "sine", minEnergy: 0.15, gain: 0.6, transpose: -12, attack: 0.05, release: 0.7, filterHz: 420, density: 0.3 },
    melody: { wave: "sine", minEnergy: 0.55, gain: 0.3, transpose: 24, attack: 0.03, release: 0.9, filterHz: 2200, density: 0.3 },
  },
  drums: { minEnergy: 0.65, gain: 0.4, kickSteps: [0, 8], hatSteps: [6, 14], hatChance: 0.6 },
};

/** Floppy Knights: goofy duel. Mixolydian, bouncy and swung, light drums from the start. */
export const FLOPPY_KNIGHTS_MUSIC: MusicConfig = {
  name: "floppy-knights",
  root: 50, // D3
  mode: "mixolydian",
  bpm: 118,
  progression: [0, 3, 4, 0],
  barsPerChord: 1,
  seed: 1212,
  swing: 0.3,
  energy: 0.4,
  volume: 0.19,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.35, attack: 0.3, release: 0.6, filterHz: 1300 },
    bass: { wave: "triangle", minEnergy: 0.1, gain: 0.55, transpose: -12, attack: 0.01, release: 0.2, filterHz: 600, density: 0.7 },
    melody: { wave: "triangle", minEnergy: 0.4, gain: 0.3, transpose: 24, attack: 0.01, release: 0.25, filterHz: 2600, density: 0.5 },
  },
  drums: { minEnergy: 0.2, gain: 0.45, kickSteps: [0, 8], hatSteps: [4, 12], hatChance: 0.8 },
};

/** Scrapyard Climb: gritty hill climb. Minor pentatonic, driving bass and a steady kick. */
export const SCRAPYARD_CLIMB_MUSIC: MusicConfig = {
  name: "scrapyard-climb",
  root: 45, // A2
  mode: "minorPentatonic",
  bpm: 108,
  progression: [0, 2, 3, 2],
  barsPerChord: 1,
  seed: 1313,
  energy: 0.35,
  volume: 0.19,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.35, attack: 0.3, release: 0.5, filterHz: 900 },
    bass: { wave: "triangle", minEnergy: 0, gain: 0.6, transpose: -12, attack: 0.01, release: 0.2, filterHz: 550, density: 0.75 },
    arp: { wave: "triangle", minEnergy: 0.5, gain: 0.25, transpose: 24, attack: 0.005, release: 0.15, filterHz: 2000, density: 0.7 },
  },
  drums: { minEnergy: 0.15, gain: 0.5, kickSteps: [0, 4, 8, 12], hatSteps: [2, 6, 10, 14], hatChance: 0.7 },
};

/** Topple Crew: cheerful demolition. Major, steady march, a bouncy melody that builds. */
export const TOPPLE_CREW_MUSIC: MusicConfig = {
  name: "topple-crew",
  root: 57, // A3
  mode: "major",
  bpm: 80,
  progression: [0, 3, 4, 0],
  barsPerChord: 1,
  seed: 1414,
  energy: 0.35,
  volume: 0.18,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.4, attack: 0.3, release: 0.6, filterHz: 1400 },
    bass: { wave: "triangle", minEnergy: 0.15, gain: 0.5, transpose: -12, attack: 0.01, release: 0.25, filterHz: 600, density: 0.6 },
    melody: { wave: "sine", minEnergy: 0.45, gain: 0.32, transpose: 24, attack: 0.02, release: 0.4, filterHz: 2800, density: 0.5 },
  },
  drums: { minEnergy: 0.5, gain: 0.4, kickSteps: [0, 8], hatSteps: [4, 12], hatChance: 0.7 },
};

/** Wet Paint: relaxed puzzle. Dorian, slow, soft pad with a sparse plucked melody and no drums. */
export const WET_PAINT_MUSIC: MusicConfig = {
  name: "wet-paint",
  root: 52, // E3
  mode: "dorian",
  bpm: 72,
  progression: [0, 3, 5, 4],
  barsPerChord: 2,
  seed: 1515,
  energy: 0.3,
  volume: 0.16,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.6, attack: 1.0, release: 1.6, filterHz: 1200, detune: 6 },
    arp: { wave: "triangle", minEnergy: 0.2, gain: 0.24, transpose: 24, attack: 0.01, release: 0.5, filterHz: 2200, density: 0.4 },
    melody: { wave: "sine", minEnergy: 0.5, gain: 0.3, transpose: 24, attack: 0.03, release: 0.8, filterHz: 2400, density: 0.3 },
  },
};

/** Moonlit Fang: night run. Natural minor, mid tempo, low pulse and a shimmering high arp. */
export const MOONLIT_FANG_MUSIC: MusicConfig = {
  name: "moonlit-fang",
  root: 46, // A#2
  mode: "minor",
  bpm: 96,
  progression: [0, 5, 2, 6],
  barsPerChord: 2,
  seed: 1616,
  energy: 0.35,
  volume: 0.18,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.45, attack: 0.8, release: 1.2, filterHz: 900, detune: 9 },
    bass: { wave: "sine", minEnergy: 0.15, gain: 0.55, transpose: -12, attack: 0.02, release: 0.4, filterHz: 450, density: 0.45 },
    arp: { wave: "sine", minEnergy: 0.4, gain: 0.26, transpose: 24, attack: 0.01, release: 0.4, filterHz: 2600, density: 0.6 },
  },
  drums: { minEnergy: 0.7, gain: 0.35, kickSteps: [0, 8], hatSteps: [6, 14], hatChance: 0.6 },
};

/** Isle Rivals: island conquest. Mixolydian, brisk, a rolling arp and soft drums as the match heats up. */
export const ISLE_RIVALS_MUSIC: MusicConfig = {
  name: "isle-rivals",
  root: 47, // B2
  mode: "mixolydian",
  bpm: 96,
  progression: [0, 4, 5, 3],
  barsPerChord: 2,
  seed: 1717,
  energy: 0.35,
  volume: 0.18,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.45, attack: 0.6, release: 1.0, filterHz: 1200 },
    bass: { wave: "triangle", minEnergy: 0.2, gain: 0.5, transpose: -12, attack: 0.02, release: 0.35, filterHz: 550, density: 0.5 },
    arp: { wave: "triangle", minEnergy: 0.35, gain: 0.26, transpose: 24, attack: 0.01, release: 0.25, filterHz: 2300, density: 0.65 },
  },
  drums: { minEnergy: 0.55, gain: 0.4, kickSteps: [0, 8], hatSteps: [4, 12], hatChance: 0.7 },
};

/** Perfect Drop: crisp stacker. Major pentatonic, tight and rhythmic, bright blips that speed up with the stack. */
export const PERFECT_DROP_MUSIC: MusicConfig = {
  name: "perfect-drop",
  root: 57, // A3
  mode: "majorPentatonic",
  bpm: 102,
  progression: [0, 3, 1, 4],
  barsPerChord: 1,
  seed: 1818,
  energy: 0.3,
  volume: 0.17,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.35, attack: 0.4, release: 0.7, filterHz: 1500 },
    bass: { wave: "triangle", minEnergy: 0.2, gain: 0.45, transpose: -12, attack: 0.01, release: 0.2, filterHz: 600, density: 0.5 },
    arp: { wave: "sine", minEnergy: 0.3, gain: 0.3, transpose: 24, attack: 0.005, release: 0.18, filterHz: 3000, density: 0.75 },
  },
  drums: { minEnergy: 0.6, gain: 0.35, kickSteps: [0, 8], hatSteps: [4, 12], hatChance: 0.6 },
};

/** Wobble Wheels: bouncy driving. Major, quick, a steady kick and a bouncing bass line. */
export const WOBBLE_WHEELS_MUSIC: MusicConfig = {
  name: "wobble-wheels",
  root: 50, // D3
  mode: "major",
  bpm: 120,
  progression: [0, 4, 5, 3],
  barsPerChord: 1,
  seed: 1919,
  swing: 0.25,
  energy: 0.4,
  volume: 0.19,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.35, attack: 0.3, release: 0.5, filterHz: 1300 },
    bass: { wave: "triangle", minEnergy: 0, gain: 0.55, transpose: -12, attack: 0.01, release: 0.2, filterHz: 600, density: 0.8 },
    melody: { wave: "sine", minEnergy: 0.45, gain: 0.3, transpose: 24, attack: 0.02, release: 0.3, filterHz: 2700, density: 0.5 },
  },
  drums: { minEnergy: 0.25, gain: 0.5, kickSteps: [0, 4, 8, 12], hatSteps: [2, 6, 10, 14], hatChance: 0.75 },
};

/** Letterfall: bouncy marimba-like word race. Major, 128 bpm, plucky melody and a clap-style hat. */
export const LETTERFALL_MUSIC: MusicConfig = {
  name: "letterfall",
  root: 53, // F3
  mode: "major",
  bpm: 128,
  progression: [0, 5, 3, 4],
  barsPerChord: 1,
  seed: 2444,
  swing: 0.1,
  energy: 0.5,
  volume: 0.17,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.3, attack: 0.2, release: 0.4, filterHz: 1400 },
    bass: { wave: "triangle", minEnergy: 0, gain: 0.5, transpose: -12, attack: 0.01, release: 0.2, filterHz: 600, density: 0.75 },
    melody: { wave: "sine", minEnergy: 0.3, gain: 0.32, transpose: 24, attack: 0.01, release: 0.25, filterHz: 2800, density: 0.55 },
  },
  drums: { minEnergy: 0.25, gain: 0.45, kickSteps: [0, 8], hatSteps: [2, 4, 6, 10, 12, 14], hatChance: 0.7 },
};

/** Sprout Empire: pastoral idle farm. Major, slow and warm, pad with a gentle plucked arp and no drums. */
export const SPROUT_EMPIRE_MUSIC: MusicConfig = {
  name: "sprout-empire",
  root: 48, // C3
  mode: "major",
  bpm: 80,
  progression: [0, 3, 4, 5],
  barsPerChord: 2,
  seed: 2020,
  energy: 0.3,
  volume: 0.16,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.6, attack: 1.2, release: 1.8, filterHz: 1300, detune: 6 },
    arp: { wave: "triangle", minEnergy: 0.2, gain: 0.25, transpose: 24, attack: 0.01, release: 0.5, filterHz: 2200, density: 0.45 },
    melody: { wave: "sine", minEnergy: 0.5, gain: 0.3, transpose: 24, attack: 0.03, release: 0.7, filterHz: 2500, density: 0.3 },
  },
};

/** Dead Air: late-night radio quiz. Dorian, slow (84 bpm), a warm bass, a soft brushed kit and a sparse vibraphone-like melody. */
export const DEAD_AIR_MUSIC: MusicConfig = {
  name: "dead-air",
  root: 52, // E3
  mode: "dorian",
  bpm: 84,
  progression: [0, 3, 0, 4],
  barsPerChord: 2,
  seed: 4545,
  swing: 0.3,
  energy: 0.35,
  volume: 0.16,
  layers: {
    pad: { wave: "triangle", minEnergy: 0, gain: 0.4, attack: 0.9, release: 1.4, filterHz: 1000, detune: 5 },
    bass: { wave: "sine", minEnergy: 0, gain: 0.55, transpose: -12, attack: 0.03, release: 0.5, filterHz: 450, density: 0.45 },
    melody: { wave: "sine", minEnergy: 0.25, gain: 0.3, transpose: 24, attack: 0.02, release: 1.1, filterHz: 2400, density: 0.3 },
  },
  drums: { minEnergy: 0.2, gain: 0.3, kickSteps: [0, 10], hatSteps: [4, 12], hatChance: 0.5 },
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
  gust: GUST_MUSIC,
  abyssSerpent: ABYSS_SERPENT_MUSIC,
  floppyKnights: FLOPPY_KNIGHTS_MUSIC,
  scrapyardClimb: SCRAPYARD_CLIMB_MUSIC,
  toppleCrew: TOPPLE_CREW_MUSIC,
  wetPaint: WET_PAINT_MUSIC,
  moonlitFang: MOONLIT_FANG_MUSIC,
  isleRivals: ISLE_RIVALS_MUSIC,
  perfectDrop: PERFECT_DROP_MUSIC,
  wobbleWheels: WOBBLE_WHEELS_MUSIC,
  letterfall: LETTERFALL_MUSIC,
  sproutEmpire: SPROUT_EMPIRE_MUSIC,
  deadAir: DEAD_AIR_MUSIC,
} as const satisfies Record<string, MusicConfig>;

export type MusicPresetName = keyof typeof MUSIC_PRESETS;
