import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyMove, boardKey, initialBoard, isFreeCell, isLegal, isSolved, legalMoves, trace } from "./board";
import { generate, type GenOptions } from "./gen";
import { parseLevel } from "./parse";
import { replay, solve } from "./solver";
import type { Board, Level } from "./types";

// Property tests (#205): the same rules as board.test.ts and gen.test.ts, but over many generated inputs.
// fast-check prints the seed and the shrunk counterexample on failure; replay with { seed, path } from the report.

const BASE: GenOptions = { width: 8, height: 6, beams: 2, turns: 4, loose: 1, decoys: 1, walls: 2, splitter: false, filter: false, bolted: false, parMin: 6, parMax: 10, maxStates: 40_000 };

/** A level with loose, turnable and fixed pieces, so every kind of move exists. */
const LOOSE = parseLevel({
  id: "prop",
  name: "prop",
  par: 1,
  map: `
    R> .  .  /+ .  .  .
    .  .  \\  .  .  \\+ .
    .  #  .  .  /! .  .
    .  .  .  \\  .  .  Lr
  `,
});

const moveIndexes = fc.array(fc.nat(10_000), { minLength: 0, maxLength: 25 });

/** Follow `picks` through legal moves from the start board; returns every board visited. */
function walk(level: Level, picks: number[]): Board[] {
  const seen: Board[] = [initialBoard(level)];
  for (const k of picks) {
    const board = seen[seen.length - 1] as Board;
    const moves = legalMoves(level, board);
    if (moves.length === 0) break;
    seen.push(applyMove(board, moves[k % moves.length]!));
  }
  return seen;
}

describe("light-puzzle properties", () => {
  it("a generated level is solvable, its par is the proved minimum, and the solution replays to solved", () => {
    const check = (seed: number): boolean => {
      const l = generate(seed, BASE, 20);
      if (!l) return false; // The generator may give up on a seed; that is allowed, a wrong level is not.
      const level = parseLevel(l);
      expect(isSolved(level, initialBoard(level))).toBe(false);
      const r = solve(level);
      expect(r.solvable).toBe(true);
      expect(r.minMoves).toBe(l.par);
      expect(l.par).toBeGreaterThanOrEqual(BASE.parMin);
      expect(l.par).toBeLessThanOrEqual(BASE.parMax);
      expect(isSolved(level, replay(level, r.path))).toBe(true);
      return true;
    };
    // Always check one level (same search as gen.test.ts), however slow the machine is; the property then adds
    // more seeds only while there is time, so a loaded machine never ends with zero checked.
    let seed = 1;
    while (!check(seed) && seed < 400) seed++;
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 400 }), (s) => {
        check(s);
      }),
      { numRuns: 6, interruptAfterTimeLimit: 8_000 },
    );
  });

  it("any run of legal moves keeps pieces on free floor, one to a cell, and never changes the board it started from", () => {
    fc.assert(
      fc.property(moveIndexes, (picks) => {
        const start = initialBoard(LOOSE);
        const startKey = boardKey(start);
        const boards = walk(LOOSE, picks);
        expect(boardKey(start)).toBe(startKey);
        for (const b of boards) {
          const cells = new Set<string>();
          b.forEach((p, i) => {
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThan(LOOSE.width);
            expect(p.y).toBeLessThan(LOOSE.height);
            expect(LOOSE.walls[p.y * LOOSE.width + p.x]).toBe(false);
            expect(cells.has(`${p.x},${p.y}`)).toBe(false);
            cells.add(`${p.x},${p.y}`);
            // Only loose pieces ever leave their starting cell.
            const def = LOOSE.pieces[i]!;
            if (def.mobility !== "loose") expect([p.x, p.y]).toEqual([def.x, def.y]);
          });
        }
      }),
      { numRuns: 150 },
    );
  });

  it("every move the generator of moves offers is legal, and turning twice is the identity", () => {
    fc.assert(
      fc.property(moveIndexes, (picks) => {
        const board = walk(LOOSE, picks).at(-1) as Board;
        for (const m of legalMoves(LOOSE, board)) {
          expect(isLegal(LOOSE, board, m)).toBe(true);
          if (m.kind === "rotate") expect(boardKey(applyMove(applyMove(board, m), m))).toBe(boardKey(board));
          if (m.kind === "move") expect(isFreeCell(LOOSE, board, m.x, m.y)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  it("tracing never throws, and 'solved' agrees with every lantern being lit", () => {
    fc.assert(
      fc.property(moveIndexes, (picks) => {
        const b = walk(LOOSE, picks).at(-1) as Board;
        const t = trace(LOOSE, b);
        expect(t.lit.length).toBe(LOOSE.lanterns.length);
        expect(t.solved).toBe(t.lit.every(Boolean));
        expect(isSolved(LOOSE, b)).toBe(t.solved);
      }),
      { numRuns: 150 },
    );
  });

  it("the same moves on the same level give the same board (the solver depends on this)", () => {
    fc.assert(
      fc.property(moveIndexes, (picks) => {
        expect(boardKey(walk(LOOSE, picks).at(-1) as Board)).toBe(boardKey(walk(LOOSE, picks).at(-1) as Board));
      }),
      { numRuns: 50 },
    );
  });
});
