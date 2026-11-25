import type { GameAudio } from "./audio";
import { MUSIC_PRESETS, type MusicPresetName } from "./music-presets";
import { Rng } from "./rng";
import {
  LAYER_NAMES,
  STEPS_PER_BAR,
  StepScheduler,
  generateBar,
  layerLevel,
  midiToHz,
  stepSeconds,
  swingOffset,
  type LayerConfig,
  type LayerName,
  type MusicConfig,
  type NoteEvent,
} from "./music-theory";

export * from "./music-theory";
export { MUSIC_PRESETS, type MusicPresetName } from "./music-presets";

/** What the player needs from the audio engine. Use `gameAudioHost` to get one from a GameAudio. */
export interface MusicHost {
  /** The AudioContext, or null until the player's first gesture (or when Web Audio is missing). */
  context(): AudioContext | null;
  /** Node music should connect to: GameAudio's master gain. */
  output(): AudioNode | null;
  /** True when nothing should be heard (player mute, portal mute, ad, hidden tab). */
  readonly silent: boolean;
}

/**
 * Adapter over an existing GameAudio so music shares its AudioContext, master
 * gain and silent state, with no second source of truth. GameAudio keeps those
 * fields private, so this reads them by name; if GameAudio ever exposes
 * `context`/`output` getters, switch to those and delete the casts.
 */
export function gameAudioHost(audio: GameAudio): MusicHost {
  const inner = audio as unknown as Record<string, unknown>;
  return {
    context: () => (inner.ctx as AudioContext | null) ?? null,
    output: () => (inner.master as AudioNode | null) ?? null,
    get silent() {
      return audio.silent;
    },
  };
}

export interface MusicPlayerOptions {
  /** Seconds of music scheduled ahead of the audio clock. Default 1.2. */
  lookahead?: number;
  /** Milliseconds between scheduler runs. Default 250. */
  tickMs?: number;
  /** Replace the timer in tests. Return a function that cancels it. */
  startTimer?: (fn: () => void, ms: number) => () => void;
}

export interface PlayOptions {
  /** Seed for the generated notes. Defaults to the preset's own. */
  seed?: number;
  /** Starting energy, 0-1. Defaults to the preset's own. */
  energy?: number;
  /** Seconds to fade in. Default 2. */
  fadeIn?: number;
}

interface Bus {
  gain: GainNode;
  input: AudioNode;
  config: LayerConfig | null;
}

/**
 * Looping generative music. Notes are created a second or so ahead of the
 * audio clock by a 4 Hz timer, so there is no per-frame work. Nothing is
 * scheduled while the host is silent or before the first gesture, and the
 * music resumes on the next beat afterwards. Quiet by default: the music bus
 * sits well below the sfx level and runs through a gentle compressor.
 */
export class MusicPlayer {
  private config: MusicConfig | null = null;
  private seed = 0;
  private energy = 0.5;
  private scheduler: StepScheduler | null = null;
  private stopTimer: (() => void) | null = null;
  private wasSilent = true;
  private graph: {
    ctx: AudioContext;
    fade: GainNode;
    duck: GainNode;
    buses: Map<LayerName, Bus>;
    noise: AudioBuffer;
  } | null = null;
  private barCache: { key: string; byStep: Map<number, NoteEvent[]> } | null = null;
  private readonly lookahead: number;
  private readonly tickMs: number;
  private readonly startTimer: (fn: () => void, ms: number) => () => void;

  constructor(
    private readonly host: MusicHost,
    options: MusicPlayerOptions = {},
  ) {
    this.lookahead = options.lookahead ?? 1.2;
    this.tickMs = options.tickMs ?? 250;
    this.startTimer =
      options.startTimer ??
      ((fn, ms) => {
        const id = setInterval(fn, ms);
        return () => clearInterval(id);
      });
  }

  get playing(): boolean {
    return this.config !== null;
  }

  /** The preset or config currently wanted, if any. */
  get current(): MusicConfig | null {
    return this.config;
  }

  get currentEnergy(): number {
    return this.energy;
  }

