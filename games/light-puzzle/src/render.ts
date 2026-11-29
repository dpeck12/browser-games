import { Container, Graphics } from "pixi.js";
import { artCircle, artRect, artTexture, darken, mix, objectRadius } from "@bg/core";
import { BLUE, GREEN, PRIMARIES, RED } from "./sim/board";
import { theme } from "./theme";
import type { Board, Color, Dir, Level, Move, TraceResult } from "./sim/types";

/**
 * Display colour for every mix of primaries (red, green, blue and their mixes).
 * These are the one exception to the theme: the colours carry game meaning (which primaries a beam or
 * lantern holds, and the mix rules), so they must stay clearly red, green and blue and keep their
 * contrast with each other. Every other colour in the game comes from the theme.
 */
export const COLOR_HEX: Record<number, string> = {
  1: "#ff5a5a",
  2: "#4dff8a",
  4: "#5a8dff",
  3: "#ffe14d",
  5: "#c86bff",
  6: "#4de8ff",
  7: "#ffffff",
};

const reducedMotion = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const { colors, materials } = theme;
const C = {
  plate: colors.ink,
  floorA: colors.surface,
  floorB: darken(colors.surface, 0.18),
  wall: darken(colors.secondary, 0.35),
  piece: colors.text,
  splitter: materials.metal!,
  // Neon lines are drawn bright: the dark secondary is lifted toward the text colour so a tile reads as a lit outline.
  tileLoose: mix(colors.secondary, colors.text, 0.72),
  tileRotate: mix(colors.secondary, colors.text, 0.72),
  fixed: colors.ink,
  fixedLine: colors.textMuted,
  bolt: colors.textMuted,
  hint: colors.accent,
  ok: colors.positive,
  bad: colors.danger,
};

export interface DrawOptions {
  time: number;
  dt: number;
  /** Piece being dragged and where the pointer is (design units). */
  drag?: { piece: number; x: number; y: number };
  /** Hint to highlight. */
  hint?: Move;
  /** Show a tapping hand on this cell (first level). */
  hand?: { x: number; y: number };
  /** 0 to 1: white flash over every beam (win), fading as the caller lowers it. */
  flash?: number;
}

/**
 * Draws a level with plain shapes. Beams come straight from `trace`, so what
 * the player sees is exactly what the solver checks. Beams change instantly;
 * only the mirror turn is animated (a few frames) so taps feel crisp.
 */
export class BoardView {
  readonly root = new Container();
  private readonly cells = new Graphics();
  private readonly beams = new Graphics();
  private readonly things = new Graphics();
  private readonly over = new Graphics();
  private level!: Level;
  cell = 80;
  ox = 0;
  oy = 0;
  /** Displayed angle per piece, eased toward its real rotation. */
  private angles: number[] = [];

  constructor() {
    this.root.addChild(this.cells, this.beams, this.things, this.over);
  }

  /** Fit the level into the given area (design units) and draw the static grid. */
  setLevel(level: Level, board: Board, area: { x: number; y: number; w: number; h: number }): void {
    this.level = level;
    this.cell = Math.floor(Math.min(area.w / level.width, area.h / level.height, 104));
    this.ox = Math.round(area.x + (area.w - this.cell * level.width) / 2);
    this.oy = Math.round(area.y + (area.h - this.cell * level.height) / 2);
    this.angles = board.map((p) => targetAngle(p.rot));
    this.drawCells();
  }

  /** Snap animations (after undo or restart). */
  snap(board: Board): void {
    this.angles = board.map((p) => targetAngle(p.rot));
  }

  cellAt(px: number, py: number): { x: number; y: number } | null {
    const x = Math.floor((px - this.ox) / this.cell);
    const y = Math.floor((py - this.oy) / this.cell);
    if (x < 0 || y < 0 || x >= this.level.width || y >= this.level.height) return null;
    return { x, y };
  }

  /** Middle of the board in design units (pivot for the win pulse). */
  boardCentre(): { x: number; y: number } {
    return { x: this.ox + (this.cell * this.level.width) / 2, y: this.oy + (this.cell * this.level.height) / 2 };
  }

