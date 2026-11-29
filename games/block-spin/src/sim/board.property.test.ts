import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SHAPES, SIZE, TRAY, canPlaceAnywhere, cloneGrid, emptyGrid, fits, newGame, place, previewTurn, rotateClockwise, rowPoints, untilTurn, type Grid } from "./board";

// Property tests (#205): the board rules over many random grids and random play.

const cells = (g: Grid): number => g.flat().filter((c) => c !== 0).length;

const arbGrid: fc.Arbitrary<Grid> = fc
  .array(fc.array(fc.integer({ min: 0, max: 7 }), { minLength: SIZE, maxLength: SIZE }), { minLength: SIZE, maxLength: SIZE })
  .map((g) => g as Grid);

/** All placements that fit for tray piece i, as [ax, ay]. */
function placements(s: ReturnType<typeof newGame>, i: number): Array<[number, number]> {
  const piece = s.tray[i];
  if (!piece || piece.used) return [];
  const out: Array<[number, number]> = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (fits(s.grid, piece.shape, x, y)) out.push([x, y]);
  return out;
}

describe("block-spin properties", () => {
  it("a quarter turn keeps every cell, four turns are the identity, and the input is untouched", () => {
    fc.assert(
      fc.property(arbGrid, (g) => {
        const before = cloneGrid(g);
        const once = rotateClockwise(g);
        expect(g).toEqual(before);
        expect(cells(once)).toBe(cells(g));
        expect(rotateClockwise(rotateClockwise(rotateClockwise(once)))).toEqual(g);
      }),
      { numRuns: 200 },
    );
  });

  it("previewTurn never changes the grid it is given", () => {
    fc.assert(
      fc.property(arbGrid, fc.integer({ min: 0, max: SHAPES.length - 1 }), fc.integer({ min: 0, max: SIZE - 1 }), fc.integer({ min: 0, max: SIZE - 1 }), (g, si, ax, ay) => {
        const before = cloneGrid(g);
        previewTurn(g, SHAPES[si], ax, ay);
        previewTurn(g);
        expect(g).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });

  it("random play: cells are conserved, score never drops, the tray stays three, and the game ends exactly when nothing fits", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.array(fc.nat(10_000), { minLength: 1, maxLength: 150 }), (seed, picks) => {
        const s = newGame(seed);
        for (const k of picks) {
          if (s.over) break;
          const open = [0, 1, 2].filter((i) => placements(s, i).length > 0);
          expect(open.length, "not over, so some piece fits").toBeGreaterThan(0);
          const i = open[k % open.length] as number;
          const spots = placements(s, i);
          const [ax, ay] = spots[k % spots.length] as [number, number];
          const size = s.tray[i]!.shape.cells.length;
          const beforeCells = cells(s.grid);
          const beforeScore = s.score;
          const beforePlaced = s.placed;
          const r = place(s, i, ax, ay);
          expect(r, "a placement that fits is accepted").not.toBeNull();
          const cleared = r!.rows1.length + r!.rows2.length;
          expect(cells(s.grid)).toBe(beforeCells + size - SIZE * cleared);
          expect(s.score).toBeGreaterThanOrEqual(beforeScore + size);
          expect(s.placed).toBe(beforePlaced + 1);
          expect(s.tray).toHaveLength(TRAY);
          expect(untilTurn(s)).toBeGreaterThanOrEqual(0);
          expect(untilTurn(s)).toBeLessThanOrEqual(TRAY);
          for (const row of s.grid) for (const c of row) expect(Number.isInteger(c) && c >= 0).toBe(true);
          const anyFits = s.tray.some((p) => !p.used && canPlaceAnywhere(s.grid, p.shape));
          expect(s.over).toBe(!anyFits);
        }
      }),
      { numRuns: 30 },
    );
  });

  it("a placement that does not fit, or a used piece, changes nothing and returns null", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: -3, max: SIZE + 3 }), fc.integer({ min: -3, max: SIZE + 3 }), fc.integer({ min: 0, max: 2 }), (seed, ax, ay, i) => {
        const s = newGame(seed);
        const before = { grid: cloneGrid(s.grid), score: s.score, placed: s.placed, used: s.tray.map((p) => p.used) };
        const ok = fits(s.grid, s.tray[i]!.shape, ax, ay);
        const r = place(s, i, ax, ay);
        if (ok) {
          expect(r).not.toBeNull();
          // Placing the same piece again is refused and changes nothing more.
          const after = { grid: cloneGrid(s.grid), score: s.score, placed: s.placed };
          expect(place(s, i, ax, ay)).toBeNull();
          expect(s.grid).toEqual(after.grid);
          expect(s.score).toBe(after.score);
          expect(s.placed).toBe(after.placed);
        } else {
          expect(r).toBeNull();
          expect(s.grid).toEqual(before.grid);
          expect(s.score).toBe(before.score);
          expect(s.placed).toBe(before.placed);
          expect(s.tray.map((p) => p.used)).toEqual(before.used);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("a new game never deals a dead hand on an empty board, and is the same for the same seed", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
        const a = newGame(seed);
        const b = newGame(seed);
        expect(a.tray.map((p) => p.shape.id)).toEqual(b.tray.map((p) => p.shape.id));
        expect(a.tray.some((p) => canPlaceAnywhere(emptyGrid(), p.shape))).toBe(true);
        expect(a.over).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it("row points grow with rows cleared and with the combo, and are zero for no rows", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 8 }), fc.integer({ min: 0, max: 20 }), (rows, combo) => {
        expect(rowPoints(0, combo)).toBe(0);
        if (rows > 0) {
          expect(rowPoints(rows, combo + 1)).toBeGreaterThanOrEqual(rowPoints(rows, combo));
          expect(rowPoints(rows + 1, combo)).toBeGreaterThan(rowPoints(rows, combo));
        }
      }),
      { numRuns: 100 },
    );
  });
});
