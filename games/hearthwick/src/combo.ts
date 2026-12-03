/**
 * Escalating feedback for a cascade chain (design doc 4.2). Pure numbers, so a test can hold them to their caps: the scene
 * (play.ts, combo-fx.ts) only reads them. Step 1 is the player's own match, step 2 the first fall that matched, and so on.
 */

/** Semitones of the major pentatonic ladder above the base note: E F# G# B C#, then the same an octave up. */
export const PENTATONIC = [0, 2, 4, 7, 9] as const;
/** Steps past this repeat the top rung. The ceiling is 14 semitones above the base. */
export const CHAIN_PITCH_CAP = 7;
/** Base note of the ladder in Hz: E4, the root of the music (E major, melody E3 to B4), so the ladder never clashes with it. */
export const CHAIN_BASE_HZ = 330;

/** Semitones above the base note for chain step `step` (1 and up). */
export function chainSemitones(step: number): number {
  const n = Math.min(CHAIN_PITCH_CAP, Math.max(1, Math.floor(step))) - 1;
  return (PENTATONIC[n % PENTATONIC.length] ?? 0) + 12 * Math.floor(n / PENTATONIC.length);
}

/** Frequency of the match note at chain step `step`. */
export const chainHz = (step: number): number => CHAIN_BASE_HZ * 2 ** (chainSemitones(step) / 12);

/** The word shown at a chain length, or "" below the first threshold. */
export const CHAIN_WORDS: readonly { from: number; word: string }[] = [
  { from: 3, word: "Sweet" },
  { from: 4, word: "Great" },
  { from: 5, word: "Wonderful" },
];

export function chainWord(step: number): string {
  let word = "";
  for (const w of CHAIN_WORDS) if (step >= w.from) word = w.word;
  return word;
}

export interface ChainFx {
  /** Particles per cleared tile and the largest particle radius. */
  perTile: number;
  sizeMax: number;
  /** Shake trauma to add (0 to 1; Shake squares it). */
  shake: number;
  /** Screen flash strength, 0 for none. */
  flash: number;
  /** Seconds of freeze at the start of the step. */
  pause: number;
  /** Seconds of half-speed after it. */
  slow: number;
  /** Banner text: "" below chain 2, "x2", "Sweet!  x3". */
  label: string;
}

/** What chain step `step` adds. `reduced` removes shake, flash, pause and slow-mo, and keeps the text and the particles' size. */
export function chainFx(step: number, reduced: boolean): ChainFx {
  const k = Math.min(6, Math.max(1, Math.floor(step))) - 1;
  const word = chainWord(step);
  return {
    perTile: 6 + 2 * k,
    sizeMax: 7 + 1.5 * k,
    shake: reduced || step < 3 ? 0 : Math.min(0.9, 0.15 + 0.15 * k),
    flash: reduced || step < 4 ? 0 : Math.min(0.5, 0.15 + 0.1 * (step - 4)),
    pause: reduced || step < 4 ? 0 : 0.05,
    slow: reduced || step < 6 ? 0 : 0.45,
    label: step < 2 ? "" : word ? `${word}!  x${step}` : `x${step}`,
  };
}
