import { darken, displayStyle, hatchRect, inkCircle, inkColour, inkPoly, inkRect, objectRadius } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { BOARD_AREA, geometryOf, tileRect, type TilePreview } from "./board";
import { formatNumber } from "./format";
import { BUILDINGS, veinTiles, type ColonyEvent, type ColonyState } from "./sim/economy";
import { theme } from "./theme";

/**
 * The colony view: a slab of rock with a board of tiles on it. Machines stand on tiles, ore veins are gold diamonds, power
 * lines run along the row and column of every Habitat, and each machine shows the multiplier its place gives it. While a
 * machine kind is picked, every tile shows what putting it there would add. Plain Graphics only.
 */

/** "#rrggbb" to the number the particle system wants. */
export const hexNum = (hex: string): number => parseInt(hex.slice(1), 16);

const M = theme.materials;
const COLORS = {
  rock: M.stone!,
  rockDark: darken(M.stone!, 0.5),
  ore: M.gold!,
  smelter: M.fire!,
  smelterChimney: darken(M.fire!, 0.5),
  habitat: M.glow!,
  drill: M.crystal!,
  drone: M.sand!,
  droneCore: darken(M.sand!, 0.7),
  light: theme.colors.text,
  meteor: M.fire!,
  good: theme.colors.positive,
  bad: theme.colors.danger,
};

/** The fill colour of each machine kind, in `BUILDINGS` order (shop rows and particles use it too). */
export const KIND_COLORS = [COLORS.drone, COLORS.smelter, COLORS.habitat, COLORS.drill];

/** What the board is showing besides the machines. */
export interface BoardMarks {
  /** Machine kind being placed (-1 = none): tiles show what it would add. */
  armed: number;
  /** One preview per tile for the armed kind (empty when none is armed). */
  previews: readonly (TilePreview | null)[];
  /** The tile the preview likes best, or -1. */
  best: number;
  /** The tile whose machine is selected, or -1. */
  selected: number;
  /** The tile a machine is being moved from, or -1. */
  moving: number;
  /** Can the player afford the armed kind now? (Unaffordable previews are shown dimmed.) */
  canPay: boolean;
}

export const NO_MARKS: BoardMarks = { armed: -1, previews: [], best: -1, selected: -1, moving: -1, canPay: true };

interface Pop {
  text: Text;
  vy: number;
  life: number;
}

const MAX_TILES = 48;

export class ColonyView {
  readonly root = new Container();
  private readonly stars = new Graphics();
  private readonly slab = new Graphics();
  private readonly tiles = new Graphics();
  private readonly lines = new Graphics();
  private readonly eventGfx = new Graphics();
  private readonly labels: Text[] = [];
  private readonly popLayer = new Container();
  private readonly pops: Pop[] = [];
  private slabKey = "";

  constructor() {
    this.drawStars();
    for (let i = 0; i < MAX_TILES; i++) {
      const t = new Text({ text: "", style: displayStyle(theme, 31, { stroke: { color: theme.colors.ink, width: 5 } }) });
      t.anchor.set(0.5);
      t.visible = false;
      this.labels.push(t);
    }
    this.root.addChild(this.stars, this.slab, this.tiles, this.lines, ...this.labels, this.eventGfx, this.popLayer);
  }

  /** Where the glint sits: out on an ellipse around the board, so it never hides a tile for long. */
  glintPosition(s: ColonyState, angle: number): { x: number; y: number } {
    const g = geometryOf(s);
    const cx = g.x + (g.cols * g.tile) / 2;
    const cy = g.y + (g.rows * g.tile) / 2;
    return { x: cx + Math.cos(angle) * (g.cols * g.tile * 0.5), y: cy + Math.sin(angle) * (g.rows * g.tile * 0.5) };
  }

  /** A "+N" pop that rises from a point. */
  popAt(x: number, y: number, label: string): void {
    let pop = this.pops.find((p) => p.life <= 0) ?? (this.pops.length >= 30 ? this.pops[0] : undefined);
    if (!pop) {
      const text = new Text({ text: "", style: displayStyle(theme, 32, { fill: theme.colors.accent, stroke: { color: theme.colors.ink, width: 5 } }) });
      text.anchor.set(0.5);
      this.popLayer.addChild(text);
      pop = { text, vy: 0, life: 0 };
      this.pops.push(pop);
    }
    pop.text.text = label;
    pop.text.position.set(x + (Math.random() - 0.5) * 30, y - 20);
    pop.text.alpha = 1;
    pop.text.visible = true;
    pop.life = 1;
    pop.vy = -90;
  }

