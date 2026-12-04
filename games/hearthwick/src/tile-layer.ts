import type { GameTheme } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import { drawLuckyBadge } from "./chain-juice";
import { PALETTE } from "./palette-theme";
import { LANTERN, NONE, type Bonus } from "./sim/board";
import { glow } from "./tile-fx";
import { drawTile } from "./tiles";

/**
 * The tiles on the board, one Graphics per cell, each redrawn only when what it shows changes (ticket #315). Tiles now have
 * depth (rim, shade, shine, glow), which is far more shapes than the old flat ones; redrawing all 49 every frame cost about a
 * fifth of the frame rate. A resting tile has the same picture frame after frame, so it is drawn once. Only moving tiles
 * (swapping, falling, popping, landing) and animated ones (bonus tiles, the lantern, a lucky badge, the selected tile) draw
 * every frame, which is a handful.
 */
export interface TileView {
  kind: number;
  /** Centre in design units, lift included. */
  x: number;
  y: number;
  size: number;
  scale: number;
  squash: number;
  alpha: number;
  bonus: Bonus;
  frost: number;
  hp: number;
  /** LUCKY_* mark, 0 for none. */
  lucky: number;
  selected: boolean;
  /** Seconds for pulses, or 0 when motion is reduced. */
  time: number;
}

/** True when the tile's picture changes with time even if it does not move. */
const animated = (v: TileView): boolean => v.bonus !== NONE || v.kind === LANTERN || v.lucky > 0 || v.selected;

const r3 = (n: number): number => Math.round(n * 1000);

/** What the picture depends on, as a string: equal strings draw identical pictures. */
export function tileKey(v: TileView): string {
  return `${v.kind}|${r3(v.x)}|${r3(v.y)}|${r3(v.scale)}|${r3(v.squash)}|${r3(v.alpha)}|${v.bonus}|${v.frost}|${v.hp}|${v.lucky}|${v.selected ? 1 : 0}|${animated(v) ? r3(v.time) : 0}`;
}

/** Draw one cell: the selection glow, the tile, and a lucky tile's badge. */
export function drawCell(g: Graphics, theme: GameTheme, v: TileView): void {
  if (v.selected) glow(g, v.x, v.y, v.size * 0.85, PALETTE.glow, 0.5 + 0.15 * Math.sin(v.time * 8), 4);
  drawTile(g, theme, v.kind, { x: v.x, y: v.y, size: v.size, scale: v.scale, squash: v.squash, alpha: v.alpha, bonus: v.bonus, frost: v.frost, time: v.time, hp: v.hp });
  if (v.lucky > 0) drawLuckyBadge(g, theme, v.x, v.y, v.size, v.time > 0 ? 1 + 0.12 * Math.sin(v.time * 6) : 1);
}

export class TileLayer {
  readonly root = new Container();
  private readonly cells: Graphics[] = [];
  private readonly keys: string[] = [];
  /** How many cells were redrawn by the last `show` calls since `resetCount` (for the test). */
  redraws = 0;

  constructor(
    private readonly theme: GameTheme,
    count: number,
  ) {
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      this.cells.push(g);
      this.keys.push("");
      this.root.addChild(g);
    }
  }

  /** Show cell `i`: `null` for an empty cell. Redraws only if the picture changed. */
  show(i: number, v: TileView | null): void {
    const g = this.cells[i];
    if (!g) return;
    const key = v ? tileKey(v) : "";
    if (key === this.keys[i]) return;
    this.keys[i] = key;
    this.redraws++;
    g.clear();
    if (v) drawCell(g, this.theme, v);
  }

  /** Forget everything drawn (the layer is hidden, a new level starts). */
  clear(): void {
    this.cells.forEach((g, i) => {
      if (this.keys[i] !== "") g.clear();
      this.keys[i] = "";
    });
  }
}
