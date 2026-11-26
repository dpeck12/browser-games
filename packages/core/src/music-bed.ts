import type { GameAudio } from "./audio";
import { MusicPlayer, gameAudioHost, type MusicPresetName } from "./music";

/**
 * A game's background music, tied to whether the player is in play. Call `update(playing)` once a frame with
 * "is the game being played right now"; the preset starts on the way in and fades out on the way out (pause,
 * menus, game over, ads). Mute, portal mute, ads and hidden tabs are handled by the `MusicPlayer` and the
 * `GameAudio` it shares, so the bed needs no rules of its own.
 *
 *   private readonly music = MusicBed.forAudio(audio, "ringhop");     // field
 *   this.music.update(this.mode === "playing");                       // top of update(dt)
 */
export class MusicBed {
  private on = false;

  constructor(
    private readonly player: MusicPlayer,
    private readonly preset: MusicPresetName,
    /** Starting energy 0-1; the preset's own when omitted. */
    private readonly energy?: number,
    /** Seconds the music takes to fade out when play stops. */
    private readonly fadeOut = 1,
  ) {}

  /** A bed that shares a GameAudio's context, master gain and silent state. */
  static forAudio(audio: GameAudio, preset: MusicPresetName, energy?: number): MusicBed {
    return new MusicBed(new MusicPlayer(gameAudioHost(audio)), preset, energy);
  }

  /** True while the music is wanted (not the same as audible: it also waits for the first tap and respects mute). */
  get wanted(): boolean {
    return this.on;
  }

  /** Start or stop on the edge of `playing`. Cheap to call every frame. */
  update(playing: boolean): void {
    if (playing === this.on) return;
    this.on = playing;
    if (playing) this.player.play(this.preset, this.energy === undefined ? {} : { energy: this.energy });
    else this.player.stop(this.fadeOut);
  }
}
