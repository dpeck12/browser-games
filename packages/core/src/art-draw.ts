import type { Graphics } from "pixi.js";
import { Rng } from "./rng";
import { darken, lightColour, mix, objectRadius, outlineColour, type GameTheme } from "./theme-helpers";

/**
 * Drawing helpers for the art directions (#253, docs/art-directions.md) that need more than the theme's numbers:
 * the Pixel direction (everything on a grid, no curves, hard shadow) and the Soft toy direction (fat rounded shape,
 * bottom lip, gloss). Plain Pixi shapes only: no filters, no blur, no textures. Colours come from the theme and the
 * fill passed in, never from raw hex, so the checks in scripts/design/check-source.mjs still pass.
 */

/** The theme's pixel grid, or 4 when a Pixel helper is called on a theme with no grid (so the result is still stepped). */
function gridOf(theme: GameTheme): number {
  const g = theme.art?.pixelGrid ?? 0;
  return g > 0 ? g : 4;
}

/** A rect with every edge on the grid, grown to cover at least the requested size. */
export function snapRect(theme: GameTheme, x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const grid = gridOf(theme);
  const x0 = Math.floor(x / grid) * grid;
  const y0 = Math.floor(y / grid) * grid;
  const x1 = Math.ceil((x + w) / grid) * grid;
  const y1 = Math.ceil((y + h) / grid) * grid;
  return { x: x0, y: y0, w: Math.max(grid, x1 - x0), h: Math.max(grid, y1 - y0) };
}

/** Row spans (grid-aligned) of a stepped disc of radius `r` centred at (cx, cy): one [x, y, w, h] per grid row. */
export function steppedDiscRows(cx: number, cy: number, r: number, grid: number): [number, number, number, number][] {
  const rows: [number, number, number, number][] = [];
  const top = Math.floor((cy - r) / grid) * grid;
  const bottom = Math.ceil((cy + r) / grid) * grid;
  for (let y = top; y < bottom; y += grid) {
    const dy = y + grid / 2 - cy;
    const inside = r * r - dy * dy;
    if (inside <= 0) continue;
    const half = Math.max(grid / 2, Math.round(Math.sqrt(inside) / grid) * grid);
    const x0 = Math.round((cx - half) / grid) * grid;
    const x1 = Math.round((cx + half) / grid) * grid;
    rows.push([x0, y, Math.max(grid, x1 - x0), grid]);
  }
  return rows;
}

/** Row spans of a stepped diamond (a square turned 45 degrees) of radius `r`. */
export function steppedDiamondRows(cx: number, cy: number, r: number, grid: number): [number, number, number, number][] {
  const rows: [number, number, number, number][] = [];
  const top = Math.floor((cy - r) / grid) * grid;
  const bottom = Math.ceil((cy + r) / grid) * grid;
  for (let y = top; y < bottom; y += grid) {
    const dy = Math.abs(y + grid / 2 - cy);
    const reach = r - dy;
    if (reach <= 0) continue;
    const half = Math.max(grid / 2, Math.round(reach / grid) * grid);
    const x0 = Math.round((cx - half) / grid) * grid;
    const x1 = Math.round((cx + half) / grid) * grid;
    rows.push([x0, y, Math.max(grid, x1 - x0), grid]);
  }
  return rows;
}

/** Row spans of a stepped ring: the cells whose centre is between `rIn` and `rOut` from (cx, cy). */
export function steppedRingRows(cx: number, cy: number, rIn: number, rOut: number, grid: number): [number, number, number, number][] {
  const rows: [number, number, number, number][] = [];
  const top = Math.floor((cy - rOut) / grid) * grid;
  const bottom = Math.ceil((cy + rOut) / grid) * grid;
  for (let y = top; y < bottom; y += grid) {
    const dy = y + grid / 2 - cy;
    const outer = rOut * rOut - dy * dy;
    if (outer <= 0) continue;
    const ho = Math.max(grid, Math.round(Math.sqrt(outer) / grid) * grid);
    const inner = rIn * rIn - dy * dy;
    const hi = inner > 0 ? Math.round(Math.sqrt(inner) / grid) * grid : 0;
    const x0 = Math.round((cx - ho) / grid) * grid;
    const x1 = Math.round((cx + ho) / grid) * grid;
    if (hi <= 0 || hi >= ho) rows.push([x0, y, Math.max(grid, x1 - x0), grid]);
    else {
      const i0 = Math.round((cx - hi) / grid) * grid;
      const i1 = Math.round((cx + hi) / grid) * grid;
      rows.push([x0, y, Math.max(grid, i0 - x0), grid], [i1, y, Math.max(grid, x1 - i1), grid]);
    }
  }
  return rows;
}

