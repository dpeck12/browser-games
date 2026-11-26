import type { SafeStorage } from "./storage";

/**
 * A synthesised sound: one oscillator with a pitch slide and a volume
 * envelope, optionally mixed with noise. No audio files, so nothing to
 * license, nothing to download and nothing to credit.
 * Design new ones by ear at https://sfxr.me and copy the rough shape here.
 */
export interface SoundSpec {
  wave: OscillatorType;
  /** Start and end pitch in Hz (exponential slide). */
  from: number;
  to: number;
  /** Seconds. */
  duration: number;
  /** 0–1 before the master volume. */
  volume?: number;
  /** 0–1 share of white noise mixed in (hits, explosions, wind). */
  noise?: number;
  /** Seconds to reach full volume. Default 0.005. */
  attack?: number;
}

export type SoundName = "click" | "jump" | "coin" | "hit" | "explode" | "whoosh" | "win" | "lose";

/** A starter kit of sounds most arcade games need. Tweak per game. */
export const SOUNDS: Record<SoundName, SoundSpec> = {
  click: { wave: "square", from: 900, to: 700, duration: 0.05, volume: 0.25 },
  jump: { wave: "square", from: 300, to: 750, duration: 0.15, volume: 0.3 },
  coin: { wave: "square", from: 990, to: 1480, duration: 0.12, volume: 0.25 },
  hit: { wave: "sawtooth", from: 220, to: 50, duration: 0.25, volume: 0.45, noise: 0.6 },
  explode: { wave: "sawtooth", from: 120, to: 30, duration: 0.6, volume: 0.6, noise: 0.85 },
  whoosh: { wave: "sine", from: 200, to: 500, duration: 0.25, volume: 0.25, noise: 0.7, attack: 0.08 },
  win: { wave: "triangle", from: 520, to: 1040, duration: 0.45, volume: 0.4 },
  lose: { wave: "triangle", from: 400, to: 120, duration: 0.5, volume: 0.35 },
};


/** Small random pitch change so repeated sounds don't feel robotic. */
export function varyPitch(hz: number, amount: number, random: () => number = Math.random): number {
  return hz * (1 + (random() * 2 - 1) * amount);
}