  /**
   * Start (or switch to) a track. Safe to call before the first gesture: the
   * music begins by itself once the AudioContext exists and sound is allowed.
   */
  play(track: MusicPresetName | MusicConfig, options: PlayOptions = {}): void {
    const config = typeof track === "string" ? MUSIC_PRESETS[track] : track;
    const switching = this.config !== null && this.config !== config;
    this.config = config;
    this.seed = options.seed ?? config.seed;
    this.energy = clamp01(options.energy ?? config.energy ?? 0.5);
    this.barCache = null;
    this.scheduler = null;
    if (switching || this.graph) this.teardownGraph();
    this.fadeInSeconds = options.fadeIn ?? 2;
    this.fadePending = true;
    if (!this.stopTimer) this.stopTimer = this.startTimer(() => this.tick(), this.tickMs);
    this.tick();
  }

  /** Fade out and stop. The timer stops straight away; notes already queued fade with the bus. */
  stop(fadeOut = 1.5): void {
    this.config = null;
    this.scheduler = null;
    this.stopTimer?.();
    this.stopTimer = null;
    const g = this.graph;
    if (g) {
      const now = g.ctx.currentTime;
      g.fade.gain.cancelScheduledValues(now);
      g.fade.gain.setTargetAtTime(0, now, Math.max(0.01, fadeOut / 4));
    }
  }

  /**
   * 0-1 intensity. Layers fade in as energy rises past their `minEnergy` and
   * out again as it falls. `rampSeconds` is how long the change takes.
   */
  setEnergy(energy: number, rampSeconds = 2): void {
    this.energy = clamp01(energy);
    const g = this.graph;
    const config = this.config;
    if (!g || !config) return;
    const now = g.ctx.currentTime;
    for (const [name, bus] of g.buses) {
      bus.gain.gain.setTargetAtTime(this.busLevel(name, bus), now, Math.max(0.01, rampSeconds / 3));
    }
  }

  /**
   * Dip the music under an event (a big hit, a win jingle) and let it swell
   * back. `depth` is the level during the duck (0.3 = 30% volume).
   */
  duck(depth = 0.35, holdSeconds = 0.4, releaseSeconds = 0.9): void {
    const g = this.graph;
    if (!g) return;
    const now = g.ctx.currentTime;
    g.duck.gain.cancelScheduledValues(now);
    g.duck.gain.setTargetAtTime(clamp01(depth), now, 0.03);
    g.duck.gain.setTargetAtTime(1, now + holdSeconds, Math.max(0.01, releaseSeconds / 3));
  }

  /** One scheduler run. Public so tests can drive it; the timer calls it. */
  tick(): void {
    const config = this.config;
    if (!config) return;
    const ctx = this.host.context();
    const out = this.host.output();
    if (!ctx || !out || ctx.state === "suspended") return;
    if (this.host.silent) {
      this.wasSilent = true;
      return;
    }
    if (!this.graph) this.buildGraph(ctx, out, config);
    const g = this.graph as NonNullable<typeof this.graph>;
    const now = ctx.currentTime;

    if (this.fadePending) {
      this.fadePending = false;
      g.fade.gain.cancelScheduledValues(now);
      g.fade.gain.setValueAtTime(0.0001, now);
      g.fade.gain.linearRampToValueAtTime(1, now + Math.max(0.05, this.fadeInSeconds));
    }
    if (!this.scheduler) {
      this.scheduler = new StepScheduler(config.bpm, now + 0.1);
    } else if (this.wasSilent) {
      this.scheduler.resync(now + 0.1);
    }
    this.wasSilent = false;

    const dur = stepSeconds(config.bpm);
    for (const { step, time } of this.scheduler.advance(now, this.lookahead)) {
      const bar = Math.floor(step / STEPS_PER_BAR);
      const inBar = step % STEPS_PER_BAR;
      const events = this.eventsAt(config, bar).get(inBar);
      if (!events) continue;
      const t = time + swingOffset(inBar, config.swing ?? 0, dur);
      for (const e of events) this.playEvent(g, config, e, t, dur);
    }
  }

  private fadeInSeconds = 2;
  private fadePending = true;

  private eventsAt(config: MusicConfig, bar: number): Map<number, NoteEvent[]> {
    const key = `${this.seed}:${bar}`;
    if (this.barCache?.key === key) return this.barCache.byStep;
    const byStep = new Map<number, NoteEvent[]>();
    for (const e of generateBar(config, this.seed, bar)) {
      const list = byStep.get(e.step);
      if (list) list.push(e);
      else byStep.set(e.step, [e]);
    }
    this.barCache = { key, byStep };
    return byStep;
  }

