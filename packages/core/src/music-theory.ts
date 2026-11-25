import { Rng } from "./rng";

/**
 * Pure parts of the procedural music helper: scales, chords, a seeded bar
 * generator, intensity layers and the look-ahead scheduler maths. Nothing in
 * this file touches Web Audio, so it is all unit-tested.
 */

export type ModeName =
  | "major"
  | "minor"
  | "dorian"
  | "phrygian"
  | "lydian"
  | "mixolydian"
  | "harmonicMinor"
  | "majorPentatonic"
  | "minorPentatonic";

export const SCALES: Record<ModeName, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
};

export type LayerName = "pad" | "bass" | "arp" | "melody" | "drums";
export const LAYER_NAMES: readonly LayerName[] = ["pad", "bass", "arp", "melody", "drums"];

export interface LayerConfig {
  wave: OscillatorType;
  /** Energy (0-1) at which this layer starts to fade in. 0 means always on. */
  minEnergy: number;
  /** Layer level, 0-1, before the music volume. */
  gain: number;
  /** Semitones added to every note of the layer (use 12 / -12 for octaves). */
  transpose?: number;
  /** Seconds to reach full level. */
  attack?: number;
  /** Seconds the note takes to die away after its length. */
  release?: number;
  /** Low-pass cutoff in Hz that keeps the timbre soft. */
  filterHz?: number;
  /** 0-1 chance that a possible note position is played (arp, melody). */
  density?: number;
  /** Second oscillator detuned by this many cents, for a gentle chorus. */
  detune?: number;
}

export interface DrumConfig {
  minEnergy: number;
  gain: number;
  /** Sixteenth-note steps (0-15) with a soft thump. */
  kickSteps: readonly number[];
  /** Sixteenth-note steps with a quiet noise tick. */
  hatSteps: readonly number[];
  /** 0-1 chance each hat step actually sounds. Default 1. */
  hatChance?: number;
}

export interface MusicConfig {
  name: string;
  /** MIDI note of the tonic (48 = C3). */
  root: number;
  mode: ModeName;
  bpm: number;
  /** Zero-based scale degrees of each chord, e.g. [0, 4, 5, 3] is I-V-vi-IV in major. */
  progression: readonly number[];
  /** Bars each chord lasts. Default 1. */
  barsPerChord?: number;
  /** Default seed; `MusicPlayer.play` can override it. */
  seed: number;
  /** 0-1 delay applied to off-beat eighth notes. Default 0. */
  swing?: number;
  /** Energy used until the game calls `setEnergy`. Default 0.5. */
  energy?: number;
  /** Overall level of the music bus, 0-1. Kept low so sfx stay on top. */
  volume?: number;
  layers: Partial<Record<Exclude<LayerName, "drums">, LayerConfig>>;
  drums?: DrumConfig;
}

export const STEPS_PER_BAR = 16;
export const BEATS_PER_BAR = 4;

