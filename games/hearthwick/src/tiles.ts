import { darken, materialOf, mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";
import { DRIFT, HEARTH, BELL, LANTERN, NONE, ROPE_COL, ROPE_ROW, type Bonus } from "./sim/board";

/**
 * Tile drawing for Hearthwick (design doc 3.3 and 4.1): six silhouettes, so colour is never the only signal.
 * Log: a rectangle with end grain. Wool: a cloud. Loaf: an oval with cuts. Slate: a diamond. Pine: a triangle. Berry: a circle
 * with a stalk. Frost is a cross-hatch, not a colour. Colours come from the theme materials.
 */
const MATERIAL = ["wood", "crystal", "gold", "metal", "grass", "fire"] as const;

export const tileColour = (theme: GameTheme, kind: number): string => materialOf(theme, MATERIAL[kind] ?? "stone");

export interface TileDraw {
  /** Centre in design units. */
  x: number;
  y: number;
  /** Cell size. */
  size: number;
  /** 1 = full size. */
  scale?: number;
  alpha?: number;
  bonus?: Bonus;
  /** Layers of frost left: 0 none, 1 cracked, 2 whole. */
  frost?: number;
  /** Seconds, for the bonus pulse. */
  time?: number;
  /** Drift hit points left (drift only). */
  hp?: number;
}

export function drawTile(g: Graphics, theme: GameTheme, kind: number, o: TileDraw): void {
  const T = theme.colors;
  const sc = o.scale ?? 1;
  if (sc <= 0.02) return;
  const a = o.alpha ?? 1;
  const r = o.size * 0.4 * sc;
  const { x, y } = o;
  if (kind === DRIFT) return drawDrift(g, theme, o);
  if (kind === LANTERN) return drawLantern(g, theme, o);
  const c = tileColour(theme, kind);
  const dark = darken(c, 0.25);
  const light = mix(c, T.bg, 0.45);
  // Paper shadow: two offset copies of a flat ellipse (never a blur) under every tile.
  g.ellipse(x + r * 0.12, y + r * 0.92, r * 1.0, r * 0.3).fill({ color: T.ink, alpha: 0.1 * a });
  g.ellipse(x + r * 0.08, y + r * 0.85, r * 0.9, r * 0.26).fill({ color: T.ink, alpha: 0.16 * a });
  switch (kind) {
    case 0: // log
      g.roundRect(x - r * 1.05, y - r * 0.68, r * 2.1, r * 1.36, r * 0.4).fill({ color: c, alpha: a });
      g.roundRect(x - r * 1.05, y - r * 0.68, r * 2.1, r * 0.4, r * 0.3).fill({ color: light, alpha: 0.5 * a });
      g.circle(x + r * 0.55, y, r * 0.5).fill({ color: light, alpha: a });
      g.circle(x + r * 0.55, y, r * 0.3).stroke({ color: dark, width: 3, alpha: a });
      g.circle(x + r * 0.55, y, r * 0.1).fill({ color: dark, alpha: a });
      break;
    case 1: // wool
      g.circle(x - r * 0.55, y + r * 0.2, r * 0.55).fill({ color: c, alpha: a });
      g.circle(x + r * 0.55, y + r * 0.2, r * 0.55).fill({ color: c, alpha: a });
      g.circle(x - r * 0.2, y - r * 0.28, r * 0.62).fill({ color: c, alpha: a });
      g.circle(x + r * 0.28, y - r * 0.22, r * 0.55).fill({ color: c, alpha: a });
      g.roundRect(x - r * 0.9, y, r * 1.8, r * 0.75, r * 0.3).fill({ color: c, alpha: a });
      g.circle(x - r * 0.25, y - r * 0.4, r * 0.28).fill({ color: light, alpha: 0.6 * a });
      break;
    case 2: // loaf
      g.ellipse(x, y + r * 0.05, r * 1.1, r * 0.72).fill({ color: c, alpha: a });
      g.ellipse(x, y - r * 0.15, r * 0.85, r * 0.4).fill({ color: light, alpha: 0.45 * a });
      for (const dx of [-0.45, 0, 0.45]) g.moveTo(x + r * dx - r * 0.1, y - r * 0.3).lineTo(x + r * dx + r * 0.1, y + r * 0.15).stroke({ color: dark, width: 4, cap: "round", alpha: a });
      break;
    case 3: // slate
      g.poly([x, y - r * 1.1, x + r * 0.95, y, x, y + r * 1.1, x - r * 0.95, y]).fill({ color: c, alpha: a });
      g.poly([x, y - r * 1.1, x + r * 0.95, y, x, y]).fill({ color: light, alpha: 0.4 * a });
      g.poly([x, y + r * 1.1, x - r * 0.95, y, x, y]).fill({ color: dark, alpha: 0.35 * a });
      break;
    case 4: // pine
      g.rect(x - r * 0.14, y + r * 0.6, r * 0.28, r * 0.4).fill({ color: darken(c, 0.5), alpha: a });
      g.poly([x, y - r * 1.05, x + r * 0.8, y + r * 0.1, x - r * 0.8, y + r * 0.1]).fill({ color: c, alpha: a });
      g.poly([x, y - r * 0.5, x + r * 1.0, y + r * 0.75, x - r * 1.0, y + r * 0.75]).fill({ color: c, alpha: a });
      g.poly([x, y - r * 1.05, x + r * 0.4, y - r * 0.4, x, y - r * 0.4]).fill({ color: light, alpha: 0.4 * a });
      break;
    default: // berry
      g.circle(x, y + r * 0.15, r * 0.88).fill({ color: c, alpha: a });
      g.circle(x - r * 0.3, y - r * 0.1, r * 0.25).fill({ color: light, alpha: 0.6 * a });
      g.moveTo(x, y - r * 0.7).lineTo(x + r * 0.12, y - r * 1.1).stroke({ color: darken(materialOf(theme, "grass"), 0.1), width: 5, cap: "round", alpha: a });
      g.ellipse(x + r * 0.35, y - r * 0.95, r * 0.28, r * 0.15).fill({ color: materialOf(theme, "grass"), alpha: a });
  }
  if (o.bonus !== undefined && o.bonus !== NONE) drawBonus(g, theme, o, r);
  if (o.frost) drawFrost(g, theme, o, o.frost);
}

function drawBonus(g: Graphics, theme: GameTheme, o: TileDraw, r: number): void {
  const T = theme.colors;
  const { x, y } = o;
  const a = o.alpha ?? 1;
  const pulse = 1 + 0.06 * Math.sin((o.time ?? 0) * 5);
  g.circle(x, y, r * 1.25 * pulse).stroke({ color: T.accent, width: 5, alpha: 0.9 * a });
  if (o.bonus === ROPE_ROW) {
    g.rect(x - r * 0.9, y - 3, r * 1.8, 6).fill({ color: T.bg, alpha: a });
    g.poly([x - r * 1.1, y, x - r * 0.7, y - 10, x - r * 0.7, y + 10]).fill({ color: T.bg, alpha: a });
    g.poly([x + r * 1.1, y, x + r * 0.7, y - 10, x + r * 0.7, y + 10]).fill({ color: T.bg, alpha: a });
  } else if (o.bonus === ROPE_COL) {
    g.rect(x - 3, y - r * 0.9, 6, r * 1.8).fill({ color: T.bg, alpha: a });
    g.poly([x, y - r * 1.1, x - 10, y - r * 0.7, x + 10, y - r * 0.7]).fill({ color: T.bg, alpha: a });
    g.poly([x, y + r * 1.1, x - 10, y + r * 0.7, x + 10, y + r * 0.7]).fill({ color: T.bg, alpha: a });
  } else if (o.bonus === BELL) {
    g.poly([x - r * 0.5, y + r * 0.35, x - r * 0.35, y - r * 0.3, x, y - r * 0.55, x + r * 0.35, y - r * 0.3, x + r * 0.5, y + r * 0.35]).fill({ color: T.bg, alpha: a });
    g.circle(x, y + r * 0.5, r * 0.14).fill({ color: T.bg, alpha: a });
  } else if (o.bonus === HEARTH) {
    g.poly([x, y - r * 0.75, x + r * 0.5, y + r * 0.1, x + r * 0.25, y + r * 0.6, x - r * 0.25, y + r * 0.6, x - r * 0.5, y + r * 0.1]).fill({ color: T.bg, alpha: a });
    g.poly([x, y - r * 0.2, x + r * 0.22, y + r * 0.2, x, y + r * 0.5, x - r * 0.22, y + r * 0.2]).fill({ color: T.accent, alpha: a });
  }
}

function drawFrost(g: Graphics, theme: GameTheme, o: TileDraw, layers: number): void {
  const T = theme.colors;
  const sc = o.scale ?? 1;
  const h = o.size * 0.46 * sc;
  const { x, y } = o;
  const ice = materialOf(theme, "ice");
  // Two layers: a whole cross-hatch. One layer: fainter, with fewer lines.
  const a = (o.alpha ?? 1) * (layers >= 2 ? 1 : 0.6);
  g.roundRect(x - h, y - h, h * 2, h * 2, 12).fill({ color: T.bg, alpha: 0.55 * a });
  g.roundRect(x - h, y - h, h * 2, h * 2, 12).stroke({ color: ice, width: 3, alpha: a });
  const lines = layers >= 2 ? [-2, -1, 0, 1, 2] : [-1, 1];
  for (const j of lines) {
    const d = (j * h) / 1.4;
    g.moveTo(x - h, y + d - h * 0.2).lineTo(x + h, y + d + h * 0.8).stroke({ color: ice, width: 2, alpha: 0.9 * a });
    g.moveTo(x + h, y + d - h * 0.2).lineTo(x - h, y + d + h * 0.8).stroke({ color: ice, width: 2, alpha: 0.9 * a });
  }
}

function drawLantern(g: Graphics, theme: GameTheme, o: TileDraw): void {
  const T = theme.colors;
  const r = o.size * 0.4 * (o.scale ?? 1);
  const a = o.alpha ?? 1;
  const { x, y } = o;
  const gold = materialOf(theme, "gold");
  g.circle(x, y, r * 1.2).fill({ color: gold, alpha: 0.18 * a });
  g.moveTo(x - r * 0.3, y - r * 0.55).arc(x, y - r * 0.55, r * 0.3, Math.PI, 0).stroke({ color: T.ink, width: 4, alpha: a });
  g.roundRect(x - r * 0.55, y - r * 0.5, r * 1.1, r * 1.3, r * 0.25).fill({ color: darken(gold, 0.35), alpha: a });
  g.roundRect(x - r * 0.38, y - r * 0.32, r * 0.76, r * 0.95, r * 0.2).fill({ color: mix(gold, T.bg, 0.4), alpha: a });
  g.circle(x, y + r * 0.1, r * 0.14).fill({ color: T.accent, alpha: a });
}

function drawDrift(g: Graphics, theme: GameTheme, o: TileDraw): void {
  const T = theme.colors;
  const half = o.size * 0.5 * (o.scale ?? 1);
  const a = o.alpha ?? 1;
  const { x, y } = o;
  const snow = mix(T.bg, T.onPrimary, 0.6);
  g.roundRect(x - half + 3, y - half + 3, half * 2 - 6, half * 2 - 6, 22).fill({ color: snow, alpha: a });
  g.roundRect(x - half + 3, y - half + 3, half * 2 - 6, half * 2 - 6, 22).stroke({ color: materialOf(theme, "ice"), width: 3, alpha: a });
  g.ellipse(x - half * 0.2, y - half * 0.25, half * 0.5, half * 0.22).fill({ color: T.bg, alpha: 0.7 * a });
  // One crack once it has been hit.
  if ((o.hp ?? 2) <= 1) g.moveTo(x - half * 0.4, y - half * 0.1).lineTo(x, y + half * 0.15).lineTo(x + half * 0.3, y - half * 0.05).lineTo(x + half * 0.5, y + half * 0.4).stroke({ color: materialOf(theme, "ice"), width: 3, alpha: a });
}
