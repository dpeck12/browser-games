import { Rng } from "@bg/core";
import { DX, DY, initialBoard, isSolved } from "./board";
import { parseLevel, type LevelText } from "./parse";
import { solve } from "./solver";

/**
 * Level generator, used offline to find hard-but-short levels (see levels.test.ts,
 * `GEN=1`). It builds a SOLVED layout first (a beam path with turns, optional
 * splitter and colour filter), then scrambles it: flips mirrors and drags loose
 * tiles elsewhere. The solver then measures the real minimum move count, so a
 * generated level is solvable by construction and its par is proved, not guessed.
 * Shipped levels are frozen as text maps in levels.ts; nothing here runs in the game.
 */
export interface GenOptions {
  width: number;
  height: number;
  /** Independent beams (red, then green, then blue), each with its own source and lantern. */
  beams: number;
  /** Mirrors on each beam path. */
  turns: number;
  /** How many path pieces are loose (dragged) tiles. */
  loose: number;
  /** Extra mirrors off the beam path to confuse the eye. */
  decoys: number;
  walls: number;
  /** Turn one mirror of the first beam into a splitter feeding a second lantern. */
  splitter: boolean;
  /** Put a colour filter on the second branch (needs `splitter`); source is yellow, branch lantern red. */
  filter: boolean;
  /** One path mirror bolted in its solved position. */
  bolted: boolean;
  parMin: number;
  parMax: number;
  /** Reject levels whose solver search is bigger than this (the in-game hint runs the same search). */
  maxStates: number;
}

type Cell = string;

/** Mirror face that turns a beam heading `d` into `nd` ("/" = 0, "\" = 1). */
function faceFor(d: number, nd: number): "/" | "\\" {
  // "/" maps E->N, S->W, W->S, N->E. "\" maps E->S, S->E, W->N, N->W.
  const slash: Record<number, number> = { 0: 3, 1: 2, 2: 1, 3: 0 };
  return slash[d] === nd ? "/" : "\\";
}

export function generate(seed: number, o: GenOptions, attempts = 30): (LevelText & { states?: number }) | null {
  const rng = new Rng(seed);
  for (let a = 0; a < attempts; a++) {
    const found = build(rng, seed, o);
    if (found) return found;
  }
  return null;
}