/**
 * Game audio with the rules portals check:
 * - nothing plays until the player has interacted (browsers block it anyway)
 * - sound stops while an ad plays or the tab is hidden
 * - the player's mute choice is saved, and the portal's own mute overrides it
 * Missing Web Audio (old browsers, tests) makes every call a no-op.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private loops = new Map<string, { osc: OscillatorNode; gain: GainNode }>();
  /** Sample files fetched before the audio context exists, decoded on unlock. */
  private pendingSamples = new Map<string, ArrayBuffer>();
  private samples = new Map<string, AudioBuffer>();
  private userMuted: boolean;
  private portalMuted = false;
  private adPlaying = false;
  private hidden = false;

  constructor(
    private readonly storage?: SafeStorage,
    /** Master volume, 0–1. */
    private readonly volume = 0.6,
  ) {
    this.userMuted = storage?.get("muted", false) ?? false;
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        this.hidden = document.hidden;
        this.applyVolume();
      });
      // Browsers only allow audio to start from a user gesture.
      const unlock = () => this.unlock();
      for (const type of ["pointerdown", "keydown", "touchend"]) {
        document.addEventListener(type, unlock, { capture: true, passive: true });
      }
    }
  }

  /** The player's own mute toggle (persisted). */
  get muted(): boolean {
    return this.userMuted;
  }

  set muted(value: boolean) {
    this.userMuted = value;
    this.storage?.set("muted", value);
    this.applyVolume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** Wire to the portal's `onPortalMute` hook. */
  setPortalMuted(muted: boolean): void {
    this.portalMuted = muted;
    this.applyVolume();
  }

  /** Wire to the portal's `onAdStart` / `onAdEnd` hooks. */
  setAdPlaying(playing: boolean): void {
    this.adPlaying = playing;
    this.applyVolume();
  }

  /** True when nothing should be heard right now. */
  get silent(): boolean {
    return this.userMuted || this.portalMuted || this.adPlaying || this.hidden;
  }

  play(sound: SoundName | SoundSpec, options: { pitch?: number; volume?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.silent) return;
    const spec = typeof sound === "string" ? SOUNDS[sound] : sound;
    const pitch = options.pitch ?? varyPitch(1, 0.05);
    const t = ctx.currentTime;
    const end = t + spec.duration;
    const peak = (spec.volume ?? 0.5) * (options.volume ?? 1);
    const noise = spec.noise ?? 0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + (spec.attack ?? 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    env.connect(this.master);

    if (noise < 1) {
      const osc = ctx.createOscillator();
      osc.type = spec.wave;
      osc.frequency.setValueAtTime(spec.from * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(spec.to * pitch, 1), end);
      const g = ctx.createGain();
      g.gain.value = 1 - noise;
      osc.connect(g).connect(env);
      osc.start(t);
      osc.stop(end + 0.02);
    }
    if (noise > 0 && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(spec.from * pitch * 8, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(spec.to * pitch * 8, 40), end);
      const g = ctx.createGain();
      g.gain.value = noise;
      src.connect(filter).connect(g).connect(env);
      src.start(t);
      src.stop(end + 0.02);
    }
  }

  /**
   * Fetch a short audio file (ogg/wav) under a name. Nothing plays until
   * `playSample` is called after the player has interacted. A failed load
   * leaves the name unset, so `playSample` returns false and the caller can
   * fall back to a synthesised sound.
   */
  async loadSample(name: string, url: string): Promise<void> {
    if (typeof fetch === "undefined") return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const bytes = await res.arrayBuffer();
      if (this.ctx) await this.decodeSample(name, bytes);
      else this.pendingSamples.set(name, bytes);
    } catch {
      // Missing or undecodable file: stay on the synthesised fallback.
    }
  }

  /** Play a loaded sample through the same mute and ad rules. Returns false if it isn't loaded. */
  playSample(name: string, volume = 1, rate = 1): boolean {
    const ctx = this.ctx;
    const buffer = this.samples.get(name);
    if (!ctx || !this.master || !buffer) return false;
    if (this.silent) return true;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (rate !== 1) src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.master);
    src.start();
    return true;
  }

  /**
   * Loop a loaded sample (background music) through the same mute, ad and hidden-tab rules as every other
   * sound (they all pass through the master gain). Returns null if the sample isn't loaded or audio isn't
   * unlocked yet, so the caller can try again later. `stop` fades out, then ends the source.
   */
  playSampleLoop(name: string, volume = 1, fadeIn = 1.5): { stop(fadeOut?: number): void } | null {
    const ctx = this.ctx;
    const buffer = this.samples.get(name);
    if (!ctx || !this.master || !buffer) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(volume, 0.0002), t + Math.max(fadeIn, 0.01));
    src.connect(g).connect(this.master);
    src.start();
    let stopped = false;
    return {
      stop: (fadeOut = 1) => {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(g.gain.value, 0.0002), now);
        g.gain.linearRampToValueAtTime(0.0001, now + Math.max(fadeOut, 0.01));
        src.stop(now + Math.max(fadeOut, 0.01) + 0.05);
      },
    };
  }

  private async decodeSample(name: string, bytes: ArrayBuffer): Promise<void> {
    if (!this.ctx) return;
    try {
      this.samples.set(name, await this.ctx.decodeAudioData(bytes));
    } catch {
      // Undecodable: leave unset so the fallback plays.
    }
  }

  /**
   * A held tone whose pitch and volume the game changes every frame (engine,
   * wind, charging). `level` 0 is silent. Call `stopLoop` when it ends.
   */
  setLoop(id: string, wave: OscillatorType, hz: number, level: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    let loop = this.loops.get(id);
    if (!loop) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(this.master);
      osc.start();
      loop = { osc, gain };
      this.loops.set(id, loop);
    }
    const t = ctx.currentTime;
    loop.osc.frequency.setTargetAtTime(hz, t, 0.05);
    loop.gain.gain.setTargetAtTime(Math.max(0, level), t, 0.05);
  }

  stopLoop(id: string): void {
    const loop = this.loops.get(id);
    if (!loop || !this.ctx) return;
    loop.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    loop.osc.stop(this.ctx.currentTime + 0.2);
    this.loops.delete(id);
  }

  private unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = typeof window !== "undefined" ? window.AudioContext : undefined;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = makeNoise(this.ctx);
    this.applyVolume();
    const pending = [...this.pendingSamples];
    this.pendingSamples.clear();
    for (const [name, bytes] of pending) void this.decodeSample(name, bytes);
  }

  private applyVolume(): void {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(this.silent ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
