import { BUILDINGS, dimsOf, previewPlace, veinTiles, TUNING, type ColonyState } from "./sim/economy";

/**
 * Board helpers that need no PixiJS: geometry of the tiles on the screen, the "what would this placement add" numbers
 * behind the tile highlights, and the words that explain a rule. Tested without a browser (board.test.ts).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the board may sit on the 1280 x 720 design area (left of the shop column). */
export const BOARD_AREA: Rect = { x: 24, y: 184, w: 640, h: 456 };
/** Biggest tile in design px (a 5 x 4 board); the 8 x 6 board shrinks to 76. Tap targets stay above 70 design px (about 38 px on a phone). */
const MAX_TILE = 112;

export interface BoardGeometry {
  cols: number;
  rows: number;
  tile: number;
  x: number;
  y: number;
}

/** Tile size and top-left corner of a board with this many columns and rows, centred in `BOARD_AREA`. */
export function boardGeometry(cols: number, rows: number): BoardGeometry {
  const tile = Math.floor(Math.min(MAX_TILE, BOARD_AREA.w / cols, BOARD_AREA.h / rows));
  return { cols, rows, tile, x: BOARD_AREA.x + (BOARD_AREA.w - tile * cols) / 2, y: BOARD_AREA.y + (BOARD_AREA.h - tile * rows) / 2 };
}

export function geometryOf(s: ColonyState): BoardGeometry {
  const { cols, rows } = dimsOf(s);
  return boardGeometry(cols, rows);
}

export function tileRect(g: BoardGeometry, i: number): Rect {
  return { x: g.x + (i % g.cols) * g.tile, y: g.y + Math.floor(i / g.cols) * g.tile, w: g.tile, h: g.tile };
}

/** The tile under a point (design px), or -1. */
export function tileAt(g: BoardGeometry, p: { x: number; y: number }): number {
  const c = Math.floor((p.x - g.x) / g.tile);
  const r = Math.floor((p.y - g.y) / g.tile);
  return c < 0 || r < 0 || c >= g.cols || r >= g.rows ? -1 : r * g.cols + c;
}

/** What placing one kind of machine on each tile would do. `null` where it is not allowed (the same kind is already there). */
export interface TilePreview {
  /** Ore the placement takes (the price, less what the machine it replaces sells for). */
  cost: number;
  /** Change in ore per second, counting what the new machine does to its neighbours and what is lost if it replaces one. */
  gain: number;
  /** The multiplier the tile would give the new machine (neighbours, power lines, vein). */
  mult: number;
}

export function previewsFor(s: ColonyState, kind: number): (TilePreview | null)[] {
  return s.grid.map((_, tile) => previewPlace(s, kind, tile));
}

/** The tile with the biggest gain for its cost (gain per ore, among tiles that add anything), or -1. */
export function bestTile(previews: readonly (TilePreview | null)[]): number {
  let best = -1;
  let bestScore = 0;
  previews.forEach((p, i) => {
    if (!p || !(p.gain > 0)) return;
    const score = p.gain / Math.max(1, p.cost);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

const pct = (x: number): string => `${x > 0 ? "+" : "-"}${Math.round(Math.abs(x) * 100)}%`;

/** Short rule for a shop row: the first thing this kind wants, as a line that fits beside the price. */
export function shortRule(kind: number): string {
  const b = BUILDINGS[kind]!;
  const adj = b.adj.map((v, k) => ({ v, k })).filter((a) => a.v > 0)[0];
  if (b.line > 0) return `Powers row and column ${pct(b.line)}`;
  return adj ? `${pct(adj.v)} per ${BUILDINGS[adj.k]!.name} beside it` : "Plain ore";
}

/** Every rule of a kind, for the line shown while it is picked. */
export function fullRule(kind: number): string {
  const b = BUILDINGS[kind]!;
  const parts: string[] = [];
  b.adj.forEach((v, k) => {
    if (v !== 0) parts.push(`${pct(v)} per ${BUILDINGS[k]!.name} beside it`);
  });
  if (b.line > 0) parts.push(`powers every other kind in its row and column ${pct(b.line)}`);
  parts.push(`vein x${TUNING.grid.veinMult}`);
  return parts.join(", ");
}

/** What makes up the multiplier of the machine on a tile, for the line shown when it is selected. */
export function explainTile(s: ColonyState, tile: number): string {
  const k = s.grid[tile] ?? -1;
  if (k < 0) return "";
  const { cols, rows } = dimsOf(s);
  const r = Math.floor(tile / cols);
  const c = tile % cols;
  const parts: string[] = [];
  const near = [r > 0 ? tile - cols : -1, r < rows - 1 ? tile + cols : -1, c > 0 ? tile - 1 : -1, c < cols - 1 ? tile + 1 : -1];
  const adj = BUILDINGS[k]!.adj;
  for (const n of near) {
    const nk = n >= 0 ? (s.grid[n] ?? -1) : -1;
    if (nk >= 0 && (adj[nk] ?? 0) !== 0) parts.push(`${pct(adj[nk]!)} ${BUILDINGS[nk]!.name}`);
  }
  let powered = 0;
  for (let cc = 0; cc < cols; cc++) {
    const o = s.grid[r * cols + cc] ?? -1;
    if (cc !== c && o >= 0 && o !== k) powered += BUILDINGS[o]!.line;
  }
  for (let rr = 0; rr < rows; rr++) {
    const o = s.grid[rr * cols + c] ?? -1;
    if (rr !== r && o >= 0 && o !== k) powered += BUILDINGS[o]!.line;
  }
  if (powered > 0) parts.push(`${pct(powered)} power`);
  if (veinTiles(s.launches).includes(tile)) parts.push(`vein x${TUNING.grid.veinMult}`);
  return `${BUILDINGS[k]!.name} x${(s.layout.mult[tile] ?? 0).toFixed(1)}${parts.length > 0 ? `: ${parts.join(", ")}` : ": no bonus here"}`;
}

/** True if a point is inside a rectangle. */
export function inside(p: { x: number; y: number }, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}
