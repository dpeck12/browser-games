import { Rng, hashSeed } from "@bg/core";

/** A letter on the board. `id` is unique per round, so the render layer can follow a tile as it falls. */
export interface Tile {
  id: number;
  ch: string;
  gold: boolean;
}

/** Letter values (design doc 6.1). */
export const LETTER_VALUE: Readonly<Record<string, number>> = {
  a: 1, e: 1, i: 1, o: 1, u: 1, l: 1, n: 1, s: 1, t: 1, r: 1,
  d: 2, g: 2,
  b: 3, c: 3, m: 3, p: 3,
  f: 4, h: 4, v: 4, w: 4, y: 4,
  k: 5,
  j: 8, x: 8,
  q: 10, z: 10,
};

const VOWELS: [string, number][] = [["a", 8], ["e", 12], ["i", 7], ["o", 7], ["u", 3]];
const CONSONANTS: [string, number][] = [
  ["t", 9], ["n", 7], ["s", 7], ["r", 7], ["l", 5], ["d", 4], ["g", 3], ["c", 3], ["m", 3], ["p", 3],
  ["h", 3], ["b", 2], ["f", 2], ["w", 2], ["y", 2], ["v", 1], ["k", 1],
];
const RARE = ["j", "x", "z", "q"];

/** Letters per block: each block holds 3 to 5 vowels (design doc 1.5). */
const BLOCK = 10;
/** Rare letters join the stream after the opening grid and its first refill (design doc 1.5, "30 to 60 s"). */
const RARE_FROM = 10;
const RARE_CHANCE = 1 / 25;
export const GOLD_CHANCE = 1 / 20;

function weighted(rng: Rng, table: [string, number][]): string {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [ch, w] of table) {
    r -= w;
    if (r < 0) return ch;
  }
  return table[0]![0];
}

/** The seeded letter sequence for one column. Same seed and column give the same letters in the same order. */
export class ColumnStream {
  private readonly rng: Rng;
  private block: string[] = [];
  private index = 0;

  constructor(seed: number, readonly column: number) {
    this.rng = new Rng(hashSeed(`${seed}:col${column}`));
  }

  /** Letters taken so far. */
  get taken(): number {
    return this.index;
  }

  private refill(): void {
    const vowels = this.rng.int(3, 5);
    const letters: string[] = [];
    for (let i = 0; i < vowels; i++) letters.push(weighted(this.rng, VOWELS));
    for (let i = vowels; i < BLOCK; i++) letters.push(weighted(this.rng, CONSONANTS));
    // Fisher-Yates with the stream's own rng.
    for (let i = letters.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [letters[i], letters[j]] = [letters[j]!, letters[i]!];
    }
    this.block = letters;
  }

  /** The next letter and whether it is gold. */
  next(): { ch: string; gold: boolean } {
    if (this.block.length === 0) this.refill();
    let ch = this.block.pop()!;
    // The rare roll always consumes one random number, so the stream does not depend on the player's words.
    const rare = this.rng.next() < RARE_CHANCE && this.index >= RARE_FROM;
    if (rare) ch = RARE[this.rng.int(0, RARE.length - 1)]!;
    const gold = this.rng.next() < GOLD_CHANCE;
    this.index++;
    return { ch, gold };
  }
}