  centre(x: number, y: number): { x: number; y: number } {
    return { x: this.ox + (x + 0.5) * this.cell, y: this.oy + (y + 0.5) * this.cell };
  }

  private drawCells(): void {
    const { level, cell: s } = this;
    const g = this.cells.clear();
    const bw = s * level.width;
    const bh = s * level.height;
    // Dark neon: a near-black plate with a thin lit edge, a faint line grid for the floor, walls as outlined blocks.
    g.roundRect(this.ox - 10, this.oy - 10, bw + 20, bh + 20, 24).fill(C.plate);
    for (let x = 1; x < level.width; x++) g.moveTo(this.ox + x * s, this.oy).lineTo(this.ox + x * s, this.oy + bh);
    for (let y = 1; y < level.height; y++) g.moveTo(this.ox, this.oy + y * s).lineTo(this.ox + bw, this.oy + y * s);
    g.stroke({ color: C.floorA, width: 2, alpha: 0.9 });
    artRect(g, theme, this.ox - 10, this.oy - 10, bw + 20, bh + 20, 24, theme.colors.primary, { fill: 0, glow: 1, width: 2 });
    artTexture(g, theme, this.ox, this.oy, bw, bh);
    const wallR = objectRadius(theme, s - 4, s - 4);
    for (let y = 0; y < level.height; y++)
      for (let x = 0; x < level.width; x++) {
        if (level.walls[y * level.width + x]) {
          const wx = this.ox + x * s + 4;
          const wy = this.oy + y * s + 4;
          // Cast shadow, then the outlined block, then a bright top edge so the wall reads as a raised slab.
          g.roundRect(wx + 2, wy + 4, s - 8, s - 8, wallR).fill({ color: colors.ink, alpha: 0.55 });
          artRect(g, theme, wx, wy, s - 8, s - 8, wallR, C.tileLoose, { fill: 0.1, glow: 0, width: 2 });
          g.moveTo(wx + wallR + 2, wy + 3).lineTo(wx + s - 8 - wallR - 2, wy + 3).stroke({ color: colors.text, width: 2, alpha: 0.45, cap: "round" });
        }
      }
  }

  draw(board: Board, tr: TraceResult, o: DrawOptions): void {
    this.drawBeams(tr, o.time, o.flash ?? 0);
    this.drawThings(board, tr, o);
    this.drawOver(board, o);
  }

  // --- beams ------------------------------------------------------------

