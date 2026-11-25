import { BLUE, GREEN, RED, TUNING, WHITE } from "./board";
import type { Color, Dir, Level, Mobility, PieceDef, Rot } from "./types";

/**
 * Levels are written as text maps, one token per cell, separated by spaces:
 *
 *   .      floor               #      wall
 *   R>     source: colour (R G B Y M C W) then direction (> v < ^)
 *   Lr     lantern: L then colour (r g b y m c w)
 *   Fr     colour filter: F then colour; only that colour passes straight through
 *   /  \   mirror that turns          /! \!  bolted mirror     /+ \+  loose mirror
 *   s/ s\  splitter that turns        s/! s\!  bolted          s/+ s\+  loose
 *
 * Colours: r red, g green, b blue, y yellow (r+g), m purple (r+b), c cyan (g+b), w white.
 */
export interface LevelText {
  id: string;
  name: string;
  par: number;
  tip?: string;
  map: string;
}

const COLORS: Record<string, Color> = {
  r: RED,
  g: GREEN,
  b: BLUE,
  y: RED | GREEN,
  m: RED | BLUE,
  c: GREEN | BLUE,
  w: WHITE,
};
const DIRS: Record<string, Dir> = { ">": 0, v: 1, "<": 2, "^": 3 };
const MOBILITY: Record<string, Mobility> = { "": "rotate", "!": "fixed", "+": "loose" };

export function parseLevel(t: LevelText): Level {
  const rows = t.map
    .split("\n")
    .map((r) => r.trim())
    .filter((r) => r.length > 0)
    .map((r) => r.split(/\s+/));
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (width < 1 || width > TUNING.maxWidth || height > TUNING.maxHeight)
    throw new Error(`${t.id}: grid ${width}x${height} out of range`);

  const level: Level = {
    id: t.id,
    name: t.name,
    width,
    height,
    walls: new Array<boolean>(width * height).fill(false),
    sources: [],
    lanterns: [],
    filters: [],
    pieces: [],
    par: t.par,
    tip: t.tip,
  };

  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`${t.id}: row ${y} has ${row.length} cells, expected ${width}`);
    row.forEach((tok, x) => {
      const bad = (): never => {
        throw new Error(`${t.id}: bad token "${tok}" at ${x},${y}`);
      };
      if (tok === ".") return;
      if (tok === "#") {
        level.walls[y * width + x] = true;
        return;
      }
      if (tok[0] === "F" && tok.length === 2) {
        const color = COLORS[tok.slice(1)] ?? bad();
        level.filters.push({ x, y, color });
        return;
      }
      if (tok[0] === "L") {
        const color = COLORS[tok.slice(1)] ?? bad();
        level.lanterns.push({ x, y, color });
        return;
      }
      if (tok.length === 2 && /[RGBYMCW]/.test(tok[0]!) && tok[1]! in DIRS) {
        level.sources.push({ x, y, dir: DIRS[tok[1]!]!, color: COLORS[tok[0]!.toLowerCase()]! });
        return;
      }
      const kind = tok[0] === "s" ? "splitter" : "mirror";
      const rest = kind === "splitter" ? tok.slice(1) : tok;
      const face = rest[0];
      if (face !== "/" && face !== "\\") bad();
      const mobility = MOBILITY[rest.slice(1)] ?? bad();
      const piece: PieceDef = { kind, mobility, x, y, rot: (face === "/" ? 0 : 1) as Rot };
      level.pieces.push(piece);
    });
  });
  if (level.sources.length === 0 || level.lanterns.length === 0) throw new Error(`${t.id}: needs a source and a lantern`);
  return level;
}
