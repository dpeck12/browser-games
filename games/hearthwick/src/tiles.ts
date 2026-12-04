import { darken, materialOf, mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";
import { PALETTE } from "./palette-theme";
import { glow, sparkle, specular } from "./tile-fx";
import { DRIFT, HEARTH, BELL, LANTERN, NONE, ROPE_COL, ROPE_ROW, type Bonus } from "./sim/board";

/**
 * Tile drawing for Hearthwick (design doc 3.3 and 4.1): six silhouettes, so colour is never the only signal.
 * Log: a rectangle with end grain. Wool: a cloud. Loaf: an oval with cuts. Slate: a diamond. Pine: a triangle. Berry: a circle
 * with a stalk. Frost is a cross-hatch, not a colour. Each tile has depth: a dark rim, a lit top, a shaded underside, a small
 * specular shine and a faint glow of its own colour. Bonus tiles add a golden pulsing halo and orbiting sparkles.
 */
export const tileColour = (_theme: GameTheme, kind: number): string => PALETTE.tiles[kind] ?? PALETTE.neutral;

export interface TileDraw {
  /** Centre in design units. */
  x: number;
  y: number;
  /** Cell size. */
  size: number;
  /** 1 = full size. */
  scale?: number;
  /** Vertical squash: 1 normal, below 1 flatter (and wider), above 1 taller (and narrower). Volume is kept. */
  squash?: number;
  alpha?: number;
  bonus?: Bonus;
  /** Layers of frost left: 0 none, 1 cracked, 2 whole. */
  frost?: number;
  /** Seconds, for the bonus pulse. 0 holds it still (reduced motion). */
  time?: number;
  /** Drift hit points left (drift only). */
  hp?: number;
}

const WHITE = PALETTE.white;

export function drawTile(g: Graphics, theme: GameTheme, kind: number, o: TileDraw): void {
  const sc = o.scale ?? 1;
  if (sc <= 0.02) return;
  const a = o.alpha ?? 1;
  const sq = o.squash ?? 1;
  const r = o.size * 0.4 * sc;
  // Squash and stretch about the tile's foot, so a landing tile flattens onto the cell floor.
  const x = o.x;
  const foot = o.y + r * 0.9;
  const y = foot - r * 0.9 * sq;
  const rx = r / Math.sqrt(sq);
  if (kind === DRIFT) return drawDrift(g, o);
  if (kind === LANTERN) return drawLantern(g, theme, o);
  const c = tileColour(theme, kind);
  const dark = darken(c, 0.4);
  const edge = darken(c, 0.62);
  const light = mix(c, WHITE, 0.5);
  // Soft shadow on the cell floor and a faint glow of the tile's own colour around it.
  g.ellipse(x + r * 0.1, foot + r * 0.02, rx * 1.0, r * 0.26).fill({ color: PALETTE.plate, alpha: 0.5 * a });
  glow(g, x, y, r * 1.4, c, 0.24 * a, 6);
  if (o.bonus !== undefined && o.bonus !== NONE) bonusHalo(g, o, r);
  const ry = r * sq;
  // Points relative to the tile centre in units of the drawn width (U) and height (V).
  const body: Body = { g, x, y, r, rx, ry, a, c, dark, edge, light, U: (u) => x + rx * u, V: (v) => y + ry * v };
  KINDS[kind]?.(body);
  if (o.bonus !== undefined && o.bonus !== NONE) drawBonus(g, o, r);
  if (o.frost) drawFrost(g, o, o.frost);
}

/** What a tile shape needs to draw itself: the pen, the centre, the half sizes (squashed), the colours and the two placing helpers. */
interface Body {
  g: Graphics;
  x: number;
  y: number;
  r: number;
  rx: number;
  ry: number;
  a: number;
  c: string;
  dark: string;
  edge: string;
  light: string;
  U: (u: number) => number;
  V: (v: number) => number;
}

function drawLog(s: Body): void {
  const { g, y, r, rx, ry, a, c, dark, edge, light, U, V } = s;
  g.roundRect(U(-1.05) - 3, V(-0.68) - 3, rx * 2.1 + 6, ry * 1.36 + 6, ry * 0.4 + 3).fill({ color: edge, alpha: a });
  g.roundRect(U(-1.05), V(-0.68), rx * 2.1, ry * 1.36, ry * 0.4).fill({ color: c, alpha: a });
  g.roundRect(U(-1.0), V(0.2), rx * 2.0, ry * 0.44, ry * 0.3).fill({ color: dark, alpha: 0.35 * a });
  g.roundRect(U(-0.95), V(-0.62), rx * 1.9, ry * 0.42, ry * 0.3).fill({ color: light, alpha: 0.55 * a });
  for (const k of [-0.3, 0.05]) g.moveTo(U(-0.9), V(k)).lineTo(U(0.1), V(k)).stroke({ color: dark, width: 3, cap: "round", alpha: 0.5 * a });
  g.ellipse(U(0.58), y, rx * 0.5, ry * 0.58).fill({ color: mix(c, WHITE, 0.7), alpha: a });
  g.ellipse(U(0.58), y, rx * 0.32, ry * 0.4).stroke({ color: dark, width: 3, alpha: a });
  g.ellipse(U(0.58), y, rx * 0.12, ry * 0.16).fill({ color: dark, alpha: a });
  specular(g, U(-0.55), V(-0.44), r * 0.2, a);
}

function drawWool(s: Body): void {
  const { g, r, rx, ry, a, c, dark, edge, light, U, V } = s;
  const puffs = [[-0.55, 0.2, 0.55], [0.55, 0.2, 0.55], [-0.2, -0.28, 0.62], [0.28, -0.22, 0.55]] as const;
  for (const [ox, oy, rr] of puffs) g.ellipse(U(ox), V(oy), rx * rr + 3, ry * rr + 3).fill({ color: edge, alpha: a });
  g.roundRect(U(-0.9) - 3, V(0) - 3, rx * 1.8 + 6, ry * 0.75 + 6, ry * 0.3).fill({ color: edge, alpha: a });
  for (const [ox, oy, rr] of puffs) g.ellipse(U(ox), V(oy), rx * rr, ry * rr).fill({ color: c, alpha: a });
  g.roundRect(U(-0.9), V(0), rx * 1.8, ry * 0.75, ry * 0.3).fill({ color: c, alpha: a });
  g.roundRect(U(-0.85), V(0.45), rx * 1.7, ry * 0.3, ry * 0.15).fill({ color: dark, alpha: 0.3 * a });
  g.ellipse(U(-0.2), V(-0.5), rx * 0.34, ry * 0.2).fill({ color: light, alpha: 0.6 * a });
  g.ellipse(U(0.4), V(-0.38), rx * 0.2, ry * 0.12).fill({ color: light, alpha: 0.5 * a });
  specular(g, U(-0.3), V(-0.5), r * 0.2, a);
}

function drawLoaf(s: Body): void {
  const { g, x, r, rx, ry, a, c, dark, edge, light, U, V } = s;
  g.ellipse(x, V(0.05), rx * 1.1 + 3, ry * 0.72 + 3).fill({ color: edge, alpha: a });
  g.ellipse(x, V(0.05), rx * 1.1, ry * 0.72).fill({ color: c, alpha: a });
  g.ellipse(x, V(0.32), rx * 0.95, ry * 0.36).fill({ color: dark, alpha: 0.3 * a });
  g.ellipse(x, V(-0.2), rx * 0.88, ry * 0.4).fill({ color: light, alpha: 0.5 * a });
  for (const dx of [-0.45, 0, 0.45]) g.moveTo(U(dx) - r * 0.1, V(-0.3)).lineTo(U(dx) + r * 0.1, V(0.15)).stroke({ color: darken(c, 0.55), width: 5, cap: "round", alpha: 0.85 * a });
  specular(g, U(-0.55), V(-0.3), r * 0.2, a);
}

function drawSlate(s: Body): void {
  const { g, x, y, r, a, c, dark, edge, light, U, V } = s;
  const pts = [x, V(-1.1), U(0.95), y, x, V(1.1), U(-0.95), y];
  g.poly(pts).fill({ color: edge, alpha: a }).stroke({ color: edge, width: 7, join: "round", alpha: a });
  g.poly(pts).fill({ color: c, alpha: a });
  g.poly([x, V(-1.1), U(0.95), y, x, y]).fill({ color: light, alpha: 0.5 * a });
  g.poly([x, V(1.1), U(-0.95), y, x, y]).fill({ color: dark, alpha: 0.4 * a });
  g.poly([x, V(1.1), U(0.95), y, x, y]).fill({ color: dark, alpha: 0.18 * a });
  g.moveTo(x, V(-1.1)).lineTo(x, V(1.1)).stroke({ color: WHITE, width: 2, alpha: 0.3 * a });
  specular(g, U(-0.2), V(-0.55), r * 0.2, a);
}

function drawPine(s: Body): void {
  const { g, x, r, rx, ry, a, c, dark, edge, light, U, V } = s;
  const top = [x, V(-1.05), U(0.8), V(0.1), U(-0.8), V(0.1)];
  const low = [x, V(-0.5), U(1.0), V(0.75), U(-1.0), V(0.75)];
  g.rect(x - rx * 0.14 - 2, V(0.6), rx * 0.28 + 4, ry * 0.4 + 2).fill({ color: edge, alpha: a });
  g.rect(x - rx * 0.14, V(0.6), rx * 0.28, ry * 0.4).fill({ color: darken(PALETTE.tiles[0], 0.3), alpha: a });
  g.poly(low).fill({ color: edge, alpha: a }).stroke({ color: edge, width: 7, join: "round", alpha: a });
  g.poly(top).fill({ color: edge, alpha: a }).stroke({ color: edge, width: 7, join: "round", alpha: a });
  g.poly(low).fill({ color: mix(c, dark, 0.25), alpha: a });
  g.poly(top).fill({ color: c, alpha: a });
  g.poly([x, V(-1.05), U(0.4), V(-0.4), x, V(-0.4)]).fill({ color: light, alpha: 0.45 * a });
  g.poly([x, V(-0.5), U(-0.55), V(0.2), x, V(0.2)]).fill({ color: light, alpha: 0.22 * a });
  g.poly([U(0.3), V(0.45), U(1.0), V(0.75), U(0.1), V(0.75)]).fill({ color: dark, alpha: 0.3 * a });
  specular(g, U(-0.18), V(-0.55), r * 0.17, a);
}

function drawBerry(s: Body): void {
  const { g, x, r, rx, ry, a, c, dark, edge, light, U, V } = s;
  g.ellipse(x, V(0.15), rx * 0.88 + 3, ry * 0.88 + 3).fill({ color: edge, alpha: a });
  g.ellipse(x, V(0.15), rx * 0.88, ry * 0.88).fill({ color: c, alpha: a });
  g.ellipse(U(0.12), V(0.42), rx * 0.62, ry * 0.4).fill({ color: dark, alpha: 0.3 * a });
  g.ellipse(U(-0.1), V(-0.3), rx * 0.55, ry * 0.3).fill({ color: light, alpha: 0.4 * a });
  g.moveTo(x, V(-0.7)).lineTo(U(0.12), V(-1.1)).stroke({ color: darken(PALETTE.tiles[4], 0.35), width: 5, cap: "round", alpha: a });
  g.ellipse(U(0.35), V(-0.95), rx * 0.3, ry * 0.17).fill({ color: PALETTE.tiles[4], alpha: a });
  for (const [ox, oy] of [[0.1, 0.1], [-0.3, 0.35], [0.4, 0.4]] as const) g.circle(U(ox), V(oy), r * 0.05).fill({ color: mix(c, PALETTE.crumb, 0.8), alpha: 0.9 * a });
  specular(g, U(-0.4), V(-0.28), r * 0.2, a);
}

const KINDS: ReadonlyArray<(s: Body) => void> = [drawLog, drawWool, drawLoaf, drawSlate, drawPine, drawBerry];

/** A white glyph with a dark rim, so it reads on any tile colour. */
function glyph(g: Graphics, pts: number[], a: number): void {
  g.poly(pts).fill({ color: WHITE, alpha: a }).stroke({ color: PALETTE.plate, width: 3, join: "round", alpha: 0.9 * a });
}

/** The warm halo behind a bonus tile (drawn before the body, so it lights the tile's edge without washing it out). */
function bonusHalo(g: Graphics, o: TileDraw, r: number): void {
  const beat = 0.5 + 0.5 * Math.sin((o.time ?? 0) * 4);
  glow(g, o.x, o.y, r * (1.9 + 0.15 * beat), PALETTE.glow, (0.45 + 0.2 * beat) * (o.alpha ?? 1), 6);
}

function drawBonus(g: Graphics, o: TileDraw, r: number): void {
  const { x, y } = o;
  const a = o.alpha ?? 1;
  const t = o.time ?? 0;
  const pulse = 1 + 0.06 * Math.sin(t * 5);
  g.circle(x, y, r * 1.22 * pulse).stroke({ color: PALETTE.plate, width: 9, alpha: 0.8 * a });
  g.circle(x, y, r * 1.22 * pulse).stroke({ color: PALETTE.glow, width: 5, alpha: a });
  g.circle(x, y, r * 1.12 * pulse).stroke({ color: WHITE, width: 1.5, alpha: 0.7 * a });
  // Orbiting sparkles (still when time is 0).
  for (let k = 0; k < 2; k++) {
    const ang = t * 1.8 + k * Math.PI + 0.7;
    const tw = 0.6 + 0.4 * Math.sin(t * 7 + k * 2);
    sparkle(g, x + Math.cos(ang) * r * 1.22, y + Math.sin(ang) * r * 1.22, r * (0.2 + 0.22 * tw), WHITE, a);
  }
  const p = (u: number, v: number): [number, number] => [x + r * u, y + r * v];
  const flat = (list: Array<[number, number]>): number[] => list.flatMap(([u, v]) => p(u, v));
  if (o.bonus === ROPE_ROW) {
    glyph(g, flat([[-1.05, 0], [-0.62, -0.34], [-0.62, -0.12], [0.62, -0.12], [0.62, -0.34], [1.05, 0], [0.62, 0.34], [0.62, 0.12], [-0.62, 0.12], [-0.62, 0.34]]), a);
  } else if (o.bonus === ROPE_COL) {
    glyph(g, flat([[0, -1.05], [0.34, -0.62], [0.12, -0.62], [0.12, 0.62], [0.34, 0.62], [0, 1.05], [-0.34, 0.62], [-0.12, 0.62], [-0.12, -0.62], [-0.34, -0.62]]), a);
  } else if (o.bonus === BELL) {
    glyph(g, flat([[-0.52, 0.38], [-0.4, -0.2], [-0.2, -0.5], [0, -0.58], [0.2, -0.5], [0.4, -0.2], [0.52, 0.38]]), a);
    g.circle(x, y + r * 0.55, r * 0.16).fill({ color: WHITE, alpha: a }).stroke({ color: PALETTE.plate, width: 2.5, alpha: 0.9 * a });
  } else if (o.bonus === HEARTH) {
    glyph(g, flat([[0, -0.8], [0.5, 0.1], [0.28, 0.62], [-0.28, 0.62], [-0.5, 0.1]]), a);
    g.poly(flat([[0, -0.2], [0.24, 0.2], [0, 0.52], [-0.24, 0.2]])).fill({ color: PALETTE.fire, alpha: a });
  }
  // A moving shine: a pale bar sliding across every 1.6 s (none when time is 0).
  if (t > 0) {
    const k = (t % 1.6) / 1.6;
    if (k < 0.5) g.roundRect(x - r * 0.9 + r * 3.4 * k, y - r * 0.8, r * 0.22, r * 1.6, r * 0.1).fill({ color: WHITE, alpha: 0.35 * a * Math.sin((k / 0.5) * Math.PI) });
  }
}

function drawFrost(g: Graphics, o: TileDraw, layers: number): void {
  const sc = o.scale ?? 1;
  const h = o.size * 0.46 * sc;
  const { x, y } = o;
  // Two layers: a whole cross-hatch under icy glass. One layer: fainter, with fewer lines.
  const a = (o.alpha ?? 1) * (layers >= 2 ? 1 : 0.65);
  g.roundRect(x - h, y - h, h * 2, h * 2, 12).fill({ color: PALETTE.snow, alpha: 0.38 * a });
  g.roundRect(x - h, y - h, h * 2, h * 1.0, 12).fill({ color: WHITE, alpha: 0.18 * a });
  g.roundRect(x - h, y - h, h * 2, h * 2, 12).stroke({ color: PALETTE.snow, width: 4, alpha: a });
  const lines = layers >= 2 ? [-2, -1, 0, 1, 2] : [-1, 1];
  for (const j of lines) {
    const d = (j * h) / 1.4;
    g.moveTo(x - h, y + d - h * 0.2).lineTo(x + h, y + d + h * 0.8).stroke({ color: PALETTE.snow, width: 2.5, alpha: 0.85 * a });
    g.moveTo(x + h, y + d - h * 0.2).lineTo(x - h, y + d + h * 0.8).stroke({ color: PALETTE.snow, width: 2.5, alpha: 0.85 * a });
  }
  sparkle(g, x - h * 0.55, y - h * 0.55, h * 0.3, WHITE, 0.9 * a);
}

function drawLantern(g: Graphics, theme: GameTheme, o: TileDraw): void {
  const r = o.size * 0.4 * (o.scale ?? 1);
  const a = o.alpha ?? 1;
  const t = o.time ?? 0;
  const { x, y } = o;
  const gold = materialOf(theme, "gold");
  const flick = 0.85 + 0.15 * Math.sin(t * 6);
  glow(g, x, y, r * 2.1, PALETTE.glow, 0.6 * flick * a, 4);
  g.ellipse(x + r * 0.1, y + r * 0.9, r * 0.9, r * 0.26).fill({ color: PALETTE.plate, alpha: 0.5 * a });
  g.moveTo(x - r * 0.3, y - r * 0.55).arc(x, y - r * 0.55, r * 0.3, Math.PI, 0).stroke({ color: PALETTE.snow, width: 4, alpha: a });
  g.roundRect(x - r * 0.6, y - r * 0.55, r * 1.2, r * 1.42, r * 0.28).fill({ color: darken(gold, 0.55), alpha: a });
  g.roundRect(x - r * 0.45, y - r * 0.38, r * 0.9, r * 1.08, r * 0.22).fill({ color: mix(gold, WHITE, 0.25), alpha: a });
  g.ellipse(x, y + r * 0.1, r * 0.3, r * 0.4).fill({ color: PALETTE.fire, alpha: a });
  g.ellipse(x, y + r * 0.18, r * 0.16, r * 0.24).fill({ color: WHITE, alpha: 0.9 * a });
  specular(g, x - r * 0.28, y - r * 0.22, r * 0.14, a);
}

function drawDrift(g: Graphics, o: TileDraw): void {
  const half = o.size * 0.5 * (o.scale ?? 1);
  const a = o.alpha ?? 1;
  const { x, y } = o;
  g.roundRect(x - half + 3, y - half + 3, half * 2 - 6, half * 2 - 6, 22).fill({ color: PALETTE.iceLine, alpha: a });
  g.roundRect(x - half + 5, y - half + 4, half * 2 - 10, half * 2 - 14, 20).fill({ color: PALETTE.snow, alpha: a });
  g.roundRect(x - half + 5, y + half * 0.35, half * 2 - 10, half * 0.6, 18).fill({ color: PALETTE.snowShade, alpha: 0.55 * a });
  g.ellipse(x - half * 0.2, y - half * 0.3, half * 0.5, half * 0.2).fill({ color: WHITE, alpha: 0.85 * a });
  specular(g, x - half * 0.45, y - half * 0.55, half * 0.14, a);
  // One crack once it has been hit.
  if ((o.hp ?? 2) <= 1) g.moveTo(x - half * 0.4, y - half * 0.1).lineTo(x, y + half * 0.15).lineTo(x + half * 0.3, y - half * 0.05).lineTo(x + half * 0.5, y + half * 0.4).stroke({ color: PALETTE.iceLine, width: 3.5, alpha: a });
}
