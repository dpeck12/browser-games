import { GameAudio, MusicBed, type SoundSpec } from "@bg/core/audio";

/** Wobble Wheels cues. Synthesised, so nothing to license. */
export const SFX = {
  start: { wave: "sawtooth", from: 80, to: 220, duration: 0.35, volume: 0.3, noise: 0.2, attack: 0.03 } satisfies SoundSpec,
  crash: { wave: "sawtooth", from: 240, to: 40, duration: 0.5, volume: 0.45, noise: 0.7 } satisfies SoundSpec,
  finish: { wave: "triangle", from: 520, to: 1040, duration: 0.5, volume: 0.4 } satisfies SoundSpec,
  tap: { wave: "square", from: 900, to: 700, duration: 0.05, volume: 0.25 } satisfies SoundSpec,
};
export type SfxName = keyof typeof SFX;

/** Just the part of core's SafeStorage that GameAudio uses, backed by localStorage with try/catch. */
const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`wobble-wheels:${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(`wobble-wheels:${key}`, JSON.stringify(value));
    } catch {
      // Storage blocked: the mute lasts for this visit only.
    }
  },
};

export const audio = new GameAudio(store as never);
export const music = MusicBed.forAudio(audio, "wobbleWheels");

export function cue(name: SfxName): void {
  audio.play(SFX[name]);
}
