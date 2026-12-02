import { BUILDINGS, gridDims, newColony, refreshLayout, veinTiles, type ColonyState } from "./economy";

/**
 * Test helper: puts machines on the board without paying, kind by kind in `BUILDINGS` order, filling tiles in reading order
 * (dearest kind first would be a different board; this one is deliberately plain). `counts` is per kind. Throws if they do not fit.
 */
export function stock(s: ColonyState, counts: readonly number[]): ColonyState {
  s.grid = s.grid.map(() => -1);
  let at = 0;
  counts.forEach((n, kind) => {
    for (let i = 0; i < n; i++) {
      if (at >= s.grid.length) throw new Error(`stock: ${counts.join(",")} does not fit on ${s.grid.length} tiles`);
      s.grid[at++] = kind;
    }
  });
  refreshLayout(s);
  return s;
}

/** A new colony with machines already on the board, by kind id (for example `{ drone: 4, smelter: 2 }`). */
export function colonyWith(byId: Record<string, number>): ColonyState {
  return stock(newColony(), BUILDINGS.map((b) => byId[b.id] ?? 0));
}

/** `n` tiles side by side in one row, none of them an ore vein (so a rule can be read without the vein doubling). */
export function plainRun(n: number, launches = 0): number[] {
  const { cols, rows } = gridDims(launches);
  const veins = new Set(veinTiles(launches));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c + n <= cols; c++) {
      const run = Array.from({ length: n }, (_, i) => r * cols + c + i);
      if (run.every((t) => !veins.has(t))) return run;
    }
  }
  throw new Error(`no plain run of ${n}`);
}

/** `n` non-vein tiles that share no row or column, so none touches another and no rule fires (a layout where nothing helps). */
export function plainScatter(n: number, launches = 0): number[] {
  const { cols, rows } = gridDims(launches);
  const veins = new Set(veinTiles(launches));
  const search = (out: number[], from: number): number[] | null => {
    if (out.length === n) return out;
    for (let i = from; i < cols * rows; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      if (veins.has(i) || out.some((t) => Math.floor(t / cols) === r || t % cols === c)) continue;
      const found = search([...out, i], i + 1);
      if (found) return found;
    }
    return null;
  };
  const found = search([], 0);
  if (!found) throw new Error(`no plain scatter of ${n}`);
  return found;
}
