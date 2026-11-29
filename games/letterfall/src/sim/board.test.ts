import { describe, expect, it } from "vitest";
import { RULES, advance, expired, lengthMult, newBoard, scoreOf, submit, wordOf, type Board } from "./board";
import { chooseMove } from "./bot";
import { COLS } from "./solver";
import { WORDS } from "./test-words";
import type { Tile } from "./stream";

/** A board with a chosen grid (string of 25 letters), for rule tests. */
function boardWith(letters: string, mode: "classic" | "long" = "classic"): Board {
  const b = newBoard(WORDS, 99, mode);
  b.grid = [...letters].map((ch, i): Tile => ({ id: 1000 + i, ch, gold: false }));
  return b;
}

const PAD = "xxxxxxxxxxxxxxxxxxxxxxx";
/** Filler that is full of words, so a refill is never dead and re-dealt (a dead board would replace every tile). */
const LIVE = "restoneaipledrstaenlcimsoratenisreto";

describe("scoring", () => {
  it("uses letter values and the length multiplier", () => {
    const b = boardWith(`cat${PAD.slice(0, 22)}`);
    // c3 + a1 + t1 = 5, length 3 x1
    expect(scoreOf(b, [0, 1, 2], 0, false).points).toBe(5);
    expect(lengthMult(3)).toBe(1);
    expect(lengthMult(4)).toBe(1.5);
    expect(lengthMult(5)).toBe(2);
    expect(lengthMult(6)).toBe(3);
    expect(lengthMult(7)).toBe(4);
    expect(lengthMult(9)).toBe(5);
  });

  it("applies gold x2, chain +10% per step (max 5) and last call x1.5", () => {
    const b = boardWith(`cat${PAD.slice(0, 22)}`);
    b.grid[0] = { ...b.grid[0]!, gold: true };
    expect(scoreOf(b, [0, 1, 2], 0, false)).toEqual({ points: 10, gold: true });
    b.grid[0] = { ...b.grid[0]!, gold: false };
    expect(scoreOf(b, [0, 1, 2], 2, false).points).toBe(6);
    expect(scoreOf(b, [0, 1, 2], 9, false).points).toBe(8); // chain capped at +50%: 7.5 rounds to 8
    expect(scoreOf(b, [0, 1, 2], 0, true).points).toBe(8); // 7.5 rounds to 8
  });
});

