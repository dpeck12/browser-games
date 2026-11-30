import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { SHAPES, SIZE, TRAY, canPlaceAnywhere, cloneGrid, drawTray, emptyGrid, fits, fullRows, newGame, place, previewTurn, rotateClockwise, rowPoints, untilTurn, type GameState, type Shape } from "./board";

const shape = (id: string): Shape => SHAPES.find((s) => s.id === id)!;

function stateWith(grid: ReturnType<typeof emptyGrid>, ids: string[], used = 0): GameState {
  const s = newGame(1);
  s.grid = grid;
  s.tray = ids.map((id, i) => ({ shape: shape(id), used: i < used }));
  return s;
}

describe("Block Spin rules", () => {
  it("a quarter turn clockwise: top-left goes top-right, bottom-left goes top-left", () => {
    const g = emptyGrid();
    g[0]![0] = 1;
    g[SIZE - 1]![0] = 2;
    const r = rotateClockwise(g);
    expect(r[0]![SIZE - 1]).toBe(1);
    expect(r[0]![0]).toBe(2);
  });

  it("four turns come back to where they started", () => {
    const g = emptyGrid();
    g[1]![2] = 3;
    g[5]![6] = 4;
    g[7]![0] = 5;
    expect(rotateClockwise(rotateClockwise(rotateClockwise(rotateClockwise(g))))).toEqual(g);
  });

  it("only full rows clear: a full column stays", () => {
    const g = emptyGrid();
    for (let y = 0; y < SIZE; y++) g[y]![3] = 1;
    expect(fullRows(g)).toEqual([]);
    const h = emptyGrid();
    h[4]!.fill(2);
    expect(fullRows(h)).toEqual([4]);
  });

  it("placing checks the edges and overlaps", () => {
    const g = emptyGrid();
    g[0]![0] = 1;
    expect(fits(g, shape("h3"), 0, 0)).toBe(false);
    expect(fits(g, shape("h3"), 1, 0)).toBe(true);
    expect(fits(g, shape("h3"), SIZE - 2, 0)).toBe(false);
    expect(fits(g, shape("v3"), 0, SIZE - 2)).toBe(false);
  });

  it("filling a row clears it straight away and scores cells plus the row bonus", () => {
    const g = emptyGrid();
    for (let x = 0; x < SIZE - 1; x++) g[7]![x] = 1;
    const s = stateWith(g, ["dot", "dot", "dot"]);
    const r = place(s, 0, SIZE - 1, 7)!;
    expect(r.rows1).toEqual([7]);
    expect(fullRows(s.grid)).toEqual([]);
    expect(r.turned).toBe(false);
    expect(s.score).toBe(1 + rowPoints(1, 1));
  });

  it("the board turns when the tray is used up, and a column built before the turn clears after it", () => {
    const g = emptyGrid();
    for (let y = 0; y < SIZE - 1; y++) g[y]![0] = 1; // left column, one short at the bottom
    const s = stateWith(g, ["dot", "dot", "dot"], 2);
    const r = place(s, 2, 0, SIZE - 1)!;
    expect(r.rows1).toEqual([]); // a column is not a row
    expect(r.turned).toBe(true);
    expect(fullRows(r.afterTurn)).toEqual([0]); // the left column is now the top row
    expect(r.rows2).toEqual([0]);
    expect(s.grid.every((row) => row.every((c) => c === 0))).toBe(true);
    expect(s.turns).toBe(1);
    expect(untilTurn(s)).toBe(TRAY); // a fresh tray
  });

  it("an unused piece cannot be placed twice, and a misfit returns null without changing anything", () => {
    const s = newGame(5);
    const before = cloneGrid(s.grid);
    expect(place(s, 0, SIZE, 0)).toBeNull();
    expect(s.grid).toEqual(before);
    const piece = s.tray[0]!;
    let placed = false;
    for (let y = 0; y < SIZE && !placed; y++) for (let x = 0; x < SIZE && !placed; x++) if (place(s, 0, x, y)) placed = true;
    expect(placed).toBe(true);
    expect(piece.used).toBe(true);
    expect(place(s, 0, 0, 0)).toBeNull();
  });

  it("combos multiply: consecutive clearing placements are worth more", () => {
    expect(rowPoints(1, 1)).toBe(10);
    expect(rowPoints(1, 3)).toBe(30);
    expect(rowPoints(2, 1)).toBe(40);
    expect(rowPoints(0, 5)).toBe(0);
  });

  it("the game is over when no tray piece fits", () => {
    const g = emptyGrid();
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) g[y]![x] = (x + y) % 2 === 0 ? 1 : 0; // checkerboard: only singles fit
    const s = stateWith(g, ["h2", "v2", "sq2"]);
    s.over = !s.tray.some((p) => canPlaceAnywhere(s.grid, p.shape));
    expect(s.over).toBe(true);
  });

  it("every tray has a placeable piece whenever the board allows one", () => {
    const rng = new Rng(77);
    const g = emptyGrid();
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) g[y]![x] = (x * 3 + y * 5) % 4 === 0 ? 0 : 1;
    for (let i = 0; i < 50; i++) {
      const tray = drawTray(g, rng);
      expect(tray).toHaveLength(TRAY);
      if (SHAPES.some((sh) => canPlaceAnywhere(g, sh))) expect(tray.some((p) => canPlaceAnywhere(g, p.shape))).toBe(true);
    }
  });

  it("is deterministic from a seed", () => {
    expect(newGame(9).tray.map((p) => p.shape.id)).toEqual(newGame(9).tray.map((p) => p.shape.id));
    expect(newGame(9).tray.map((p) => p.shape.id)).not.toEqual(newGame(10).tray.map((p) => p.shape.id));
  });
});