  private drawBeams(tr: TraceResult, time: number, flash: number): void {
    const g = this.beams.clear();
    const h = this.cell / 2;
    const toPx = (vx: number, vy: number) => [this.ox + vx * h, this.oy + vy * h] as const;
    for (const s of tr.segments) {
      const [x1, y1] = toPx(s.x1, s.y1);
      const [x2, y2] = toPx(s.x2, s.y2);
      // Soft glow in the mixed colour underneath.
      g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: COLOR_HEX[s.color]!, width: this.cell * 0.22, alpha: 0.16, cap: "round" });
      // Each primary on its own line with its own pattern (colour-blind support):
      // red solid, green dashed, blue dotted. Side by side when they share a path.
      const parts = PRIMARIES.filter((p) => s.color & p);
      const horizontal = y1 === y2;
      if (parts.length === 3) {
        // White (all three primaries): a clean white core with the three patterns as thin lines inside it, so it
        // reads as one white beam, not rainbow noise. Red solid, green dashed, blue dotted still tell the primaries apart.
        const pw = Math.max(2, this.cell * 0.03);
        const gap = pw * 1.35;
        g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: COLOR_HEX[7]!, width: gap * 2 + pw + Math.max(3, this.cell * 0.04), alpha: 0.95, cap: "round" });
        parts.forEach((p, i) => {
          const off = (i - 1) * gap;
          const ax = horizontal ? x1 : x1 + off;
          const ay = horizontal ? y1 + off : y1;
          const bx = horizontal ? x2 : x2 + off;
          const by = horizontal ? y2 : y2 + off;
          drawPatternLine(g, ax, ay, bx, by, p, time, this.cell, pw, true);
        });
      } else {
        parts.forEach((p, i) => {
          const off = (i - (parts.length - 1) / 2) * Math.max(5, this.cell * 0.075);
          const ax = horizontal ? x1 : x1 + off;
          const ay = horizontal ? y1 + off : y1;
          const bx = horizontal ? x2 : x2 + off;
          const by = horizontal ? y2 : y2 + off;
          drawPatternLine(g, ax, ay, bx, by, p, time, this.cell);
        });
      }
      if (flash > 0) g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: colors.text, width: this.cell * (0.12 + 0.2 * flash), alpha: 0.7 * flash, cap: "round" });
    }
  }

  // --- sources, lanterns, pieces ----------------------------------------

  private drawThings(board: Board, tr: TraceResult, o: DrawOptions): void {
    const g = this.things.clear();
    const s = this.cell;
    const calm = reducedMotion();
    // Which primaries reach each piece's centre (segment ends are in half-cell units, centres on odd values).
    const hit = new Map<number, Color>();
    for (const sg of tr.segments)
      for (const [vx, vy] of [[sg.x1, sg.y1], [sg.x2, sg.y2]] as const) hit.set(vx * 1000 + vy, (hit.get(vx * 1000 + vy) ?? 0) | sg.color);

    for (const f of this.level.filters) {
      const { x, y } = this.centre(f.x, f.y);
      const col = COLOR_HEX[f.color]!;
      const fr = objectRadius(theme, s * 0.8, s * 0.8) / 2;
      g.roundRect(x - s * 0.4, y - s * 0.4, s * 0.8, s * 0.8, fr).fill({ color: col, alpha: 0.22 });
      g.roundRect(x - s * 0.4, y - s * 0.4, s * 0.8, s * 0.8, fr).stroke({ color: col, width: 3, alpha: 0.9 });
      g.moveTo(x - s * 0.4, y).lineTo(x + s * 0.4, y).stroke({ color: col, width: 2, alpha: 0.6 });
      g.moveTo(x, y - s * 0.4).lineTo(x, y + s * 0.4).stroke({ color: col, width: 2, alpha: 0.6 });
      drawSymbols(g, x, y, f.color, f.color, s * 0.4, true, col);
    }

    for (const src of this.level.sources) {
      const { x, y } = this.centre(src.x, src.y);
      const sr = objectRadius(theme, s * 0.72, s * 0.72);
      g.roundRect(x - s * 0.36 + 2, y - s * 0.36 + s * 0.06, s * 0.72, s * 0.72, sr).fill({ color: colors.ink, alpha: 0.6 });
      g.roundRect(x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, sr).fill(C.fixed);
      g.roundRect(x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, sr).fill({ color: COLOR_HEX[src.color]!, alpha: 0.12 });
      artRect(g, theme, x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, sr, COLOR_HEX[src.color]!, { fill: 0, width: 3 });
      g.moveTo(x - s * 0.36 + sr + 2, y - s * 0.36 + 4).lineTo(x + s * 0.36 - sr - 2, y - s * 0.36 + 4).stroke({ color: colors.text, width: 2, alpha: 0.4, cap: "round" });
      drawArrow(g, x, y, src.dir, s * 0.26, COLOR_HEX[src.color]!);
      drawSymbols(g, x, y, src.color, src.color, s * 0.5, true, COLOR_HEX[src.color]!);
    }

    this.level.lanterns.forEach((l, i) => {
      const { x, y } = this.centre(l.x, l.y);
      const r = s * 0.34;
      const col = COLOR_HEX[l.color]!;
      if (tr.lit[i]) {
        const pulse = 0.5 + 0.5 * Math.sin(o.time * 4);
        g.circle(x, y, r * (1.35 + 0.1 * pulse)).fill({ color: col, alpha: 0.2 });
        artCircle(g, theme, x, y, r, col, { fill: 1, width: 3 });
      } else {
        g.circle(x, y, r).fill(colors.ink);
        artCircle(g, theme, x, y, r, col, { fill: 0.06, glow: 1, width: 3 });
      }
      // Wrong colour arriving (an extra primary): a broken white ring.
      const extra = tr.received[i]! & ~l.color;
      if (extra) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + o.time;
          // moveTo first: an arc drawn after another shape is otherwise joined to the origin by a stray line (#175).
          g.moveTo(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7)).arc(x, y, r + 7, a, a + 0.4).stroke({ color: colors.text, width: 3 });
        }
      }
      drawSymbols(g, x, y, l.color, tr.received[i]!, s * 0.5, tr.lit[i]!, tr.lit[i] ? colors.ink : col);
    });

    board.forEach((p, i) => {
      const def = this.level.pieces[i]!;
      // Ease the displayed angle forward toward the real one.
      const target = targetAngle(p.rot);
      let diff = (((target - this.angles[i]!) % Math.PI) + Math.PI) % Math.PI;
      if (diff > Math.PI - 1e-3) diff = 0;
      const step = Math.min(diff, Math.max(diff * Math.min(1, o.dt * 22), o.dt * 4));
      this.angles[i] = diff < 0.01 || calm ? target : this.angles[i]! + step;

      const dragging = o.drag?.piece === i;
      const c = dragging ? { x: o.drag!.x, y: o.drag!.y } : this.centre(p.x, p.y);
      if (dragging) {
        const home = this.centre(p.x, p.y);
        g.roundRect(home.x - s * 0.4, home.y - s * 0.4, s * 0.8, s * 0.8, objectRadius(theme, s * 0.8, s * 0.8)).stroke({ color: colors.text, alpha: 0.25, width: 2 });
      }
      const lit = dragging ? 0 : (hit.get((2 * p.x + 1) * 1000 + (2 * p.y + 1)) ?? 0);
      drawPiece(g, c.x, c.y, s * (dragging ? 1.1 : 1), def.kind, def.mobility, this.angles[i]!, lit);
    });
  }

  private drawOver(board: Board, o: DrawOptions): void {
    const g = this.over.clear();
    const s = this.cell;
    const pulse = 0.5 + 0.5 * Math.sin(o.time * 6);
    if (o.drag) {
      const cell = this.cellAt(o.drag.x, o.drag.y);
      if (cell) {
        const p = board[o.drag.piece]!;
        const free = !(cell.x === p.x && cell.y === p.y) && isEmpty(this.level, board, cell.x, cell.y);
        const { x, y } = this.centre(cell.x, cell.y);
        g.roundRect(x - s / 2 + 3, y - s / 2 + 3, s - 6, s - 6, objectRadius(theme, s - 6, s - 6)).stroke({ color: free ? C.ok : C.bad, width: 4, alpha: 0.8 });
      }
    }
    if (o.hint) {
      const p = board[o.hint.piece];
      if (p) {
        const a = this.centre(p.x, p.y);
        g.roundRect(a.x - s / 2 + 2, a.y - s / 2 + 2, s - 4, s - 4, objectRadius(theme, s - 4, s - 4)).stroke({ color: C.hint, width: 5, alpha: 0.5 + 0.5 * pulse });
        if (o.hint.kind === "move") {
          const b = this.centre(o.hint.x, o.hint.y);
          g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: C.hint, width: 4, alpha: 0.6 });
          g.roundRect(b.x - s / 2 + 6, b.y - s / 2 + 6, s - 12, s - 12, objectRadius(theme, s - 12, s - 12)).stroke({ color: C.hint, width: 4, alpha: 0.5 + 0.5 * pulse });
        }
      }
    }
    if (o.hand) {
      const { x, y } = this.centre(o.hand.x, o.hand.y);
      const press = Math.max(0, Math.sin(o.time * 4));
      drawHand(g, x + s * 0.18, y + s * 0.2 + press * 8, s);
    }
  }
}

