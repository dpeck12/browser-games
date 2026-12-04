import { mix } from "@bg/core";
import type { Graphics } from "pixi.js";
import { PALETTE } from "./palette-theme";
import { glow } from "./tile-fx";

/**
 * The still backdrop (ticket #315): a dusk sky from deep blue through violet to a warm horizon, a few stars, three ridges of
 * dark indigo with a cool rim of snow on the top edge, and small cottages on the near ridge whose windows glow. All of it is
 * drawn once per layout, so it costs nothing per frame. Moving snow and embers are in ambient.ts.
 */
const H = 720;
const BANDS = 144;

/** Colour of the sky at height `y` (0 top, 720 bottom): linear between the palette stops. */
export function skyAt(y: number, h = H): string {
  const stops = PALETTE.sky;
  const k = Math.min(1, Math.max(0, y / h)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(k));
  return mix(stops[i] ?? PALETTE.plate, stops[i + 1] ?? PALETTE.plate, k - i);
}

/** Heights of one ridge's top edge, every `step` px across `[x0, x1]`. Pure, so a test can hold it inside the screen. */
export function ridgeY(x: number, base: number, amp: number, phase: number): number {
  return base - amp * (0.55 * Math.sin(x / 150 + phase) + 0.3 * Math.sin(x / 61 + phase * 2.3) + 0.15 * Math.sin(x / 27 + phase * 4.1));
}

function ridge(g: Graphics, x0: number, x1: number, base: number, amp: number, phase: number, color: string, rim: boolean, h: number): void {
  const pts: number[] = [];
  const line: number[] = [];
  for (let x = x0; x <= x1 + 20; x += 20) {
    const y = ridgeY(x, base, amp, phase);
    pts.push(x, y);
    line.push(x, y);
  }
  g.poly([...pts, x1 + 20, h, x0, h]).fill(color);
  if (rim) g.poly(line, false).stroke({ color: PALETTE.snowRim, width: 2.5, alpha: 0.45, join: "round" });
}

function cottage(g: Graphics, x: number, ground: number, w: number, h: number, color: string): void {
  g.rect(x - w / 2, ground - h, w, h + 6).fill(color);
  g.poly([x - w / 2 - 6, ground - h, x, ground - h - h * 0.7, x + w / 2 + 6, ground - h]).fill(color);
  g.poly([x - w / 2 - 6, ground - h, x, ground - h - h * 0.7, x + w / 2 + 6, ground - h]).stroke({ color: PALETTE.snowRim, width: 2, alpha: 0.5 });
  const wy = ground - h * 0.62;
  const ww = Math.max(7, w * 0.22);
  for (const wx of [x - w * 0.25, x + w * 0.25]) {
    glow(g, wx, wy + ww / 2, ww * 2.2, PALETTE.fire, 0.45, 3);
    g.rect(wx - ww / 2, wy, ww, ww * 1.15).fill(PALETTE.glow);
    g.rect(wx - ww / 2, wy + ww * 0.55, ww, 1.5).fill({ color: color, alpha: 0.7 });
  }
}

/** Draw the whole backdrop across `[-margin, vw + margin]`. `vw` is the view width in design units, `h` the stage height (720, or the portrait stage height: the ridges stay at the bottom). */
export function drawBackdrop(g: Graphics, vw: number, h = H): void {
  const x0 = -640;
  const w = vw + 1280;
  const bandH = h / BANDS;
  for (let i = 0; i < BANDS; i++) g.rect(x0, i * bandH, w, bandH + 1).fill(skyAt((i + 0.5) * bandH, h));
  // Stars, high in the sky: a fixed scatter from a small hash.
  for (let i = 0; i < 70; i++) {
    const hx = Math.abs(Math.sin(i * 127.1) * 43758.5453) % 1;
    const hy = Math.abs(Math.sin(i * 311.7) * 12543.1273) % 1;
    const hr = Math.abs(Math.sin(i * 74.7) * 9187.31) % 1;
    g.circle(x0 + hx * w, hy * h * (380 / 720), 0.8 + hr * 1.5).fill({ color: PALETTE.star, alpha: 0.35 + 0.5 * hr * (1 - hy * 0.6) });
  }
  // The warm light of the village on the horizon.
  glow(g, vw / 2, h - 20, vw * 0.55, PALETTE.fire, 0.3, 18);
  ridge(g, x0, x0 + w, h - 180, 26, 0.4, PALETTE.ridgeFar, true, h);
  ridge(g, x0, x0 + w, h - 110, 22, 2.1, PALETTE.ridgeMid, true, h);
  // Cottages on the near ridge, spread across the width.
  const near = PALETTE.ridgeMid;
  for (let i = 0; i < 9; i++) {
    const cx = x0 + 80 + i * ((w - 160) / 8) + (i % 2) * 24;
    cottage(g, cx, ridgeY(cx, h - 110, 22, 2.1) + 4, 34 + (i % 3) * 10, 22 + (i % 2) * 8, near);
  }
  ridge(g, x0, x0 + w, h - 48, 14, 4.2, PALETTE.ridgeNear, true, h);
}