/** Row spans of a polygon given as [x0, y0, x1, y1, ...], filled on the grid by scanning each row's centre line. */
export function polyRows(points: readonly number[], grid: number): [number, number, number, number][] {
  const rows: [number, number, number, number][] = [];
  const n = points.length / 2;
  if (n < 3) return rows;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    minY = Math.min(minY, points[i * 2 + 1] as number);
    maxY = Math.max(maxY, points[i * 2 + 1] as number);
  }
  for (let y = Math.floor(minY / grid) * grid; y < maxY; y += grid) {
    const yc = y + grid / 2;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const ax = points[i * 2] as number;
      const ay = points[i * 2 + 1] as number;
      const bx = points[((i + 1) % n) * 2] as number;
      const by = points[((i + 1) % n) * 2 + 1] as number;
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const x0 = Math.round((xs[i] as number) / grid) * grid;
      const x1 = Math.round((xs[i + 1] as number) / grid) * grid;
      rows.push([x0, y, Math.max(grid, x1 - x0), grid]);
    }
  }
  return rows;
}

function fillRows(g: Graphics, rows: [number, number, number, number][], dx: number, dy: number, fill: string | { color: string; alpha: number }): void {
  for (const [x, y, w, h] of rows) g.rect(x + dx, y + dy, w, h);
  g.fill(fill);
}

/**
 * Pixel rect: hard shadow, outline, fill, all on the grid. The outline is a bigger rect behind the fill (no stroke
 * antialiasing), `theme.shape.outline` wide (0 for none). Rounding is never applied: a pixel object has square corners.
 */
export function drawPixelRect(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, fill: string, outline: string = outlineColour(theme, fill)): Graphics {
  const grid = gridOf(theme);
  const r = snapRect(theme, x, y, w, h);
  const ol = theme.shape.outline > 0 ? Math.max(grid, Math.round(theme.shape.outline / grid) * grid) * (Math.min(r.w, r.h) > 60 ? 1 : 0.5) : 0;
  const o = ol > 0 ? Math.max(grid, Math.round(ol / grid) * grid) : 0;
  const sh = theme.shape.shadow > 0 ? Math.round(theme.shape.shadow / grid) * grid : 0;
  if (sh > 0) g.rect(r.x + sh - o, r.y + sh - o, r.w + 2 * o, r.h + 2 * o).fill({ color: theme.colors.overlay, alpha: 0.5 });
  if (o > 0) g.rect(r.x - o, r.y - o, r.w + 2 * o, r.h + 2 * o).fill(outline);
  g.rect(r.x, r.y, r.w, r.h).fill(fill);
  return g;
}

/** Pixel disc: a stepped circle with a stepped outline and hard shadow, for heads, food, balls and wheels. */
export function drawPixelDisc(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string, outline: string = outlineColour(theme, fill)): Graphics {
  const grid = gridOf(theme);
  const o = theme.shape.outline > 0 ? Math.max(grid, Math.round(theme.shape.outline / grid) * grid) * (radius * 2 > 60 ? 1 : 0.5) : 0;
  const ob = o > 0 ? Math.max(grid, Math.round(o / grid) * grid) : 0;
  const sh = theme.shape.shadow > 0 ? Math.round(theme.shape.shadow / grid) * grid : 0;
  if (sh > 0) fillRows(g, steppedDiscRows(cx, cy, radius + ob, grid), sh, sh, { color: theme.colors.overlay, alpha: 0.5 });
  if (ob > 0) fillRows(g, steppedDiscRows(cx, cy, radius + ob, grid), 0, 0, outline);
  fillRows(g, steppedDiscRows(cx, cy, radius, grid), 0, 0, fill);
  return g;
}

/** Pixel diamond: a stepped 45 degree square with outline, for spikes, gems and pickups. */
export function drawPixelDiamond(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string, outline: string = outlineColour(theme, fill)): Graphics {
  const grid = gridOf(theme);
  const o = theme.shape.outline > 0 ? Math.max(grid, Math.round(theme.shape.outline / grid) * grid) * (radius * 2 > 60 ? 1 : 0.5) : 0;
  const ob = o > 0 ? Math.max(grid, Math.round(o / grid) * grid) : 0;
  if (ob > 0) fillRows(g, steppedDiamondRows(cx, cy, radius + ob, grid), 0, 0, outline);
  fillRows(g, steppedDiamondRows(cx, cy, radius, grid), 0, 0, fill);
  return g;
}

