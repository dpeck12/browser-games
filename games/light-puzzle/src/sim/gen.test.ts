import { describe, expect, it } from "vitest";
import { initialBoard, isSolved } from "./board";
import { generate, type GenOptions } from "./gen";
import { parseLevel } from "./parse";
import { solve } from "./solver";

const BASE: GenOptions = { width: 8, height: 6, beams: 2, turns: 4, loose: 1, decoys: 1, walls: 2, splitter: false, filter: false, bolted: false, parMin: 6, parMax: 10, maxStates: 40_000 };

describe("level generator", () => {
  it("is deterministic for a seed", () => {
    expect(generate(805, BASE, 20)).toEqual(generate(805, BASE, 20));
  });

  it("makes levels whose proved par is in range and that do not start solved", () => {
    let found = 0;
    for (let s = 1; s <= 400 && found < 1; s++) {
      const l = generate(s, BASE, 20);
      if (!l) continue;
      found++;
      const lv = parseLevel(l);
      expect(isSolved(lv, initialBoard(lv))).toBe(false);
      expect(solve(lv).minMoves).toBe(l.par);
      expect(l.par).toBeGreaterThanOrEqual(6);
    }
    expect(found).toBe(1);
  });
});
