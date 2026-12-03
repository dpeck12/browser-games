import { mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";
import { BUILDING_DRAWERS } from "./buildings";
import { BUILDINGS } from "./levels";
import { Paper } from "./paper";

/**
 * The village (design doc 4.1): nine buildings drawn from paper shapes. A building has four layers, one per level cleared
 * in it (walls, roof, door and trimmings, lit windows). Unbuilt layers are grey under snow, so a building reads as a
 * recognisable shape from the start and fills with colour as its levels fall. Pure drawing: no state, no Pixi objects kept.
 */

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BuildingLook {
  /** Layers built, 0 to 4. May be fractional while the repair animation runs. */
  stage: number;
  /** Seconds, for the window glow. 0 when motion is reduced. */
  time: number;
  /** Height at the bottom of the cell the caption owns. The picture sits above it. */
  labelH?: number;
}

/** Width of the 140 unit box, and its height, in units (paper.ts). */
const BOX_W = 140;
const BOX_H = 100;
const DEFAULT_LABEL_H = 40;

/** Cell rectangle of building `b` in a grid of `cols` columns whose first cell starts at (x, y). */
export function buildingRect(grid: { x: number; y: number; w: number; h: number; cols: number }, b: number): Cell {
  return { x: grid.x + (b % grid.cols) * grid.w, y: grid.y + Math.floor(b / grid.cols) * grid.h, w: grid.w, h: grid.h };
}

/** Where a building stands in cell `r`: its centre line, its ground line and the scale from paper units to screen units. */
export function buildingFrame(r: Cell, labelH = DEFAULT_LABEL_H): { cx: number; ground: number; k: number } {
  const artH = r.h - labelH;
  return { cx: r.x + r.w / 2, ground: r.y + artH - 4, k: Math.min((r.w * 0.92) / BOX_W, (artH - 8) / BOX_H) };
}

/** Draw one building into cell `r`: a snow bank, then the building's layers. */
export function drawBuilding(g: Graphics, theme: GameTheme, r: Cell, b: number, look: BuildingLook): void {
  const T = theme.colors;
  const { cx, ground, k } = buildingFrame(r, look.labelH);
  const drawer = BUILDING_DRAWERS[b];
  if (!drawer) return;
  // Snow bank under the building.
  g.ellipse(cx + 2, ground + 3, r.w * 0.42, 9).fill({ color: T.ink, alpha: 0.1 });
  g.ellipse(cx, ground + 2, r.w * 0.42, 9).fill(mix(T.bg, T.onPrimary, 0.7));
  drawer(new Paper(g, theme, { cx, ground, k, stage: look.stage, time: look.time, seed: b }));
}

/** Name shown under a building. */
export const buildingName = (b: number): string => BUILDINGS[b] ?? "";
