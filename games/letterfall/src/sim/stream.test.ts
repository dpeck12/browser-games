import { dailySeed } from "@bg/core";
import { describe, expect, it } from "vitest";
import { MAX_SHIFTS, boardQuality, newBoard } from "./board";
import { ColumnStream, GOLD_CHANCE } from "./stream";
import { WORDS } from "./test-words";

const dayKeys = (n: number): string[] => {
  const out: string[] = [];
  const d = new Date(Date.UTC(2026, 10, 29));
  for (let i = 0; i < n; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
};

describe("column streams", () => {
  it("give the same letters for the same seed and column, and differ between columns and seeds", () => {
    const take = (seed: number, col: number) => Array.from({ length: 40 }, ((s) => () => s.next().ch)(new ColumnStream(seed, col))).join("");
    expect(take(7, 2)).toBe(take(7, 2));
    expect(take(7, 2)).not.toBe(take(7, 3));
    expect(take(7, 2)).not.toBe(take(8, 2));
  });

  it("holds 3 to 5 vowels in each block of 10 before rare letters join", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = new ColumnStream(seed, 0);
      const first = Array.from({ length: 10 }, () => s.next().ch);
      const vowels = first.filter((c) => "aeiou".includes(c)).length;
      expect(vowels).toBeGreaterThanOrEqual(3);
      expect(vowels).toBeLessThanOrEqual(5);
    }
  });

  it("deals no rare letter in the opening grid, and gold tiles at about 1 in 20 overall", () => {
    let gold = 0;
    let total = 0;
    for (let seed = 1; seed <= 200; seed++) {
      for (let c = 0; c < 5; c++) {
        const s = new ColumnStream(seed, c);
        for (let i = 0; i < 40; i++) {
          const t = s.next();
          if (i < 10) expect("jxzq").not.toContain(t.ch);
          if (t.gold) gold++;
          total++;
        }
      }
    }
    expect(gold / total).toBeGreaterThan(GOLD_CHANCE * 0.7);
    expect(gold / total).toBeLessThan(GOLD_CHANCE * 1.3);
  });
});

describe("daily seed", () => {
  it("gives the same board for the same day and a different one on another day", () => {
    const a = newBoard(WORDS, dailySeed("letterfall", "2026-11-29"));
    const b = newBoard(WORDS, dailySeed("letterfall", "2026-11-29"));
    const c = newBoard(WORDS, dailySeed("letterfall", "2026-11-30"));
    expect(a.grid.map((t) => t.ch).join("")).toBe(b.grid.map((t) => t.ch).join(""));
    expect(a.grid.map((t) => t.ch).join("")).not.toBe(c.grid.map((t) => t.ch).join(""));
  });

  it("the next 365 days all pass the board quality gate, none needing more than 3 shifts", () => {
    for (const day of dayKeys(365)) {
      const seed = dailySeed("letterfall", day);
      const board = newBoard(WORDS, seed);
      expect(boardQuality(board.grid, WORDS).ok, day).toBe(true);
      expect(((board.usedSeed - seed) >>> 0)).toBeLessThanOrEqual(3);
      expect(board.usedSeed - seed).toBeLessThanOrEqual(MAX_SHIFTS);
    }
  });

  it("a random sample of seeds all produce a playable board (30+ words, 4 long, 7 vowels)", () => {
    for (let seed = 1; seed <= 150; seed++) {
      const q = boardQuality(newBoard(WORDS, seed * 7919).grid, WORDS);
      expect(q.words).toBeGreaterThanOrEqual(30);
      expect(q.long).toBeGreaterThanOrEqual(4);
      expect(q.vowels).toBeGreaterThanOrEqual(7);
    }
  });
});