function build(rng: Rng, seed: number, o: GenOptions): (LevelText & { states?: number }) | null {
  const { width: w, height: h } = o;
  const grid: Cell[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => "."));
  const used = new Set<string>();
  const key = (x: number, y: number) => `${x},${y}`;
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !used.has(key(x, y));

  interface PathPiece {
    x: number;
    y: number;
    rot: number;
    splitter: boolean;
  }
  const pieces: PathPiece[] = [];
  const COLOURS = ["r", "g", "b"] as const;

  for (let beam = 0; beam < o.beams; beam++) {
    const withFilter = beam === 0 && o.filter;
    const withSplitter = beam === 0 && o.splitter;
    const c = COLOURS[beam]!;
    // Source on a random free edge cell, heading inwards.
    const edges: Array<[number, number, number]> = [];
    for (let yy = 1; yy < h - 1; yy++) {
      edges.push([0, yy, 0], [w - 1, yy, 2]);
    }
    for (let xx = 1; xx < w - 1; xx++) {
      edges.push([xx, 0, 1], [xx, h - 1, 3]);
    }
    const open = edges.filter(([ex, ey]) => free(ex, ey));
    if (open.length === 0) return null;
    const [sx, sy, sd] = rng.pick(open);
    let x = sx;
    let y = sy;
    let d = sd;
    const srcColour = withFilter ? "Y" : c.toUpperCase();
    grid[y]![x] = `${srcColour}${">v<^"[d]}`;
    used.add(key(x, y));

    const mine: PathPiece[] = [];
    const walk = (n: number): boolean => {
      for (let i = 0; i < n; i++) {
        const nx = x + DX[d]!;
        const ny = y + DY[d]!;
        if (!free(nx, ny)) return false;
        x = nx;
        y = ny;
        used.add(key(x, y));
      }
      return true;
    };
    for (let t = 0; t < o.turns; t++) {
      if (!walk(rng.int(1, 2))) return null;
      const nx = x + DX[d]!;
      const ny = y + DY[d]!;
      if (!free(nx, ny)) return null;
      const turns = [(d + 1) % 4, (d + 3) % 4].filter((nd) => free(nx + DX[nd]!, ny + DY[nd]!));
      if (turns.length === 0) return null;
      const nd = rng.pick(turns);
      x = nx;
      y = ny;
      used.add(key(x, y));
      mine.push({ x, y, rot: faceFor(d, nd) === "/" ? 0 : 1, splitter: false });
      d = nd;
    }
    if (!walk(rng.int(1, 2))) return null;
    const lx = x + DX[d]!;
    const ly = y + DY[d]!;
    if (!free(lx, ly)) return null;
    grid[ly]![lx] = withFilter ? "Ly" : `L${c}`;
    used.add(key(lx, ly));

    if (withSplitter) {
      if (mine.length < 2) return null;
      const si = rng.int(1, mine.length - 1);
      const sp = mine[si]!;
      const prev = mine[si - 1]!;
      const inD = sp.x !== prev.x ? (sp.x > prev.x ? 0 : 2) : sp.y > prev.y ? 1 : 3;
      sp.splitter = true;
      let bx = sp.x;
      let by = sp.y;
      const cells: Array<[number, number]> = [];
      const run = rng.int(2, 4);
      for (let i = 0; i < run; i++) {
        const nx = bx + DX[inD]!;
        const ny = by + DY[inD]!;
        if (!free(nx, ny)) break;
        bx = nx;
        by = ny;
        cells.push([bx, by]);
        used.add(key(bx, by));
      }
      if (cells.length < (withFilter ? 2 : 1)) return null;
      const [lx2, ly2] = cells[cells.length - 1]!;
      grid[ly2]![lx2] = withFilter ? "Lr" : `L${c}`;
      if (withFilter) {
        const [fx, fy] = cells[cells.length - 2]!;
        grid[fy]![fx] = "Fr";
      }
    } else if (withFilter) {
      return null;
    }
    pieces.push(...mine);
  }

  // Scramble. Path pieces first.
  const order = pieces.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const looseSet = new Set(order.slice(0, o.loose));
  const boltedIdx = o.bolted ? order[o.loose] : -1;
  const occupied = new Set(used);

  pieces.forEach((p, i) => {
    const solvedRot = p.rot;
    const isLoose = looseSet.has(i);
    const isBolted = i === boltedIdx;
    let rot = solvedRot;
    if (!isBolted && rng.chance(0.8)) rot = 1 - solvedRot;
    let px = p.x;
    let py = p.y;
    if (isLoose) {
      // Move it to a random free cell (not in `occupied`).
      const options: Array<[number, number]> = [];
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (!occupied.has(key(xx, yy))) options.push([xx, yy]);
      if (options.length === 0) return;
      const [nx, ny] = rng.pick(options);
      px = nx;
      py = ny;
      occupied.add(key(px, py));
    }
    const face = rot === 0 ? "/" : "\\";
    const suffix = isLoose ? "+" : isBolted ? "!" : "";
    grid[py]![px] = `${p.splitter ? "s" : ""}${face}${suffix}`;
  });

  // Decoys and walls on cells the solved beam never uses.
  const spare = (): [number, number] | null => {
    const options: Array<[number, number]> = [];
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (grid[yy]![xx] === "." && !used.has(key(xx, yy))) options.push([xx, yy]);
    return options.length ? rng.pick(options) : null;
  };
  for (let i = 0; i < o.decoys; i++) {
    const c = spare();
    if (c) grid[c[1]]![c[0]] = rng.chance(0.5) ? "/" : "\\";
  }
  for (let i = 0; i < o.walls; i++) {
    const c = spare();
    if (c) grid[c[1]]![c[0]] = "#";
  }

  const map = grid.map((row) => row.map((c) => c.padEnd(3, " ")).join("")).join("\n");
  const text: LevelText = { id: `gen-${seed}`, name: `Gen ${seed}`, par: 0, map };
  let level;
  try {
    level = parseLevel(text);
  } catch {
    return null;
  }
  if (isSolved(level, initialBoard(level))) return null;
  const r = solve(level, undefined, o.maxStates);
  if (!r.solvable || r.states > o.maxStates || r.minMoves < o.parMin || r.minMoves > o.parMax) return null;
  return { ...text, par: r.minMoves, states: r.states } as LevelText & { states: number };
}

/** Tries seeds from `start` until one level is found. */
export function findLevel(start: number, o: GenOptions, tries = 400): { seed: number; level: LevelText & { states?: number } } | null {
  for (let s = start; s < start + tries; s++) {
    const level = generate(s, o);
    if (level) return { seed: s, level };
  }
  return null;
}
