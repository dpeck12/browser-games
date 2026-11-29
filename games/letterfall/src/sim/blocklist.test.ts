import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { newBoard, submit, type ModeId } from "./board";
import { findWords } from "./solver";
import { WORDS } from "./test-words";

const blocked = readFileSync(fileURLToPath(new URL("../../data/blocklist.txt", import.meta.url)), "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim().toLowerCase())
  .filter((l) => l && !l.startsWith("#"));
const blockedSet = new Set(blocked);

describe("block list", () => {
  it("is a reviewed list of about 500 lower-case entries", () => {
    expect(blocked.length).toBeGreaterThanOrEqual(450);
    expect(blocked.length).toBeLessThanOrEqual(650);
    for (const w of blocked) expect(w).toMatch(/^[a-z]+$/);
    expect(blockedSet.size).toBe(blocked.length);
  });

  it("has no blocked word in the accepted word set", () => {
    for (const w of WORDS.words) expect(blockedSet.has(w), w).toBe(false);
    for (const w of blocked) expect(WORDS.has(w), w).toBe(false);
  });

  it("never offers a blocked word on a generated board or its refills", () => {
    const modes: ModeId[] = ["classic", "long"];
    let checked = 0;
    for (const mode of modes) {
      for (let seed = 1; seed <= 25; seed++) {
        const board = newBoard(WORDS, seed * 7919, mode);
        for (let step = 0; step < 12 && !board.over; step++) {
          const found = findWords(board.grid.map((t) => t.ch), WORDS);
          for (const w of found.keys()) expect(blockedSet.has(w), `${w} on seed ${seed}`).toBe(false);
          checked += found.size;
          // Play the longest word so the columns refill from the streams, then look again.
          const best = [...found.entries()].sort((a, b) => b[0].length - a[0].length)[0];
          if (!best) break;
          const r = submit(board, best[1]);
          if (!r.ok) break; // a repeat or too-short best word: this board is done
        }
        for (const f of board.found) expect(blockedSet.has(f.word), f.word).toBe(false);
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it("rejects a blocked word even when its letters are on the board and connected", () => {
    const board = newBoard(WORDS, 5);
    const word = "fuck";
    board.grid = board.grid.map((t, i) => ({ ...t, ch: i < word.length ? word[i]! : "x" }));
    const r = submit(board, [0, 1, 2, 3]);
    expect(r.ok).toBe(false);
  });
});
