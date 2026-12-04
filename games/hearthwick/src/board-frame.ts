import { mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";
import { PALETTE } from "./palette-theme";

/**
 * Frames (ticket #315): the board's lit wooden frame with a warm rim light, and the plainer panel used for the village, the
 * level cards and the end screen. Both are drawn from rounded rectangles only (no blur), once per layout.
 */

/** The board: a halo of warm light, a two-tone rim, a dark plate and the cell squares with a soft top shade. */
export function drawBoardFrame(g: Graphics, x: number, y: number, cell: number, cols: number, rows: number): void {
  const w = cell * cols;
  const h = cell * rows;
  const pad = 10;
  // Warm halo: rounded rectangles growing outward, each a faint wash.
  for (let i = 10; i >= 1; i--) g.roundRect(x - pad - i * 4.5, y - pad - i * 4.5, w + 2 * (pad + i * 4.5), h + 2 * (pad + i * 4.5), 30 + i * 4.5).fill({ color: PALETTE.fire, alpha: 0.03 });
  g.roundRect(x - pad + 4, y - pad + 8, w + 2 * pad, h + 2 * pad, 32).fill({ color: PALETTE.plate, alpha: 0.6 });
  g.roundRect(x - pad, y - pad, w + 2 * pad, h + 2 * pad, 32).fill(PALETTE.rimOuter);
  g.roundRect(x - pad + 3, y - pad + 3, w + 2 * pad - 6, h + 2 * pad - 6, 29).fill(PALETTE.rimInner);
  g.roundRect(x - pad + 8, y - pad + 8, w + 2 * pad - 16, h + 2 * pad - 16, 25).fill(PALETTE.plate);
  // Rim light: a bright line along the top and left of the frame.
  g.roundRect(x - pad + 6, y - pad + 5, w + 2 * pad - 12, 5, 3).fill({ color: 0xffffff, alpha: 0.35 });
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + c * cell + 3;
      const cy = y + r * cell + 3;
      g.roundRect(cx, cy, cell - 6, cell - 6, 14).fill((c + r) % 2 === 0 ? PALETTE.cellA : PALETTE.cellB);
      g.roundRect(cx, cy, cell - 6, 9, 7).fill({ color: PALETTE.plate, alpha: 0.35 });
      g.roundRect(cx + 4, cy + cell - 13, cell - 14, 3, 2).fill({ color: 0xffffff, alpha: 0.05 });
    }
  }
}

/** A panel with the theme's surface colour, a soft drop shadow, a lit top edge and a rim a little warmer than the fill. */
export function drawPopPanel(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number): Graphics {
  const r = theme.shape.panel;
  const S = theme.colors.surface;
  g.roundRect(x + 3, y + 9, w, h, r).fill({ color: PALETTE.plate, alpha: 0.55 });
  g.roundRect(x, y, w, h, r).fill(S);
  g.roundRect(x, y, w, h, r).stroke({ color: mix(S, PALETTE.rimInner, 0.5), width: 3 });
  g.roundRect(x + r * 0.6, y + 3, w - r * 1.2, 4, 2).fill({ color: 0xffffff, alpha: 0.16 });
  return g;
}