/** One note or hit within a bar. */
export interface NoteEvent {
  layer: LayerName;
  /** Sixteenth-note position in the bar, 0-15. */
  step: number;
  /** Length in sixteenth notes. */
  steps: number;
  /** MIDI note. For drums: 0 is the kick, 1 is the hat. */
  midi: number;
  /** 0-1 loudness of this note. */
  vel: number;
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** MIDI note of a scale degree. Degrees past the scale length wrap up an octave; negatives wrap down. */
export function scaleNote(root: number, mode: ModeName, degree: number): number {
  const scale = SCALES[mode];
  const octave = Math.floor(degree / scale.length);
  const index = degree - octave * scale.length;
  return root + octave * 12 + (scale[index] as number);
}

/** Triad of a scale degree, built by stacking scale thirds. `seventh` adds the fourth chord tone. */
export function chordNotes(root: number, mode: ModeName, degree: number, seventh = false): number[] {
  const steps = seventh ? [0, 2, 4, 6] : [0, 2, 4];
  return steps.map((s) => scaleNote(root, mode, degree + s));
}

/** Length of the chord progression in bars. */
export function progressionBars(config: MusicConfig): number {
  return config.progression.length * (config.barsPerChord ?? 1);
}

/** The track plays its progression twice before looping, so the melody has room to vary. */
export function loopBars(config: MusicConfig): number {
  return progressionBars(config) * 2;
}

/** Chord degree sounding in a bar (bar counted from 0, wraps with the loop). */
export function chordDegreeAt(config: MusicConfig, bar: number): number {
  const bars = progressionBars(config);
  const inLoop = ((bar % bars) + bars) % bars;
  return config.progression[Math.floor(inLoop / (config.barsPerChord ?? 1))] as number;
}

/** Seed for one bar, so any bar can be generated on its own and the loop repeats exactly. */
export function barSeed(seed: number, bar: number): number {
  return (seed ^ Math.imul(bar + 1, 0x9e3779b1)) >>> 0;
}

function smooth(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/**
 * Level (0-1) of a layer at a given energy. The layer is silent below its
 * `minEnergy` and reaches full level 0.25 of energy above it.
 */
export function layerLevel(energy: number, minEnergy: number): number {
  if (minEnergy <= 0) return 1;
  return smooth((energy - minEnergy) / 0.25);
}

/** Layers that make a sound at this energy. */
export function activeLayers(config: MusicConfig, energy: number): LayerName[] {
  const out: LayerName[] = [];
  for (const name of LAYER_NAMES) {
    const min = name === "drums" ? config.drums?.minEnergy : config.layers[name]?.minEnergy;
    if (min === undefined) continue;
    if (layerLevel(energy, min) > 0) out.push(name);
  }
  return out;
}

/** Deterministic events for one bar. The same config, seed and bar always give the same result. */
export function generateBar(config: MusicConfig, seed: number, bar: number): NoteEvent[] {
  const inLoop = ((bar % loopBars(config)) + loopBars(config)) % loopBars(config);
  const rng = new Rng(barSeed(seed, inLoop));
  const degree = chordDegreeAt(config, inLoop);
  const chord = chordNotes(config.root, config.mode, degree);
  const events: NoteEvent[] = [];
  const { pad, bass, arp, melody } = config.layers;

  if (pad) {
    const t = pad.transpose ?? 0;
    for (const note of chord) {
      events.push({ layer: "pad", step: 0, steps: STEPS_PER_BAR, midi: note + t, vel: 0.8 });
    }
  }

  if (bass) {
    const t = bass.transpose ?? -12;
    const rootNote = (chord[0] as number) + t;
    const fifth = (chord[2] as number) + t;
    events.push({ layer: "bass", step: 0, steps: 6, midi: rootNote, vel: 0.9 });
    events.push({ layer: "bass", step: 8, steps: 6, midi: rng.chance(0.4) ? fifth : rootNote, vel: 0.7 });
    if (rng.chance(bass.density ?? 0.3)) {
      events.push({ layer: "bass", step: 14, steps: 2, midi: rootNote + 12, vel: 0.5 });
    }
  }

  if (arp) {
    const t = arp.transpose ?? 12;
    const tones = [...chord, (chord[0] as number) + 12];
    const density = arp.density ?? 0.8;
    const up = rng.chance(0.5);
    for (let s = 0; s < STEPS_PER_BAR; s += 2) {
      if (!rng.chance(density)) continue;
      const i = (s / 2) % tones.length;
      const note = tones[up ? i : tones.length - 1 - i] as number;
      events.push({ layer: "arp", step: s, steps: 2, midi: note + t, vel: s % 4 === 0 ? 0.7 : 0.5 });
    }
  }

  if (melody) {
    const t = melody.transpose ?? 12;
    const density = melody.density ?? 0.5;
    // Walk the scale: land on chord tones on beats 1 and 3, wander in between.
    let pos = degree + 2 * rng.int(0, 2);
    for (const s of [0, 4, 8, 12, 6, 14]) {
      if (s !== 0 && s !== 8 && !rng.chance(density)) continue;
      if (s === 0 || s === 8) {
        pos = degree + 2 * rng.int(0, 2);
      } else {
        pos += rng.pick([-1, 1, 1, 2, -2]);
      }
      const steps = s % 8 === 0 ? 6 : 3;
      events.push({
        layer: "melody",
        step: s,
        steps,
        midi: scaleNote(config.root, config.mode, pos) + t,
        vel: s % 8 === 0 ? 0.8 : 0.6,
      });
    }
    events.sort((a, b) => a.step - b.step);
  }

  if (config.drums) {
    const d = config.drums;
    for (const s of d.kickSteps) events.push({ layer: "drums", step: s, steps: 2, midi: 0, vel: 0.9 });
    for (const s of d.hatSteps) {
      if (rng.chance(d.hatChance ?? 1)) {
        events.push({ layer: "drums", step: s, steps: 1, midi: 1, vel: s % 4 === 2 ? 0.6 : 0.4 });
      }
    }
  }

  return events;
}

/* ---------------------------------------------------------------- scheduling */

/** Seconds per sixteenth note. */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / (STEPS_PER_BAR / BEATS_PER_BAR);
}

/** Extra delay for off-beat eighths (steps 2, 6, 10, 14). `swing` 0-1 pushes them up to half a step late. */
export function swingOffset(step: number, swing: number, stepDur: number): number {
  return step % 4 === 2 ? Math.min(1, Math.max(0, swing)) * 0.5 * stepDur : 0;
}

export interface ScheduledStep {
  /** Steps counted from the start of the track; bar is `floor(step / 16)`. */
  step: number;
  /** AudioContext time the step starts, before swing. */
  time: number;
}

/**
 * Look-ahead scheduler. Call `advance` a few times a second with the audio
 * clock; it returns every step that starts before `now + lookahead` exactly
 * once, in order. If the caller was away (hidden tab, silence) it skips the
 * missed steps instead of replaying them in a burst.
 */
export class StepScheduler {
  private nextStep = 0;
  private nextTime = 0;

  constructor(
    private bpm: number,
    startTime = 0,
  ) {
    this.nextTime = startTime;
  }

  get stepDur(): number {
    return stepSeconds(this.bpm);
  }

  /** Index of the next step to be returned. */
  get cursor(): number {
    return this.nextStep;
  }

  /** Skip forward to the first step at or after `time`, keeping step alignment (used after silence). */
  resync(time: number): void {
    const dur = this.stepDur;
    if (this.nextTime < time) {
      const skip = Math.ceil((time - this.nextTime) / dur);
      this.nextStep += skip;
      this.nextTime += skip * dur;
    }
  }

  advance(now: number, lookahead: number): ScheduledStep[] {
    const out: ScheduledStep[] = [];
    const dur = this.stepDur;
    // Fell behind by more than a step (timer throttled): drop the missed steps.
    if (this.nextTime < now - dur) this.resync(now);
    while (this.nextTime < now + lookahead) {
      out.push({ step: this.nextStep, time: this.nextTime });
      this.nextStep += 1;
      this.nextTime += dur;
    }
    return out;
  }
}
