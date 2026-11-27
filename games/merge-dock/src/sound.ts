import type { GameAudio } from "@bg/core";

/**
 * Merge Dock sound: recorded CC0 files only (see `public/CREDITS.md`), no sound is synthesised in code.
 * Playgama rejects code-synthesised sound and procedural music (rules 3.3.1 and 3.3.2). Everything goes
 * through `GameAudio`, so the mute button, the portal's mute, ad breaks and a hidden tab silence all of it.
 * A file that fails to load is simply silent.
 */
export type Cue =
  | { kind: "merge"; tier: number }
  | { kind: "deliver" }
  | { kind: "ship-arrive" }
  | { kind: "sail"; happy: boolean }
  | { kind: "lost" };

/** Sample name to file. Relative URLs so the build works from any folder on a portal. */
export const SAMPLE_FILES = {
  thunk: "./sfx/thunk.ogg",
  pop: "./sfx/pop.ogg",
  horn: "./sfx/horn.ogg",
  happy: "./sfx/happy.ogg",
  sad: "./sfx/sad.ogg",
  lost: "./sfx/lost.ogg",
  move: "./sfx/move.ogg",
  day: "./sfx/day.ogg",
  music: "./music/music.ogg",
} as const;

export type SampleName = keyof typeof SAMPLE_FILES;

/** Playback gain per sample. The files are level-matched, so these set the mix: the music sits well under the cues. */
export const LEVELS: Record<SampleName, number> = {
  thunk: 0.8,
  pop: 0.7,
  horn: 0.5,
  happy: 0.7,
  sad: 0.6,
  lost: 0.8,
  move: 0.5,
  day: 0.7,
  music: 0.3,
};

/**
 * Start fetching the sound cues. Call once at start-up; playback waits for the player's first tap. The music (1.1 MB, the
 * biggest file by far) is NOT fetched here: `DockSound.update` requests it when the first day starts, so it does not
 * compete with the game's code and fonts on a slow link (bundle budget, 27 Nov 2026).
 */
export function loadDockSamples(audio: GameAudio): void {
  for (const [name, url] of Object.entries(SAMPLE_FILES)) if (name !== "music") void audio.loadSample(name, url);
}

/** Merge pop pitch: a little higher for each crate tier, as a playback rate. */
export function mergeRate(tier: number): number {
  return 2 ** (Math.min(Math.max(tier, 1), 8) * 0.04 - 0.1);
}

export class DockSound {
  private music: { stop(fadeOut?: number): void } | null = null;
  /** The music file is fetched once, the first time a day is played. */
  private musicRequested = false;
  private musicRequested = false;

  constructor(private readonly audio: GameAudio) {}

  /** One recorded sample at its mix level (or `volume`). Silent if the file is not loaded. */
  play(name: SampleName, volume = LEVELS[name], rate = 1): void {
    this.audio.playSample(name, volume, rate);
  }

  cue(c: Cue): void {
    switch (c.kind) {
      case "merge":
        this.play("pop", LEVELS.pop, mergeRate(c.tier));
        break;
      case "deliver":
        this.play("thunk");
        break;
      case "ship-arrive":
        this.play("horn");
        break;
      case "sail":
        this.play(c.happy ? "happy" : "sad");
        break;
      case "lost":
        this.play("lost");
        break;
    }
  }

  /** Call once a frame with the scene's mode: the music loops only while a day is being played. */
  update(_dt: number, mode: string): void {
    const playing = mode === "playing";
    if (!playing) {
      if (this.music) {
        this.music.stop(1);
        this.music = null;
      }
      return;
    }
    if (!this.musicRequested) {
      this.musicRequested = true;
      void this.audio.loadSample("music", SAMPLE_FILES.music);
    }
    if (!this.musicRequested) {
      this.musicRequested = true;
      void this.audio.loadSample("music", SAMPLE_FILES.music);
    }
    // Retries every frame until the player's first tap has unlocked audio and the file has decoded.
    if (!this.music) {
      this.music = this.audio.playSampleLoop("music", LEVELS.music, 2);
    }
  }
}
