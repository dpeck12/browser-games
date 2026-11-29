import { darken, materialOf, mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";
import { BUILDINGS, LEVELS_PER_BUILDING } from "./levels";

/**
 * The village (design doc 4.1): nine buildings drawn from vector shapes. Each has four stages, one per level cleared in it:
 * 0 a snowed-in ruin, 1 walls, 2 roof, 3 door and chimney, 4 lit windows. Colour comes back with the stage, so progress
 * reads without a number. Pure drawing: no state, no Pixi objects kept.
 */

interface Look {
  /** Width and height of the walls as a fraction of the cell. */
  w: number;
  h: number;
  roof: "gable" | "flat" | "steeple" | "dome";
  /** Theme material for the walls. */
  material: string;
}

const LOOKS: readonly Look[] = [
  { w: 0.62, h: 0.42, roof: "gable", material: "wood" }, // Bakery
  { w: 0.34, h: 0.34, roof: "dome", material: "stone" }, // Well
  { w: 0.78, h: 0.55, roof: "gable", material: "brick" }, // Inn
  { w: 0.42, h: 0.68, roof: "steeple", material: "bone" }, // Chapel
  { w: 0.7, h: 0.4, roof: "flat", material: "rust" }, // Smithy
  { w: 0.44, h: 0.66, roof: "dome", material: "sand" }, // Mill
  { w: 0.76, h: 0.5, roof: "flat", material: "wood" }, // Library
  { w: 0.74, h: 0.4, roof: "gable", material: "fire" }, // Market
  { w: 0.36, h: 0.86, roof: "steeple", material: "stone" }, // Clock Tower
];

export interface VillageDraw {
  x: number;
  y: number;
  /** One cell. */
  w: number;
  h: number;
  /** 0 to 4 per building. */
  stages: readonly number[];
  /** Seconds, for the window glow. */
  time: number;
  /** Building to ring (the one being worked on), or -1. */
  focus?: number;
  cols?: number;
}

/** Cell rectangle of building `b` in a grid of `cols` columns. */
export function buildingRect(v: Pick<VillageDraw, "x" | "y" | "w" | "h" | "cols">, b: number): { x: number; y: number; w: number; h: number } {
  const cols = v.cols ?? 3;
  return { x: v.x + (b % cols) * v.w, y: v.y + Math.floor(b / cols) * v.h, w: v.w, h: v.h };
}

/** Draw the whole village. Labels are Text objects the scene owns; this draws only shapes. */
export function drawVillage(g: Graphics, theme: GameTheme, v: VillageDraw): void {
  for (let b = 0; b < BUILDINGS.length; b++) drawBuilding(g, theme, buildingRect(v, b), b, v.stages[b] ?? 0, v.time, v.focus === b);
}

export function drawBuilding(g: Graphics, theme: GameTheme, r: { x: number; y: number; w: number; h: number }, b: number, stage: number, time: number, focus: boolean): void {
  const T = theme.colors;
  const look = LOOKS[b]!;
  const done = stage / LEVELS_PER_BUILDING;
  const grey = mix(T.textMuted, T.bg, 0.5);
  const tint = (colour: string): string => mix(grey, colour, 0.15 + 0.85 * done);
  // The label takes the bottom 40 units of the cell, so the picture sits above it.
  const artH = r.h - 40;
  const cx = r.x + r.w / 2;
  const ground = r.y + artH - 4;
  if (focus) g.roundRect(r.x + 4, r.y + 2, r.w - 8, r.h - 4, 16).stroke({ color: T.accent, width: 4 });
  // Snow bank.
  g.ellipse(cx, ground + 2, r.w * 0.42, 9).fill({ color: mix(T.bg, T.onPrimary, 0.7), alpha: 1 });
  const bw = r.w * look.w * 0.78;
  const full = artH * look.h * 1.15;
  const bh = full * (0.6 + 0.4 * Math.min(1, stage / 2));
  const walls = tint(materialOf(theme, look.material));
  // Paper cut-out: each sheet sits on a soft offset shadow.
  g.roundRect(cx - bw / 2 + 3, ground - bh + 6, bw, bh, 4).fill({ color: T.ink, alpha: 0.1 });
  g.roundRect(cx - bw / 2 + 2, ground - bh + 4, bw, bh, 4).fill({ color: T.ink, alpha: 0.14 });
  g.roundRect(cx - bw / 2, ground - bh, bw, bh, 4).fill(walls);
  if (stage === 0) {
    // A ruin: a broken top edge and a drift on the roofline.
    g.poly([cx - bw / 2, ground - bh, cx - bw * 0.2, ground - bh - 8, cx, ground - bh + 2, cx + bw * 0.25, ground - bh - 6, cx + bw / 2, ground - bh]).fill(mix(T.bg, T.onPrimary, 0.7));
    return;
  }
  const roofColour = tint(darken(materialOf(theme, "brick"), 0.1));
  if (stage >= 2) {
    const top = ground - bh;
    if (look.roof === "gable") g.poly([cx - bw * 0.62 + 3, top + 6, cx + 3, top - bw * 0.42 + 5, cx + bw * 0.62 + 3, top + 6]).fill({ color: T.ink, alpha: 0.14 });
    if (look.roof === "gable") g.poly([cx - bw * 0.62, top + 2, cx, top - bw * 0.42, cx + bw * 0.62, top + 2]).fill(roofColour);
    else if (look.roof === "steeple") g.poly([cx - bw * 0.6, top + 2, cx, top - bw * 1.05, cx + bw * 0.6, top + 2]).fill(roofColour);
    else if (look.roof === "dome") g.ellipse(cx, top + 2, bw * 0.62, bw * 0.38).fill(roofColour);
    else g.rect(cx - bw * 0.58, top - 5, bw * 1.16, 9).fill(roofColour);
    g.ellipse(cx, top - 1, bw * 0.4, 4).fill({ color: mix(T.bg, T.onPrimary, 0.8), alpha: 0.9 });
  }
  if (stage >= 3) {
    const top = ground - bh;
    // Door and chimney.
    g.roundRect(cx - bw * 0.1, ground - bh * 0.38, bw * 0.2, bh * 0.38, 3).fill(tint(darken(materialOf(theme, "wood"), 0.3)));
    if (look.roof !== "dome" && b !== 1) g.rect(cx + bw * 0.22, top - bw * 0.42, 7, bw * 0.34).fill(tint(materialOf(theme, "stone")));
    if (b === 5) {
      // Mill sails.
      const sx = cx;
      const sy = top + bh * 0.15;
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + time * (stage === 4 ? 0.6 : 0);
        g.moveTo(sx, sy).lineTo(sx + Math.cos(ang) * bw * 0.9, sy + Math.sin(ang) * bw * 0.9).stroke({ color: tint(materialOf(theme, "wood")), width: 5, cap: "round" });
      }
    }
    if (b === 8) g.circle(cx, top + bh * 0.22, bw * 0.28).fill(tint(T.onPrimary)).circle(cx, top + bh * 0.22, bw * 0.28).stroke({ color: tint(T.ink), width: 3 });
  }
  if (stage >= 3 && b !== 1) {
    const lit = stage === 4;
    const glow = lit ? 0.8 + 0.2 * Math.sin(time * 2 + b) : 0;
    const window = lit ? mix(materialOf(theme, "gold"), T.bg, 0.25) : tint(darken(T.surface, 0.3));
    const ws = Math.max(9, bw * 0.16);
    const wy = ground - bh * 0.72;
    for (const wx of bw > 40 ? [cx - bw * 0.3, cx + bw * 0.3] : [cx]) {
      if (lit) g.circle(wx, wy + ws / 2, ws * 1.5).fill({ color: materialOf(theme, "gold"), alpha: 0.28 * glow });
      g.roundRect(wx - ws / 2, wy, ws, ws, 2).fill(window);
    }
  }
}

/** Name shown under a building. */
export const buildingName = (b: number): string => BUILDINGS[b] ?? "";
