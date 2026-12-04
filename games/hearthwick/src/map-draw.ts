import { drawIcon, materialOf, mix, type GameTheme } from "@bg/core";
import type { Graphics, Text } from "pixi.js";
import { drawPopPanel } from "./board-frame";
import type { Layout } from "./layout";
import { BUILDINGS, LEVELS_PER_BUILDING } from "./levels";
import { buildingStage, unlocked, type Progress } from "./progress";
import { drawBuilding } from "./village";

/** A level button on the map: the level number and where to tap. */
export interface MapRect {
  n: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const BTN = 88;
const STRIDE = 96;
/** Portrait rows: a tighter step (4 px between buttons) leaves room for "Clock Tower". */
const WIDE_STRIDE = 94;

/**
 * Draws the level map and returns the level buttons' rectangles. Landscape (the shipped look): nine cards in three columns, the
 * building's name and a small picture on top, four buttons under them. Portrait (#318): one card per building, a row each,
 * picture and name at the left, the four 88 by 88 buttons at the right, so all 36 levels fit in 720 by 1280.
 * `ox` is the design area's left; `labels` and `numbers` are the scene's Text objects, positioned here.
 */
export function drawMap(g: Graphics, theme: GameTheme, l: Layout, ox: number, progress: Progress, labels: readonly Text[], numbers: readonly Text[], time: number): MapRect[] {
  const T = theme.colors;
  const m = l.MAP;
  const rects: MapRect[] = [];
  g.clear();
  const x0 = ox + (m.wide ? m.x0 : (l.W - (m.cardW * m.cols + m.gx * (m.cols - 1))) / 2);
  for (let b = 0; b < BUILDINGS.length; b++) {
    const cx = x0 + (b % m.cols) * (m.cardW + m.gx);
    const cy = m.y0 + Math.floor(b / m.cols) * (m.cardH + m.gy);
    drawPopPanel(g, theme, cx, cy, m.cardW, m.cardH);
    const label = labels[b]!;
    const stage = buildingStage(progress, b);
    // The picture and the name: in the card's top right corner (landscape) or at its left (portrait).
    if (m.wide) {
      drawBuilding(g, theme, { x: cx + 8, y: cy + 10, w: 94, h: 80 }, b, { stage, time, labelH: 8 });
      label.position.set(cx + 106, cy + 30);
    } else {
      drawBuilding(g, theme, { x: cx + m.cardW - 110, y: cy - 8, w: 100, h: 74 }, b, { stage, time, labelH: 8 });
      label.position.set(cx + 16, cy + 6);
    }
    for (let k = 0; k < LEVELS_PER_BUILDING; k++) {
      const n = b * LEVELS_PER_BUILDING + k + 1;
      const bx = m.wide ? cx + m.cardW - 16 - (LEVELS_PER_BUILDING * WIDE_STRIDE - (WIDE_STRIDE - BTN)) + k * WIDE_STRIDE : cx + 8 + k * STRIDE;
      const by = m.wide ? cy + (m.cardH - BTN) / 2 : cy + 56;
      const open = unlocked(progress, n);
      const stars = progress.stars[n - 1] ?? 0;
      g.roundRect(bx, by, BTN, BTN, theme.shape.radius).fill(open ? (stars > 0 ? T.primary : T.secondary) : mix(T.surface, T.bg, 0.4));
      if (open && stars === 0) g.roundRect(bx, by, BTN, BTN, theme.shape.radius).stroke({ color: T.accent, width: 4 });
      rects.push({ n, x: bx, y: by, w: BTN, h: BTN });
      const num = numbers[n - 1]!;
      num.position.set(bx + 44, by + 38);
      num.style.fill = open ? (stars > 0 ? T.onPrimary : T.text) : T.textMuted;
      for (let s = 0; s < 3; s++) drawIcon(g, "star", bx + 20 + s * 24, by + 72, 20, s < stars ? materialOf(theme, "gold") : mix(T.textMuted, T.bg, 0.6));
    }
  }
  return rects;
}