describe("submitting a word", () => {
  it("scores a valid word, removes its tiles, drops the columns and refills from the streams", () => {
    const b = boardWith(`cat${LIVE.slice(0, 22)}`);
    const before = new Set(b.grid.map((t) => t.id));
    const r = submit(b, [0, 1, 2]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.points).toBe(5);
    expect(b.score).toBe(5);
    expect(b.started).toBe(true);
    expect(b.grid).toHaveLength(25);
    // Three new tiles, the rest kept.
    expect(b.grid.filter((t) => !before.has(t.id))).toHaveLength(3);
    // The tiles that were above the removed ones in each column kept their column.
    for (let c = 0; c < COLS; c++) expect(b.grid.filter((_, i) => i % COLS === c)).toHaveLength(5);
  });

  it("columns fall: a tile above a removed one lands in its cell", () => {
    const b = boardWith(`${LIVE.slice(0, 20)}catei`);
    const above = b.grid[15]!; // row 3, col 0: above c at row 4, col 0
    submit(b, [20, 21, 22]);
    expect(b.grid[20]!.id).toBe(above.id);
  });

  it("rejects short, bad paths, non-words and repeats without changing the board", () => {
    const b = boardWith(`cat${PAD.slice(0, 22)}`);
    const grid = b.grid.slice();
    expect(submit(b, [0, 1])).toMatchObject({ ok: false, reason: "short" });
    expect(submit(b, [0, 2, 1])).toMatchObject({ ok: false, reason: "path" });
    expect(submit(b, [0, 1, 0])).toMatchObject({ ok: false, reason: "path" });
    expect(submit(b, [3, 4, 9])).toMatchObject({ ok: false, reason: "invalid" });
    expect(b.grid).toEqual(grid);
    expect(b.started).toBe(false);
  });

  it("a repeated word scores 0 (dup) and keeps its tiles", () => {
    const b = boardWith(`cat${PAD.slice(0, 22)}`);
    submit(b, [0, 1, 2]);
    b.grid = [...`cat${PAD.slice(0, 22)}`].map((ch, i) => ({ id: 2000 + i, ch, gold: false }));
    const score = b.score;
    expect(submit(b, [0, 1, 2])).toMatchObject({ ok: false, reason: "dup" });
    expect(b.score).toBe(score);
  });

  it("long mode counts only words of 5 or more letters", () => {
    const b = boardWith(`cats${PAD.slice(0, 21)}`, "long");
    expect(submit(b, [0, 1, 2, 3])).toMatchObject({ ok: false, reason: "short" });
    expect(b.mode.seconds).toBe(120);
  });

  it("adds 1 s per letter over 4, capped at 120 s on the clock", () => {
    const layout = `plane${LIVE.slice(0, 4)}t${LIVE.slice(4, 19)}`;
    const b = boardWith(layout);
    submit(b, [0, 1, 2, 3, 4, 9]);
    expect(b.remaining).toBe(92);
    b.remaining = 119;
    b.grid = [...layout].map((ch, i) => ({ id: 3000 + i, ch, gold: false }));
    b.found = [];
    submit(b, [0, 1, 2, 3, 4, 9]);
    expect(b.remaining).toBe(RULES.clockCap);
  });

  it("wins back at most 30 s in a round", () => {
    const layout = `plane${LIVE.slice(0, 4)}t${LIVE.slice(4, 19)}`;
    const b = boardWith(layout);
    b.bonusEarned = 29;
    b.remaining = 50;
    submit(b, [0, 1, 2, 3, 4, 9]);
    expect(b.remaining).toBe(51);
    expect(b.bonusEarned).toBe(30);
  });

  it("chains words played within 3 s and breaks the chain after a slow one", () => {
    const b = boardWith(`cat${PAD.slice(0, 22)}`);
    submit(b, [0, 1, 2]);
    b.grid = [...`dog${PAD.slice(0, 22)}`].map((ch, i) => ({ id: 4000 + i, ch, gold: false }));
    advance(b, 2);
    const quick = submit(b, [0, 1, 2]);
    expect(quick.ok && quick.chain).toBe(1);
    b.grid = [...`pig${PAD.slice(0, 22)}`].map((ch, i) => ({ id: 5000 + i, ch, gold: false }));
    advance(b, 3.5);
    const slow = submit(b, [0, 1, 2]);
    expect(slow.ok && slow.chain).toBe(0);
  });

  it("scores x1.5 in the last 15 seconds", () => {
    const b = boardWith(`cat${PAD.slice(0, 22)}`);
    submit(b, [0, 1, 2]);
    b.found = [];
    b.grid = [...`cat${PAD.slice(0, 22)}`].map((ch, i) => ({ id: 6000 + i, ch, gold: false }));
    b.remaining = 10;
    b.lastWordAt = -Infinity;
    const r = submit(b, [0, 1, 2]);
    expect(r.ok && r.lastCall).toBe(true);
    expect(r.ok && r.points).toBe(8);
  });
});

describe("the clock", () => {
  it("does not run before the first word, and the round is over 1.5 s after it hits 0", () => {
    const b = newBoard(WORDS, 5);
    advance(b, 30);
    expect(b.remaining).toBe(90);
    expect(expired(b)).toBe(false);
    b.started = true;
    advance(b, 90);
    expect(expired(b)).toBe(true);
    expect(b.over).toBe(false);
    advance(b, 1.5);
    expect(b.over).toBe(true);
  });

  it("a swipe begun before 0 s counts if released within 1.5 s, one begun after does not", () => {
    const mk = (): Board => {
      const b = boardWith(`cat${PAD.slice(0, 22)}`);
      b.started = true;
      b.remaining = -0.5;
      return b;
    };
    expect(submit(mk(), [0, 1, 2], 0.4).ok).toBe(true);
    expect(submit(mk(), [0, 1, 2], -0.2)).toMatchObject({ ok: false, reason: "time" });
    const late = mk();
    late.remaining = -1.6;
    expect(submit(late, [0, 1, 2], 0.4)).toMatchObject({ ok: false, reason: "time" });
  });
});

describe("no soft-lock", () => {
  it("after every word of a long bot round a valid word exists, and a re-deal never loops 3 times in a row", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const b = newBoard(WORDS, seed * 131);
      for (let n = 0; n < 60 && !b.over; n++) {
        const move = chooseMove(b, n % 2 ? "short" : "best");
        if (!move) break;
        const redealsBefore = b.redeals;
        submit(b, move.path);
        expect(b.redeals - redealsBefore).toBeLessThan(RULES.maxRedeals);
        expect(chooseMove(b, "best"), `seed ${seed} word ${n}`).not.toBeNull();
        b.remaining = 60;
      }
    }
  });

  it("wordOf spells a path", () => {
    expect(wordOf(boardWith(`cat${PAD.slice(0, 22)}`), [0, 1, 2])).toBe("cat");
  });
});
