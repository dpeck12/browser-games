import { varyPitch, type GameAudio, type SoundSpec } from "@bg/core";

/** Floppy Knights sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** A pillow swing: a short airy whoosh. */
  swing: { wave: "sawtooth", from: 420, to: 140, duration: 0.14, volume: 0.16, noise: 0.7, attack: 0.02 } satisfies SoundSpec,
  /** A body hit: a soft thump. */
  hit: { wave: "triangle", from: 220, to: 70, duration: 0.18, volume: 0.4, noise: 0.35 } satisfies SoundSpec,
  /** A head hit: the same thump, higher and bigger. */
  headHit: { wave: "triangle", from: 300, to: 80, duration: 0.26, volume: 0.5, noise: 0.4 } satisfies SoundSpec,
  /** A hit into a brace: a dull pat. */
  blocked: { wave: "sine", from: 160, to: 100, duration: 0.1, volume: 0.28, noise: 0.2 } satisfies SoundSpec,
  /** Raising the pillow to brace. */
  brace: { wave: "square", from: 300, to: 380, duration: 0.07, volume: 0.1 } satisfies SoundSpec,
  /** You won the round. */
  roundWon: { wave: "triangle", from: 520, to: 1040, duration: 0.45, volume: 0.36 } satisfies SoundSpec,
  /** You lost the round (flattened). */
  roundLost: { wave: "sawtooth", from: 330, to: 55, duration: 0.6, volume: 0.36, noise: 0.3 } satisfies SoundSpec,
  /** Next rival, or a rematch, after the results screen. */
  advance: { wave: "square", from: 660, to: 990, duration: 0.12, volume: 0.22 } satisfies SoundSpec,
};

export type Cue =
  | { kind: "swing"; own?: boolean }
  | { kind: "hit"; head: boolean; blocked: boolean }
  | { kind: "brace" }
  | { kind: "round"; won: boolean }
  | { kind: "advance" };

/** Hits pick their sound by head and block (the sim has no force value), and pitch varies a little so repeats do not buzz. */
export function playCue(audio: Pick<GameAudio, "play">, cue: Cue, random: () => number = Math.random): void {
  switch (cue.kind) {
    case "swing":
      audio.play(SFX.swing, { pitch: varyPitch(1, 0.08, random), volume: cue.own === false ? 0.6 : 1 });
      break;
    case "hit":
      audio.play(cue.blocked ? SFX.blocked : cue.head ? SFX.headHit : SFX.hit, { pitch: varyPitch(1, 0.06, random) });
      break;
    case "brace":
      audio.play(SFX.brace);
      break;
    case "round":
      audio.play(cue.won ? SFX.roundWon : SFX.roundLost);
      break;
    case "advance":
      audio.play(SFX.advance);
      break;
  }
}