  private busLevel(name: LayerName, bus: Bus): number {
    const config = this.config as MusicConfig;
    const min = name === "drums" ? (config.drums?.minEnergy ?? 0) : (bus.config?.minEnergy ?? 0);
    const gain = name === "drums" ? (config.drums?.gain ?? 0) : (bus.config?.gain ?? 0);
    return layerLevel(this.energy, min) * gain;
  }

  private buildGraph(ctx: AudioContext, out: AudioNode, config: MusicConfig): void {
    const fade = ctx.createGain();
    fade.gain.value = 0.0001;
    const duck = ctx.createGain();
    duck.gain.value = 1;
    const level = ctx.createGain();
    level.gain.value = config.volume ?? 0.2;
    fade.connect(duck);
    duck.connect(level);
    let tail: AudioNode = level;
    if (typeof ctx.createDynamicsCompressor === "function") {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;
      level.connect(comp);
      tail = comp;
    }
    tail.connect(out);

    const buses = new Map<LayerName, Bus>();
    for (const name of LAYER_NAMES) {
      const layer = name === "drums" ? null : (config.layers[name] ?? null);
      if (name === "drums" ? !config.drums : !layer) continue;
      const gain = ctx.createGain();
      const bus: Bus = { gain, input: gain, config: layer };
      if (layer?.filterHz) {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = layer.filterHz;
        filter.Q.value = 0.5;
        filter.connect(gain);
        bus.input = filter;
      }
      gain.connect(fade);
      gain.gain.value = this.busLevel(name, bus);
      buses.set(name, bus);
    }
    this.graph = { ctx, fade, duck, buses, noise: makeNoise(ctx, config.seed) };
  }

  private teardownGraph(): void {
    const g = this.graph;
    this.graph = null;
    if (!g) return;
    g.fade.gain.cancelScheduledValues(g.ctx.currentTime);
    g.fade.gain.setValueAtTime(0, g.ctx.currentTime);
    g.fade.disconnect();
  }

  private playEvent(
    g: NonNullable<MusicPlayer["graph"]>,
    _config: MusicConfig,
    e: NoteEvent,
    t: number,
    stepDur: number,
  ): void {
    const bus = g.buses.get(e.layer);
    if (!bus || this.busLevel(e.layer, bus) < 0.002) return;
    if (e.layer === "drums") {
      if (e.midi === 0) this.kick(g, bus, t, e.vel);
      else this.hat(g, bus, t, e.vel);
      return;
    }
    const layer = bus.config as LayerConfig;
    this.tone(g.ctx, bus, layer, e, t, e.steps * stepDur);
  }

  private tone(
    ctx: AudioContext,
    bus: Bus,
    layer: LayerConfig,
    e: NoteEvent,
    t: number,
    length: number,
  ): void {
    const attack = Math.min(layer.attack ?? 0.02, length);
    const release = layer.release ?? 0.3;
    const oscCount = layer.detune ? 2 : 1;
    // A pad stacks three notes, so each one is quieter to leave headroom.
    const poly = e.layer === "pad" ? 0.35 : 1;
    const peak = Math.max(0.0002, e.vel * poly) / oscCount;
    const end = t + length + release;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + Math.max(0.005, attack));
    env.gain.setValueAtTime(peak, Math.max(t + attack, t + length));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    env.connect(bus.input);

    const hz = midiToHz(e.midi);
    for (let i = 0; i < oscCount; i++) {
      const osc = ctx.createOscillator();
      osc.type = layer.wave;
      osc.frequency.value = hz;
      if (i === 1) osc.detune.value = layer.detune as number;
      osc.connect(env);
      osc.start(t);
      osc.stop(end + 0.05);
    }
  }

  private kick(g: NonNullable<MusicPlayer["graph"]>, bus: Bus, t: number, vel: number): void {
    const ctx = g.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.7 * vel, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(env).connect(bus.input);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  private hat(g: NonNullable<MusicPlayer["graph"]>, bus: Bus, t: number, vel: number): void {
    const ctx = g.ctx;
    const src = ctx.createBufferSource();
    src.buffer = g.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7000;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.25 * vel, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(filter).connect(env).connect(bus.input);
    src.start(t);
    src.stop(t + 0.08);
  }
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function makeNoise(ctx: AudioContext, seed: number): AudioBuffer {
  const rng = new Rng(seed);
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate / 4), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rng.next() * 2 - 1;
  return buffer;
}
