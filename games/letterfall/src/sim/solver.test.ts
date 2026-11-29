import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { findPath, findWords, neighbours, touching } from "./solver";
import { WORDS } from "./test-words";

const LETTERS = "eeeaaiioonnrrttssllddcmpbhgufywk";

function randomCells(rng: Rng, n: number): string[] {
  return Array.from({ length: n }, () => LETTERS[rng.int(0, LETTERS.length - 1)]!);
}

/** Slow reference: every simple path up to maxLen, no pruning. */
function reference(cells: string[], cols: number, rows: number, maxLen: number): Set<string> {
  const out = new Set<string>();
  const used = new Array(cols * rows).fill(false);
  const go = (cell: number, word: string): void => {
    const w = word + cells[cell];
    used[cell] = true;
    if (w.length >= 3 && WORDS.has(w)) out.add(w);
    if (w.length < maxLen) for (const n of neighbours(cell, cols, rows)) if (!used[n]) go(n, w);
    used[cell] = false;
  };
  for (let i = 0; i < cols * rows; i++) go(i, "");
  return out;
}

describe("solver", () => {
  it("matches a slow reference on 40 random 4x4 boards (words up to 6 letters)", () => {
    const rng = new Rng(11);
    for (let n = 0; n < 40; n++) {
      const cells = randomCells(rng, 16);
      const fast = new Set(findWords(cells, WORDS, { cols: 4, rows: 4, maxLen: 6 }).keys());
      expect([...fast].sort()).toEqual([...reference(cells, 4, 4, 6)].sort());
    }
  });

  it("returns paths that spell the word and touch", () => {
    const rng = new Rng(5);
    for (let n = 0; n < 50; n++) {
      const cells = randomCells(rng, 25);
      for (const [word, path] of findWords(cells, WORDS)) {
        expect(path.map((i) => cells[i]).join("")).toBe(word);
        expect(new Set(path).size).toBe(path.length);
        for (let i = 1; i < path.length; i++) expect(touching(path[i - 1]!, path[i]!)).toBe(true);
      }
    }
  });

  it("finds a known word and the diagonal move", () => {
    // c a . . .   cat runs c(0) -> a(1) -> t(7) diagonally
    const cells = ["c", "a", "x", "x", "x", "x", "x", "t", "x", "x", ...Array(15).fill("x")];
    expect(findWords(cells, WORDS).get("cat")).toEqual([0, 1, 7]);
  });

  it("firstOnly stops at one word", () => {
    const rng = new Rng(3);
    const cells = randomCells(rng, 25);
    expect(findWords(cells, WORDS, { firstOnly: true }).size).toBeLessThanOrEqual(1);
  });

  it("findPath spells typed text or says no", () => {
    const cells = ["c", "a", "x", "x", "x", "x", "x", "t", "x", "x", ...Array(15).fill("x")];
    expect(findPath(cells, "cat")).toEqual([0, 1, 7]);
    expect(findPath(cells, "cab")).toBeNull();
    expect(findPath(cells, "")).toBeNull();
  });

  it("solves a 5x5 board in 8 ms or less on average (design doc 5.2: budget on a mid phone; this is a desktop check at 3x)", () => {
    const rng = new Rng(21);
    const boards = Array.from({ length: 30 }, () => randomCells(rng, 25));
    findWords(boards[0]!, WORDS);
    const t0 = performance.now();
    for (const b of boards) findWords(b, WORDS);
    const avg = (performance.now() - t0) / boards.length;
    expect(avg).toBeLessThan(24);
  });
});