function targetAngle(rot: 0 | 1): number {
  // "/" runs bottom-left to top-right: -45 degrees in y-down screen space.
  return rot === 0 ? -Math.PI / 4 : Math.PI / 4;
}

function isEmpty(level: Level, board: Board, x: number, y: number): boolean {
  if (level.walls[y * level.width + x]) return false;
  if (level.sources.some((s) => s.x === x && s.y === y) || level.lanterns.some((l) => l.x === x && l.y === y)) return false;
  if (level.filters.some((f) => f.x === x && f.y === y)) return false;
  return !board.some((p) => p.x === x && p.y === y);
}

function drawPatternLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, p: Color, time: number, cell: number, width?: number, onWhite = false): void {
  const w = width ?? Math.max(3, cell * 0.055);
  // On the white core the colours are darkened so they stay visible against white.
  const col = onWhite ? darken(COLOR_HEX[p]!, 0.25) : COLOR_HEX[p]!;
  if (p === RED) {
    g.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: col, width: w, cap: "round" });
    return;
  }
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  // Patterns are anchored to world position, so segments join seamlessly.
  const along0 = x1 * Math.abs(ux) + y1 * Math.abs(uy);
  if (p === GREEN) {
    const period = Math.max(14, cell * 0.22);
    const dash = period * 0.6;
    const phase = (along0 + time * 20) % period;
    for (let t = -phase; t < len; t += period) {
      const a = Math.max(0, t);
      const b = Math.min(len, t + dash);
      if (b > a) g.moveTo(x1 + ux * a, y1 + uy * a).lineTo(x1 + ux * b, y1 + uy * b);
    }
    g.stroke({ color: col, width: w, cap: "butt" });
  } else if (p === BLUE) {
    const period = Math.max(10, cell * 0.14);
    const phase = (along0 + time * 20) % period;
    for (let t = period - phase; t < len; t += period) g.circle(x1 + ux * t, y1 + uy * t, w * (onWhite ? 0.62 : 0.75));
    g.fill(col);
  }
}

