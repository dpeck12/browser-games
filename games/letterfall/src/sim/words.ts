/**
 * The accepted word list. Pure logic: built from the lines of public/words.txt (sorted, lower case, 3 to 10 letters).
 * `has` is a Set lookup; `hasPrefix` is a binary search on the sorted array, which is all the solver needs to prune.
 */
export class WordList {
  readonly words: readonly string[];
  private readonly set: Set<string>;

  constructor(words: readonly string[]) {
    this.words = [...words].sort();
    this.set = new Set(this.words);
  }

  static parse(text: string): WordList {
    return new WordList(text.split(/\r?\n/).map((w) => w.trim().toLowerCase()).filter((w) => w.length > 0));
  }

  get size(): number {
    return this.words.length;
  }

  has(word: string): boolean {
    return this.set.has(word);
  }

  /** True when some word starts with `prefix` (a word counts as a prefix of itself). */
  hasPrefix(prefix: string): boolean {
    let lo = 0;
    let hi = this.words.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.words[mid]! < prefix) lo = mid + 1;
      else hi = mid;
    }
    return lo < this.words.length && this.words[lo]!.startsWith(prefix);
  }
}

export const MIN_LEN = 3;
export const MAX_LEN = 10;