/** A stepped disc with no outline or shadow, optionally translucent: ranges, splashes and glows. */
export function fillPixelDisc(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, colour: string, alpha = 1): Graphics {
  fillRows(g, steppedDiscRows(cx, cy, radius, gridOf(theme)), 0, 0, alpha < 1 ? { color: colour, alpha } : colour);
  return g;
}

/** A stepped ring (`thickness` wide, measured inward from `radius`), optionally translucent: selections, shock waves and bands. */
export function drawPixelRing(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, thickness: number, colour: string, alpha = 1): Graphics {
  const grid = gridOf(theme);
  fillRows(g, steppedRingRows(cx, cy, Math.max(0, radius - Math.max(grid, thickness)), radius, grid), 0, 0, alpha < 1 ? { color: colour, alpha } : colour);
  return g;
}

/** A filled polygon rasterised on the grid, with an outline made by stamping the shape one grid step to each side. */
export function drawPixelPoly(g: Graphics, theme: GameTheme, points: readonly number[], fill: string, outline: string = outlineColour(theme, fill)): Graphics {
  const grid = gridOf(theme);
  const rows = polyRows(points, grid);
  const o = theme.shape.outline > 0 ? grid : 0;
  if (o > 0) {
    for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o]] as const) for (const [x, y, w, h] of rows) g.rect(x + dx, y + dy, w, h);
    g.fill(outline);
  }
  fillRows(g, rows, 0, 0, fill);
  return g;
}

/** A line of grid-sized squares from (x0, y0) to (x1, y1): the pixel version of a stroke, for limbs, beams and rope. */
export function drawPixelLine(g: Graphics, theme: GameTheme, x0: number, y0: number, x1: number, y1: number, colour: string, thickness = 1, alpha = 1): Graphics {
  const grid = gridOf(theme);
  const size = Math.max(1, Math.round(thickness)) * grid;
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / grid));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    g.rect(Math.round((x0 + (x1 - x0) * t - size / 2) / grid) * grid, Math.round((y0 + (y1 - y0) * t - size / 2) / grid) * grid, size, size);
  }
  g.fill(alpha < 1 ? { color: colour, alpha } : colour);
  return g;
}

/** Scenery stays this far inside the design width (units), so no canvas edge ever lands on a step of it. */
const SCENERY_MARGIN = 64;

/**
 * Pixel scenery: two layers of stepped columns standing on `baseY` between `left` and `right`, far (taller, fainter) then
 * near (shorter, a little brighter). One flat colour per layer, every edge on the grid, same picture every run (seeded).
 * The skyline is mirrored about the design centre (x 640) and stays `SCENERY_MARGIN` inside the design width, so both screen
 * edges show the same thing at any view width (the e2e edge-strip check compares them).
 * Drawn once into a Graphics behind the play field. Both layers are quieter than anything the player touches (art-rules.md).
 */
export function drawPixelScenery(g: Graphics, theme: GameTheme, left: number, right: number, baseY: number, maxHeight: number, seed: number): Graphics {
  const grid = gridOf(theme);
  const rng = new Rng(seed);
  const lift = (c: string, k: number): string => mix(c, theme.colors.text, theme.mode === "dark" ? k : 0);
  const layers = [
    { colour: lift(mix(theme.colors.bg, theme.colors.surface, 0.8), 0.09), step: 12 * grid, low: 0.4, high: 0.85 },
    { colour: lift(theme.colors.surface, 0.14), step: 8 * grid, low: 0.12, high: 0.5 },
  ];
  // Only the design width minus a margin is drawn (see SCENERY_MARGIN): a view wider than 1280 shows the plain ground at both
  // sides, so no edge of the canvas can land on a step of the skyline.
  const lo = Math.max(left, SCENERY_MARGIN);
  const hi = Math.min(right, 1280 - SCENERY_MARGIN);
  for (const layer of layers) {
    const reach = Math.ceil(640 / layer.step) + 1;
    const heights = Array.from({ length: reach + 1 }, () => Math.round((maxHeight * rng.range(layer.low, layer.high)) / grid) * grid);
    for (let k = -reach; k <= reach; k++) {
      const x = 640 - layer.step / 2 + k * layer.step;
      if (x < lo || x + layer.step > hi) continue;
      const h = heights[Math.abs(k)] as number;
      g.rect(x, baseY - h, layer.step, h);
    }
    g.fill(layer.colour);
  }
  return g;
}