/** Primary symbols (red triangle, green square, blue circle) for colour-blind players. */
function drawSymbols(g: Graphics, x: number, y: number, want: Color, got: Color, size: number, filled: boolean, ink: string): void {
  const parts = PRIMARIES.filter((p) => want & p);
  const r = size * 0.11;
  const gap = r * 2.6;
  parts.forEach((p, i) => {
    const sx = x + (i - (parts.length - 1) / 2) * gap;
    const on = filled || (got & p) !== 0;
    if (p === RED) g.poly([sx, y - r, sx + r, y + r * 0.8, sx - r, y + r * 0.8]);
    else if (p === GREEN) g.rect(sx - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
    else g.circle(sx, y, r);
    if (on) g.fill(ink);
    else g.stroke({ color: ink, width: 2 });
  });
}

function drawArrow(g: Graphics, x: number, y: number, dir: Dir, len: number, color: string): void {
  const dx = [1, 0, -1, 0][dir]!;
  const dy = [0, 1, 0, -1][dir]!;
  const tipX = x + dx * len * 1.45;
  const tipY = y + dy * len * 1.45;
  const bx = x + dx * len * 0.9;
  const by = y + dy * len * 0.9;
  g.poly([tipX, tipY, bx - dy * len * 0.45, by + dx * len * 0.45, bx + dy * len * 0.45, by - dx * len * 0.45]).fill(color);
}

function drawPiece(g: Graphics, x: number, y: number, s: number, kind: "mirror" | "splitter", mobility: string, angle: number, lit: Color = 0): void {
  const t = s * 0.42;
  const litCol = lit ? COLOR_HEX[lit]! : undefined;
  // Cast shadow first, so every piece sits above the floor.
  if (mobility === "rotate") g.circle(x + 2, y + s * 0.07, t).fill({ color: colors.ink, alpha: 0.6 });
  else g.roundRect(x - t + 2, y - t + s * 0.07, t * 2, t * 2, objectRadius(theme, t * 2, t * 2)).fill({ color: colors.ink, alpha: 0.6 });
  if (mobility === "loose") {
    const r = objectRadius(theme, t * 2, t * 2);
    g.roundRect(x - t, y - t, t * 2, t * 2, r).fill(C.plate);
    artRect(g, theme, x - t, y - t, t * 2, t * 2, r, C.tileLoose, { fill: 0.12, glow: 1, width: 3 });
    g.moveTo(x - t + r + 2, y - t + 5).lineTo(x + t - r - 2, y - t + 5).stroke({ color: colors.text, width: 2, alpha: 0.5, cap: "round" });
  } else if (mobility === "rotate") {
    g.circle(x, y, t).fill(C.plate);
    artCircle(g, theme, x, y, t, C.tileRotate, { fill: 0.12, glow: 1, width: 3 });
    g.moveTo(x + Math.cos(Math.PI * 1.15) * (t - 4), y + Math.sin(Math.PI * 1.15) * (t - 4)).arc(x, y, t - 4, Math.PI * 1.15, Math.PI * 1.55).stroke({ color: colors.text, width: 2, alpha: 0.5, cap: "round" });
  } else {
    g.roundRect(x - t, y - t, t * 2, t * 2, objectRadius(theme, t * 2, t * 2) / 2).fill(C.fixed);
    artRect(g, theme, x - t, y - t, t * 2, t * 2, objectRadius(theme, t * 2, t * 2) / 2, C.fixedLine, { fill: 0, glow: 0, width: 2 });
    for (const [bx, by] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      g.circle(x + bx! * t * 0.72, y + by! * t * 0.72, s * 0.04).fill(C.bolt);
  }
  // Hit glow: a soft pool of the beam's colour under the mirror while light reaches it.
  if (litCol) {
    g.circle(x, y, t * 0.95).fill({ color: litCol, alpha: 0.2 });
    g.circle(x, y, t * 0.6).fill({ color: litCol, alpha: 0.2 });
  }
  const h = s * 0.4;
  const ex = Math.cos(angle) * h;
  const ey = Math.sin(angle) * h;
  // Normal of the bar, for a shadow edge on one side and a bright highlight on the other.
  const nx = -Math.sin(angle) * s * 0.05;
  const ny = Math.cos(angle) * s * 0.05;
  if (kind === "mirror") {
    g.moveTo(x - ex + nx * 1.4, y - ey + ny * 1.4).lineTo(x + ex + nx * 1.4, y + ey + ny * 1.4).stroke({ color: colors.ink, width: s * 0.09, cap: "round", alpha: 0.5 });
    g.moveTo(x - ex, y - ey).lineTo(x + ex, y + ey).stroke({ color: litCol ? mix(C.piece, litCol, 0.35) : C.piece, width: s * 0.1, cap: "round" });
    g.moveTo(x - ex - nx * 0.5, y - ey - ny * 0.5).lineTo(x + ex - nx * 0.5, y + ey - ny * 0.5).stroke({ color: COLOR_HEX[7], width: Math.max(1.5, s * 0.025), cap: "round", alpha: 0.8 });
  } else {
    // Splitter: a thinner, glassy line with a diamond core.
    g.moveTo(x - ex, y - ey).lineTo(x + ex, y + ey).stroke({ color: C.splitter, width: s * 0.06, cap: "round", alpha: 0.85 });
    const d = s * 0.09;
    g.poly([x, y - d, x + d, y, x, y + d, x - d, y]).fill(litCol ? mix(C.splitter, litCol, 0.4) : C.splitter);
  }
}

function drawHand(g: Graphics, x: number, y: number, s: number): void {
  const u = s * 0.12;
  g.roundRect(x - u * 0.45, y - u * 1.6, u * 0.9, u * 2.2, u * 0.45).fill({ color: colors.text, alpha: 0.95 });
  g.roundRect(x - u * 0.9, y, u * 2.2, u * 1.9, u * 0.6).fill({ color: colors.text, alpha: 0.95 });
  g.roundRect(x - u * 0.45, y - u * 1.6, u * 0.9, u * 2.2, u * 0.45).stroke({ color: colors.ink, width: 2 });
  g.roundRect(x - u * 0.9, y, u * 2.2, u * 1.9, u * 0.6).stroke({ color: colors.ink, width: 2 });
}
