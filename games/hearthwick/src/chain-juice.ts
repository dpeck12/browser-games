import { materialOf, mix, type GameTheme } from "@bg/core";
import { drawIcon } from "@bg/core";
import type { Graphics } from "pixi.js";
import type { JuiceFx } from "./juice-fx";
import { PALETTE } from "./palette-theme";
import type { Step } from "./sim/board";

/**
 * The parts of a chain step's visual feedback that are plain functions of the step (ticket #315), kept out of play.ts:
 * particle colours, the glow rings and the floating score, and the lucky tile's gold badge.
 */
const toNum = (hex: string): number => parseInt(hex.slice(1, 7), 16);

/** Body colour of tile `kind`. */
export const tileHex = (kind: number): string => PALETTE.tiles[kind] ?? PALETTE.glow;

/** Particle colours for a burst: the tile's own colour (twice as likely), a lighter tint and white; from chain step 3 also warm gold and more white. */
export function burstColours(colour: string, step: number): number[] {
  const hot = step >= 3 ? [toNum(PALETTE.glow), 0xffffff] : [];
  return [toNum(colour), toNum(colour), toNum(mix(colour, PALETTE.white, 0.5)), 0xffffff, ...hot];
}

/** Glow rings on at most five of the cleared tiles and a floating "+score" at their middle; both grow with the chain step (1 to 6). */
export function chainRingsAndPop(juice: JuiceFx, s: Step, cell: number, centre: (i: number) => { x: number; y: number }, kindAt: (i: number) => number | undefined): void {
  if (s.cleared.length === 0) return;
  const step = Math.min(6, Math.max(1, s.cascade));
  const every = Math.ceil(s.cleared.length / 5);
  let sx = 0;
  let sy = 0;
  s.cleared.forEach((i, n) => {
    const c = centre(i);
    sx += c.x;
    sy += c.y;
    const kind = kindAt(i);
    if (n % every === 0) juice.ring(c.x, c.y, kind === undefined ? PALETTE.glow : tileHex(kind), cell * (0.8 + 0.18 * step));
  });
  if (s.gain > 0) juice.pop(sx / s.cleared.length, sy / s.cleared.length, `+${s.gain}`, 1.1 + 0.16 * step, step >= 3 ? PALETTE.glow : PALETTE.white);
}

/** A gold star badge on a lucky tile (centre x, y; `cell` size; `pulse` 1 for still). */
export function drawLuckyBadge(g: Graphics, theme: GameTheme, x: number, y: number, cell: number, pulse: number): void {
  const gold = materialOf(theme, "gold");
  const bx = x + cell * 0.24;
  const by = y - cell * 0.24;
  g.circle(bx, by, cell * 0.36 * pulse).fill({ color: gold, alpha: 0.3 });
  g.circle(bx, by, cell * 0.22 * pulse).fill(theme.colors.bg);
  g.circle(bx, by, cell * 0.22 * pulse).stroke({ color: gold, width: 4 });
  drawIcon(g, "star", bx, by, cell * 0.3 * pulse, gold);
}