  /** Draws the ore event: a glowing glint to tap near the board, or a pulsing ring and streaks for a meteor shower. */
  drawEvent(s: ColonyState, ev: ColonyEvent | null, time: number): void {
    const g = this.eventGfx.clear();
    if (!ev) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    if (ev.kind === "glint") {
      const { x, y } = this.glintPosition(s, ev.angle);
      const fade = Math.min(1, ev.left / 2);
      g.circle(x, y, 48 + pulse * 10).fill({ color: COLORS.ore, alpha: 0.2 * fade });
      g.circle(x, y, 30).fill({ color: COLORS.ore, alpha: 0.95 * fade }).stroke({ color: COLORS.light, width: 4, alpha: fade });
      g.poly([x, y - 16, x + 11, y, x, y + 16, x - 11, y]).fill({ color: COLORS.light, alpha: fade });
      return;
    }
    const geo = geometryOf(s);
    g.roundRect(geo.x - 14, geo.y - 14, geo.cols * geo.tile + 28, geo.rows * geo.tile + 28, 36).stroke({ color: COLORS.meteor, width: 7, alpha: 0.35 + 0.35 * pulse });
    for (let i = 0; i < 6; i++) {
      const x = BOARD_AREA.x + ((i * 97 + time * 220) % BOARD_AREA.w);
      const y = BOARD_AREA.y - 40 + ((i * 131 + time * 380) % (BOARD_AREA.h + 40));
      g.moveTo(x, y).lineTo(x - 26, y - 44).stroke({ color: COLORS.meteor, width: 4, alpha: 0.7 });
    }
  }

