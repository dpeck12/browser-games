import { MusicPlayer, gameAudioHost, type GameAudio, type SoundSpec } from "@bg/core";

/**
 * Merge Dock sound: synthesised cues (nothing to license), a tide swell now and then, and the shared
 * generative music bed (`mergeDock` preset). Everything goes through `GameAudio` or the music host, so the
 * mute button, the portal's mute and ad breaks silence all of it. Edit by ear at sfxr.me; the shapes below
 * are first guesses and nobody has listened to them yet (see #25).
 */
export type Cue =
  | { kind: "merge"; tier: number }
  | { kind: "deliver" }
  | { kind: "ship-arrive" }
  | { kind: "sail"; happy: boolean }
  | { kind: "lost" };

/** Merge pop: a short soft pluck that climbs a whole tone-ish per tier, so bigger crates sound higher and brighter. */
export function mergePop(tier: number): SoundSpec {
  const from = 330 * 2 ** (Math.min(Math.max(tier, 1), 8) * 0.1);
  return { wave: "triangle", from, to: from * 1.5, duration: 0.11, volume: 0.2 };
}

export const SFX = {
  /** A crate lands on the deck: a low thud with a little noise. */
  thunk: { wave: "sine", from: 150, to: 62, duration: 0.14, volume: 0.32, noise: 0.35 },
  /** A ship comes in: a low horn. */
  horn: { wave: "sawtooth", from: 132, to: 124, duration: 0.55, volume: 0.2, noise: 0.08, attack: 0.07 },
  /** A ship sails off full: a bright rising two-note horn. */
  happy: { wave: "triangle", from: 392, to: 588, duration: 0.34, volume: 0.28 },
  /** A ship sails off without its cargo: a sinking horn. */
  sad: { wave: "sawtooth", from: 230, to: 110, duration: 0.5, volume: 0.22, noise: 0.06, attack: 0.04 },
  /** The day is lost. */
  lost: { wave: "sawtooth", from: 300, to: 58, duration: 0.65, volume: 0.32, noise: 0.25 },
  /** One swell of the tide: soft filtered-sounding noise that fades in and out. */
  tide: { wave: "sine", from: 70, to: 90, duration: 2.4, volume: 0.07, noise: 0.9, attack: 1.0 },
} as const satisfies Record<string, SoundSpec>;

/** Seconds between tide swells while a day is being played. */
export const TIDE_EVERY = 6;

export class DockSound {
  private readonly music: MusicPlayer;
  private musicOn = false;
  private tideIn = 2;

  constructor(private readonly audio: GameAudio) {
    this.music = new MusicPlayer(gameAudioHost(audio));
  }

  cue(c: Cue): void {
    switch (c.kind) {
      case "merge":
        this.audio.play(mergePop(c.tier));
        break;
      case "deliver":
        this.audio.play(SFX.thunk);
        break;
      case "ship-arrive":
        this.audio.play(SFX.horn);
        break;
      case "sail":
        this.audio.play(c.happy ? SFX.happy : SFX.sad);
        break;
      case "lost":
        this.audio.play(SFX.lost);
        break;
    }
  }

  /** Call once a frame with the scene's mode: music and tide play only while a day is being played. */
  update(dt: number, mode: string): void {
    const playing = mode === "playing";
    if (playing && !this.musicOn) {
      this.musicOn = true;
      this.tideIn = 2;
      this.music.play("mergeDock", { energy: 0.35 });
    } else if (!playing && this.musicOn) {
      this.musicOn = false;
      this.music.stop(1);
    }
    if (!playing) return;
    this.tideIn -= dt;
    if (this.tideIn <= 0) {
      this.tideIn = TIDE_EVERY;
      this.audio.play(SFX.tide);
    }
  }
}