/**
 * Soft toy scenery: two rows of fat rounded blocks standing on `baseY`, like toys on a shelf behind the play field. The far
 * row is taller and fainter, the near row shorter and a little stronger; each block has a darker lip. Colours are the
 * theme's own materials mixed well toward the ground, so the scenery stays quieter than anything the player touches.
 * The row is mirrored about the design centre (x 640) and stays `SCENERY_MARGIN` inside the design width, as the pixel scenery does.
 */
export function drawToyScenery(g: Graphics, theme: GameTheme, left: number, right: number, baseY: number, maxHeight: number, seed: number): Graphics {
  const rng = new Rng(seed);
  const rows = [
    { tint: theme.entities[0], k: 0.16, width: [150, 230], low: 0.45, high: 0.9, gap: 40 },
    { tint: theme.entities[1], k: 0.22, width: [110, 170], low: 0.18, high: 0.5, gap: 56 },
  ] as const;
  const lo = Math.max(left, SCENERY_MARGIN);
  const hi = Math.min(right, 1280 - SCENERY_MARGIN);
  for (const row of rows) {
    const fill = mix(theme.colors.bg, row.tint, row.k);
    const block = (x: number, w: number, h: number): void => {
      if (x < lo || x + w > hi) return;
      const r = Math.min(w, h) * theme.shape.object;
      g.roundRect(x, baseY - h + theme.shape.lip, w, h, r).fill(darken(fill, 0.12));
      g.roundRect(x, baseY - h, w, h, r).fill(fill);
    };
    // The first block is centred on 640; the others run to the right and are mirrored to the left.
    let w = rng.range(row.width[0], row.width[1]);
    let h = maxHeight * rng.range(row.low, row.high);
    block(640 - w / 2, w, h);
    let x = 640 + w / 2 + row.gap;
    while (x < hi) {
      w = rng.range(row.width[0], row.width[1]);
      h = maxHeight * rng.range(row.low, row.high);
      block(x, w, h);
      block(1280 - (x + w), w, h);
      x += w + row.gap;
    }
  }
  return g;
}

/**
 * Soft toy block: a darker lip under the body, the fill, a glossy highlight at the top left and a thick outline.
 * `theme.shape.lip` sets the lip height and `theme.shape.outline` the outline; both are the Soft toy direction's.
 */
export function drawToyBlock(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, fill: string): Graphics {
  const r = objectRadius(theme, w, h);
  const lip = theme.shape.lip > 0 ? theme.shape.lip * (Math.min(w, h) > 60 ? 1 : 0.6) : 0;
  const ol = theme.shape.outline * (Math.min(w, h) > 60 ? 1 : 0.6);
  const line = outlineColour(theme, fill);
  if (lip > 0) g.roundRect(x, y + lip, w, h, r).fill(darken(fill, 0.3));
  g.roundRect(x, y, w, h, r).fill(fill);
  // Gloss: a short bright bar near the top, inset from the corners.
  const gw = Math.max(6, w * 0.5);
  const gh = Math.max(4, Math.min(h * 0.16, 14));
  g.roundRect(x + Math.min(r * 0.8, w * 0.16), y + Math.max(3, h * 0.1), gw, gh, gh / 2).fill({ color: lightColour(theme), alpha: 0.45 });
  if (ol > 0) {
    if (lip > 0) g.roundRect(x, y + lip, w, h, r).stroke({ color: line, width: ol });
    g.roundRect(x, y, w, h, r).stroke({ color: line, width: ol });
  }
  return g;
}

/** Soft toy ball: lip circle, body, an oval gloss at the top left, thick outline. */
export function drawToyDisc(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string): Graphics {
  const lip = theme.shape.lip > 0 ? theme.shape.lip * (radius * 2 > 60 ? 1 : 0.6) : 0;
  const ol = theme.shape.outline * (radius * 2 > 60 ? 1 : 0.6);
  const line = outlineColour(theme, fill);
  if (lip > 0) g.circle(cx, cy + lip, radius).fill(darken(fill, 0.3));
  g.circle(cx, cy, radius).fill(fill);
  g.ellipse(cx - radius * 0.32, cy - radius * 0.4, radius * 0.3, radius * 0.18).fill({ color: lightColour(theme), alpha: 0.45 });
  if (ol > 0) {
    if (lip > 0) g.circle(cx, cy + lip, radius).stroke({ color: line, width: ol });
    g.circle(cx, cy, radius).stroke({ color: line, width: ol });
  }
  return g;
}