// --- bots ---------------------------------------------------------------------------------------------------

/** Plays random legal placements. The "doesn't think" player. */
function randomBot(seed: number): GameState {
  const s = newGame(seed);
  const pick = new Rng(seed ^ 0x9e3779b9);
  let guard = 2000;
  while (!s.over && guard-- > 0) {
    const options: Array<[number, number, number]> = [];
    s.tray.forEach((p, i) => {
      if (p.used) return;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (fits(s.grid, p.shape, x, y)) options.push([i, x, y]);
    });
    const o = pick.pick(options);
    place(s, o[0], o[1], o[2]);
  }
  return s;
}

/** Prefers placements that finish rows now, then ones that fill rows nearly full, then ones hugging filled cells. The "thinks one move ahead" player. */
function carefulBot(seed: number): GameState {
  const s = newGame(seed);
  let guard = 2000;
  while (!s.over && guard-- > 0) {
    let best: [number, number, number] | null = null;
    let bestScore = -Infinity;
    s.tray.forEach((p, i) => {
      if (p.used) return;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (!fits(s.grid, p.shape, x, y)) continue;
          const g = cloneGrid(s.grid);
          for (const [dx, dy] of p.shape.cells) g[y + dy]![x + dx] = 1;
          const rows = fullRows(g).length;
          let touch = 0;
          for (const [dx, dy] of p.shape.cells) {
            for (const [nx, ny] of [[x + dx - 1, y + dy], [x + dx + 1, y + dy], [x + dx, y + dy - 1], [x + dx, y + dy + 1]] as const) {
              if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || s.grid[ny]![nx] !== 0) touch++;
            }
          }
          let rowFill = 0;
          for (const [, dy] of p.shape.cells) rowFill += g[y + dy]!.filter((c) => c !== 0).length;
          const score = rows * 100 + touch * 2 + rowFill;
          if (score > bestScore) {
            bestScore = score;
            best = [i, x, y];
          }
        }
      }
    });
    if (!best) break;
    place(s, best[0], best[1], best[2]);
  }
  return s;
}

const median = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;

describe("Block Spin balance (bots)", () => {
  const random = Array.from({ length: 30 }, (_, i) => randomBot(i + 1));
  const careful = Array.from({ length: 30 }, (_, i) => carefulBot(i + 1));

  it("every game ends", () => {
    for (const s of [...random, ...careful]) expect(s.over).toBe(true);
  });

  it("a player who does not think is dead within a minute or so: median 8 to 40 pieces", () => {
    const m = median(random.map((s) => s.placed));
    expect(m).toBeGreaterThanOrEqual(8);
    expect(m).toBeLessThanOrEqual(40);
  });

  it("thinking pays: the careful bot lasts at least 2x as long and scores at least 2x as much as the random one", () => {
    expect(median(careful.map((s) => s.placed))).toBeGreaterThanOrEqual(2 * median(random.map((s) => s.placed)));
    expect(median(careful.map((s) => s.score))).toBeGreaterThanOrEqual(2 * median(random.map((s) => s.score)));
  });

  it("the careful bot is not unbeatable: median run under 400 pieces", () => {
    expect(median(careful.map((s) => s.placed))).toBeLessThan(400);
  });

  it("the turn happens: careful games rotate the board many times", () => {
    expect(median(careful.map((s) => s.turns))).toBeGreaterThan(3);
  });
});

describe("previewTurn", () => {
  it("shows a column turning into a full row, without changing the board", () => {
    const g = emptyGrid();
    for (let y = 0; y < SIZE - 1; y++) g[y]![0] = 1;
    const before = cloneGrid(g);
    const pv = previewTurn(g, shape("dot"), 0, SIZE - 1)!;
    expect(pv.rows).toEqual([0]);
    expect(g).toEqual(before);
  });

  it("matches what place() really does for the last piece of a tray", () => {
    const g = emptyGrid();
    for (let y = 0; y < SIZE - 1; y++) g[y]![0] = 1;
    const s = stateWith(g, ["dot", "dot", "dot"], 2);
    const pv = previewTurn(s.grid, shape("dot"), 0, SIZE - 1)!;
    const res = place(s, 2, 0, SIZE - 1)!;
    expect(pv.rows).toEqual(res.rows2);
    expect(pv.grid.map((r) => r.map((c) => c !== 0))).toEqual(res.afterTurn.map((r) => r.map((c) => c !== 0)));
  });

  it("with no piece it previews the turn of the current board; a piece that does not fit gives null", () => {
    const g = emptyGrid();
    g[0]![0] = 1;
    expect(previewTurn(g)!.grid[0]![SIZE - 1]).toBe(1);
    expect(previewTurn(g, shape("dot"), 0, 0)).toBeNull();
  });
});