  draw(s: ColonyState, time: number, dt: number, marks: BoardMarks): void {
    const geo = geometryOf(s);
    const key = `${geo.cols}x${geo.rows}|${s.launches}`;
    if (key !== this.slabKey) {
      this.slabKey = key;
      this.drawSlab(s);
    }
    const veins = new Set(veinTiles(s.launches));
    const g = this.tiles.clear();
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    for (let i = 0; i < geo.cols * geo.rows; i++) {
      const r = tileRect(geo, i);
      const k = s.grid[i] ?? -1;
      const vein = veins.has(i);
      const pre = marks.armed >= 0 ? marks.previews[i] : null;
      // Tile floor: dark rock, gold-tinted on a vein, a machine-coloured wash under a machine.
      g.roundRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6, 10).fill({ color: vein ? COLORS.ore : COLORS.rockDark, alpha: vein ? 0.22 : 0.5 });
      if (k >= 0) g.roundRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6, 10).fill({ color: KIND_COLORS[k]!, alpha: 0.2 });
      g.roundRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6, 10).stroke({ color: vein ? COLORS.ore : COLORS.light, width: vein ? 3 : 1.5, alpha: vein ? 0.9 : 0.25 });
      if (vein) {
        // A gold diamond in the corner: the vein shows by shape as well as colour.
        const dx = r.x + r.w - 20;
        const dy = r.y + 20;
        g.poly([dx, dy - 11, dx + 8, dy, dx, dy + 11, dx - 8, dy]).fill(COLORS.ore).stroke({ color: COLORS.light, width: 1.5 });
      }
      if (k >= 0) this.drawMachine(g, k, r.x + r.w / 2, r.y + r.h / 2 - r.h * 0.08, r.w);
      // Highlights.
      if (marks.armed >= 0 && pre) {
        const good = pre.gain > 0;
        g.roundRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6, 10).fill({ color: good ? COLORS.good : COLORS.bad, alpha: marks.canPay ? 0.18 : 0.08 });
      }
      if (i === marks.best) g.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 12).stroke({ color: COLORS.light, width: 3 + pulse * 3 });
      if (i === marks.selected) g.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 12).stroke({ color: theme.colors.accent, width: 5 });
      if (i === marks.moving) g.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 12).stroke({ color: theme.colors.accent, width: 5, alpha: 0.5 + 0.5 * pulse });
      this.setLabel(i, s, r, k, pre, marks);
    }
    for (let i = geo.cols * geo.rows; i < MAX_TILES; i++) this.labels[i]!.visible = false;
    this.drawLines(s, geo, time);

    for (const p of this.pops) {
      if (p.life <= 0) continue;
      p.life -= dt * 1.2;
      p.text.y += p.vy * dt;
      p.text.alpha = Math.max(0, p.life);
      if (p.life <= 0) p.text.visible = false;
    }
  }

  /** One label per tile: while a kind is armed, the gain a placement would give; otherwise the multiplier of the machine standing there. */
  private setLabel(i: number, s: ColonyState, r: { x: number; y: number; w: number; h: number }, k: number, pre: TilePreview | null | undefined, marks: BoardMarks): void {
    const t = this.labels[i]!;
    let text = "";
    let fill: string = COLORS.light;
    if (marks.armed >= 0 && pre) {
      text = `${pre.gain >= 0 ? "+" : "-"}${formatNumber(Math.abs(pre.gain))}`;
      fill = pre.gain > 0 ? COLORS.good : COLORS.bad;
    } else if (k >= 0) {
      const m = s.layout.mult[i] ?? 0;
      text = `x${m.toFixed(1)}`;
      fill = m > 1.05 ? COLORS.good : m < 0.95 ? COLORS.bad : COLORS.light;
    }
    t.visible = text !== "";
    if (!t.visible) return;
    if (t.text !== text) t.text = text;
    t.style.fill = fill;
    t.position.set(r.x + r.w / 2, r.y + r.h - 20);
    t.scale.set(1);
    t.scale.set(Math.min(1, (r.w - 10) / t.width));
    t.alpha = marks.armed >= 0 && !marks.canPay ? 0.6 : 1;
  }

  /** A machine glyph, scaled to the tile. */
  private drawMachine(g: Graphics, kind: number, x: number, y: number, tile: number): void {
    const k = tile / 100;
    if (kind === 0) {
      g.circle(x, y, 17 * k).fill(COLORS.drone).stroke({ color: theme.colors.ink, width: 2 });
      g.circle(x, y, 7 * k).fill(COLORS.droneCore);
    } else if (kind === 1) {
      inkRect(g, theme, x - 17 * k, y - 15 * k, 34 * k, 30 * k, objectRadius(theme, 34, 30), COLORS.smelter, { width: 3, seed: 3 });
      inkRect(g, theme, x + 4 * k, y - 29 * k, 9 * k, 16 * k, 2, COLORS.smelterChimney, { width: 2.5, seed: 4 });
    } else if (kind === 2) {
      inkCircle(g, theme, x, y, 21 * k, COLORS.habitat, { width: 3, seed: 5 });
      g.circle(x, y, 7 * k).fill(COLORS.light);
    } else {
      inkPoly(g, theme, [x - 15 * k, y + 15 * k, x + 15 * k, y + 15 * k, x, y - 24 * k], COLORS.drill, { width: 3, seed: 6 });
    }
  }

  /** Power lines: a faint line along the row and column of every Habitat (the machines of other kinds on them are boosted). */
  private drawLines(s: ColonyState, geo: ReturnType<typeof geometryOf>, time: number): void {
    const g = this.lines.clear();
    s.grid.forEach((k, i) => {
      if (k < 0 || BUILDINGS[k]!.line <= 0) return;
      const r = tileRect(geo, i);
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const a = 0.18 + 0.1 * Math.sin(time * 3);
      g.moveTo(geo.x + 6, cy).lineTo(geo.x + geo.cols * geo.tile - 6, cy).stroke({ color: COLORS.habitat, width: 4, alpha: a });
      g.moveTo(cx, geo.y + 6).lineTo(cx, geo.y + geo.rows * geo.tile - 6).stroke({ color: COLORS.habitat, width: 4, alpha: a });
    });
  }

  private drawStars(): void {
    // Deterministic star field.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      this.stars.circle(rnd() * 1280, rnd() * 720, rnd() * 1.8 + 0.4).fill({ color: theme.colors.textMuted, alpha: 0.15 + rnd() * 0.4 });
    }
  }

  /** The rock the board is cut into: a lumpy slab behind the tiles, redrawn when the board changes size. */
  private drawSlab(s: ColonyState): void {
    const geo = geometryOf(s);
    const g = this.slab.clear();
    const w = geo.cols * geo.tile;
    const h = geo.rows * geo.tile;
    const cx = geo.x + w / 2;
    const cy = geo.y + h / 2;
    const pts: number[] = [];
    const n = 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      // A rounded rectangle (superellipse) with a fixed lumpy wobble, so every colony has the same rock.
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const e = 0.2;
      const rx = (w / 2 + 26) * Math.sign(c) * Math.abs(c) ** e;
      const ry = (h / 2 + 26) * Math.sign(sn) * Math.abs(sn) ** e;
      const lump = 1 + 0.025 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 7 + 2);
      pts.push(cx + rx * lump, cy + ry * lump);
    }
    inkPoly(g, theme, pts, COLORS.rock, { width: 5, seed: 17 });
    hatchRect(g, geo.x + w * 0.55, geo.y + h + 6, w * 0.4, 14, inkColour(theme, COLORS.rock), 0.5, 10, 2);
  }
}

/** A simple rocket for the launch screen. */
export function drawRocket(g: Graphics, x: number, y: number, flame: number): Graphics {
  return g
    .clear()
    .poly([x, y - 70, x + 24, y - 20, x + 24, y + 30, x - 24, y + 30, x - 24, y - 20])
    .fill(COLORS.light)
    .circle(x, y - 10, 10)
    .fill(COLORS.habitat)
    .poly([x - 24, y + 10, x - 44, y + 40, x - 24, y + 30])
    .fill(COLORS.smelter)
    .poly([x + 24, y + 10, x + 44, y + 40, x + 24, y + 30])
    .fill(COLORS.smelter)
    .poly([x - 14, y + 30, x + 14, y + 30, x, y + 50 + flame * 30])
    .fill(COLORS.ore);
}
