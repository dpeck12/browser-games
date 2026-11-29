import { GameAudio, MusicPlayer, gameAudioHost, type MusicConfig, type SoundSpec } from "@bg/core/audio";
import type { SafeStorage } from "@bg/core/storage";

/**
 * The Last Ferry's sound. Effects are synthesised through core's `GameAudio` (no files, nothing to license) and the
 * music is a generated preset. Every sound has a text or visual twin on screen, so the game is fully playable muted.
 *
 * Music: about 60 bpm, a low drone with a slow minor line and no drums, which is the feel profile in the design doc
 * (4.1). It is defined here rather than in core's `music-presets.ts` (other sessions edit that file); promote it
 * there if a second game wants it. A recorded track chosen by ear is a `needs-human` board item.
 */
export const LAST_FERRY_MUSIC: MusicConfig = {
  name: "last-ferry",
  root: 45, // A2
  mode: "dorian",
  bpm: 60,
  progression: [0, 5, 3, 4],
  barsPerChord: 2,
  seed: 2343,
  energy: 0.25,
  volume: 0.17,
  layers: {
    pad: { wave: "sine", minEnergy: 0, gain: 0.7, attack: 1.5, release: 2.2, filterHz: 900, detune: 5 },
    bass: { wave: "triangle", minEnergy: 0, gain: 0.35, transpose: -12, attack: 0.1, release: 1.2, filterHz: 400, density: 0.25 },
    melody: { wave: "sine", minEnergy: 0.2, gain: 0.25, transpose: 12, attack: 0.08, release: 1.4, filterHz: 1800, density: 0.18 },
  },
};

export const SFX = {
  tap: { wave: "triangle", from: 300, to: 200, duration: 0.07, volume: 0.3, noise: 0.15 } satisfies SoundSpec,
  trustUp: { wave: "sine", from: 440, to: 660, duration: 0.18, volume: 0.25 } satisfies SoundSpec,
  trustDown: { wave: "sine", from: 440, to: 300, duration: 0.2, volume: 0.25 } satisfies SoundSpec,
  lamp: { wave: "sawtooth", from: 200, to: 600, duration: 0.3, volume: 0.2, noise: 0.5, attack: 0.05 } satisfies SoundSpec,
  note: { wave: "sine", from: 700, to: 900, duration: 0.14, volume: 0.2, noise: 0.2 } satisfies SoundSpec,
  bell: { wave: "sine", from: 330, to: 320, duration: 0.9, volume: 0.3, attack: 0.01 } satisfies SoundSpec,
  tick: { wave: "square", from: 500, to: 480, duration: 0.04, volume: 0.1 } satisfies SoundSpec,
  ending: { wave: "triangle", from: 260, to: 390, duration: 0.8, volume: 0.3, attack: 0.05 } satisfies SoundSpec,
};
export type SfxName = keyof typeof SFX;

export class FerryAudio {
  readonly audio: GameAudio;
  private readonly player: MusicPlayer;
  private wanted = false;

  constructor(storage: SafeStorage) {
    this.audio = new GameAudio(storage);
    this.player = new MusicPlayer(gameAudioHost(this.audio));
  }

  cue(name: SfxName): void {
    this.audio.play(SFX[name]);
  }

  /** Music plays while the player is in a crossing, and fades out on pause, menus and the ending. */
  music(playing: boolean): void {
    if (playing === this.wanted) return;
    this.wanted = playing;
    if (playing) this.player.play(LAST_FERRY_MUSIC);
    else this.player.stop(1);
  }
}
