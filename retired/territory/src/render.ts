import { displayStyle, drawGrain, drawPaperDisc, drawPaperRidge, paperEdge, shadowInk } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { RULES, type World } from "./sim/world";
import { theme } from "./theme";

export const MAP_WIDTH = 1280;

/**
 * Ownership colours carry game meaning (you / the rival / nobody), so they come from one table.
 * - player: the theme's primary (purple), the "you" colour everywhere in the design system.
 * - rival: materials.gold (olive yellow). Far from purple in hue (blue-violet vs yellow, which stays
 *   apart for red-green colour blindness) and lighter-than-sea enough to read on the pale background.
 * - neutral: materials.stone (grey), the only desaturated one.
 * Colour alone is not enough for colour-blind players, so towns and squads also differ by shape:
 * the player gets a triangle marker and round squads, the rival a diamond marker and diamond squads,
 * neutral towns have no marker. Every fill carries an ink outline.
 */
export const OWNER_COLORS = {
  player: theme.colors.primary,
  rival: theme.materials.gold!,
  neutral: theme.materials.stone!,
};
export const ownerColor = (owner: number): string => (owner === 0 ? OWNER_COLORS.player : owner === 1 ? OWNER_COLORS.rival : OWNER_COLORS.neutral);

/** Sea runs from the theme background to a slightly deeper tint of it. */
const SEA_TOP = theme.colors.bg;
const SEA_BOTTOM = theme.colors.surface;
const OUTLINE = theme.shape.outline;

/** Town radius in design pixels by size. */
export const townRadius = (size: number) => 26 + size * 8;

/** Draws the sea, islands, bridges, towns, squads and the drag line. */
export class MapView {
  readonly root = new Container();
  private readonly sea = new Graphics();
  private readonly board = new Container();
  private readonly land = new Graphics();
  private readonly dynamic = new Graphics();
  private readonly labels = new Container();
  private labelTexts: Text[] = [];
  private width = MAP_WIDTH;
  private time = 0;

  constructor(private readonly height: number) {
    this.board.addChild(this.land, this.dynamic, this.labels);
    this.root.addChild(this.sea, this.board);
  }

  get offsetX(): number {
    return (this.width - MAP_WIDTH) / 2;
  }

  setViewWidth(w: number): void {
    this.width = w;
    this.board.x = this.offsetX;
    // Paper sea: a flat ground, then three wavy sheets of deeper card (each with a soft offset shadow), then grain.
    const g = this.sea.clear();
    g.rect(0, 0, w, this.height).fill(SEA_TOP);
    const h = this.height;
    const deep = theme.materials.water!;
    drawPaperRidge(g, theme, 0, w, h * 0.5, h, 18, mix(SEA_TOP, deep, 0.3), 3);
    drawPaperRidge(g, theme, 0, w, h * 0.7, h, 16, mix(SEA_TOP, deep, 0.5), 8);
    drawPaperRidge(g, theme, 0, w, h * 0.86, h, 12, mix(SEA_BOTTOM, deep, 0.7), 14);
    drawGrain(g, theme, 0, 0, w, h, 9, 520);
  }

  /** Static land: islands and bridges. Call when a new map loads. */
  setWorld(w: World): void {
    const g = this.land.clear();
    for (const [a, b] of w.bridges) {
      const p = w.towns[a]!;
      const q = w.towns[b]!;
      // A strip of card laid on the sea: soft offset shadow, then the wood.
      g.moveTo(p.x + 3, p.y + 7).lineTo(q.x + 3, q.y + 7).stroke({ color: shadowInk(theme), width: 14, cap: "round", alpha: 0.16 });
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: theme.materials.wood!, width: 14, cap: "round" });
    }
    for (const t of w.towns) {
      const r = townRadius(t.size) + 22;
      // An island of two sheets: pale sand under green grass, each lifted off the sea by a soft offset shadow.
      g.ellipse(t.x + 4, t.y + 14, r, r * 0.8).fill({ color: shadowInk(theme), alpha: 0.1 });
      g.ellipse(t.x + 3, t.y + 10, r, r * 0.8).fill({ color: shadowInk(theme), alpha: 0.16 });
      g.ellipse(t.x, t.y + 4, r, r * 0.8).fill(theme.materials.sand!);
      g.ellipse(t.x, t.y, r - 8, r * 0.8 - 8).fill(theme.materials.grass!);
    }
    for (const t of this.labelTexts) t.destroy();
    this.labelTexts = w.towns.map((t) => {
      const txt = new Text({
        text: "",
        style: displayStyle(theme, 31 + t.size * 2, { fill: theme.colors.bg, stroke: { color: theme.colors.ink, width: 4 } }),
      });
      txt.anchor.set(0.5);
      txt.position.set(t.x, t.y);
      this.labels.addChild(txt);
      return txt;
    });
  }

  draw(w: World, dt: number, selected: number | null, drag: { x: number; y: number } | null, hover: number | null): void {
    this.time += dt;
    const ink = theme.colors.ink;
    const g = this.dynamic.clear();

    // Drag line from the selected town to the pointer.
    if (selected !== null && drag) {
      const s = w.towns[selected]!;
      const ok = hover !== null && w.connected(selected, hover);
      g.moveTo(s.x, s.y).lineTo(drag.x, drag.y).stroke({ color: ink, alpha: ok ? 1 : 0.4, width: 6, cap: "round" });
    }
    for (const t of w.towns) {
      const r = townRadius(t.size);
      if (t.id === selected) g.circle(t.x, t.y, r + 12 + Math.sin(this.time * 6) * 2).stroke({ color: ink, width: Math.max(4, OUTLINE) });
      if (selected !== null && t.id !== selected && w.connected(selected, t.id)) g.circle(t.x, t.y, r + 8).stroke({ color: ink, alpha: 0.6, width: 3 });
      // Light ring keeps the ownership colour apart from the island, then the ink outline.
      drawPaperDisc(g, theme, t.x, t.y, r + 3, theme.colors.bg);
      g.circle(t.x, t.y, r).fill(ownerColor(t.owner)).stroke({ color: paperEdge(ownerColor(t.owner)), width: 4 });
      // Roof shape for size: little houses ring.
      for (let k = 0; k < t.size + 2; k++) {
        const a = (k / (t.size + 2)) * Math.PI * 2 - Math.PI / 2;
        g.rect(t.x + Math.cos(a) * (r - 7) - 4, t.y + Math.sin(a) * (r - 7) - 4, 8, 8).fill({ color: ink, alpha: 0.35 });
      }
      const cap = RULES.capPerSize * t.size;
      if (t.owner !== -1 && t.troops >= cap) g.circle(t.x, t.y, r + 9).stroke({ color: theme.colors.danger, width: 4 });
      // Shape cue for ownership (not colour): triangle = you, diamond = rival.
      if (t.owner === 0) marker(g, t.x, t.y - r - 18, 11, "triangle");
      else if (t.owner === 1) marker(g, t.x, t.y - r - 18, 11, "diamond");
      const label = this.labelTexts[t.id];
      if (label && label.text !== String(t.troops)) label.text = String(t.troops);
    }
    for (const s of w.squads) {
      const a = w.towns[s.from]!;
      const b = w.towns[s.to]!;
      const x = a.x + (b.x - a.x) * s.t;
      const y = a.y + (b.y - a.y) * s.t;
      const r = 8 + Math.min(12, Math.sqrt(s.troops) * 1.6);
      if (s.owner === 1) g.poly(diamond(x, y, r + 3)).fill(ownerColor(s.owner)).stroke({ color: ink, width: 3 });
      else g.circle(x, y, r).fill(ownerColor(s.owner)).stroke({ color: ink, width: 3 });
    }
  }
}

/** Little ownership marker above a town (also used on the territory bar). */
export function marker(g: Graphics, x: number, y: number, s: number, shape: "triangle" | "diamond"): void {
  const pts = shape === "triangle" ? [x, y - s, x + s, y + s * 0.8, x - s, y + s * 0.8] : diamond(x, y, s);
  g.poly(pts).fill(shape === "triangle" ? OWNER_COLORS.player : OWNER_COLORS.rival).stroke({ color: theme.colors.ink, width: 3 });
}

function diamond(x: number, y: number, s: number): number[] {
  return [x, y - s, x + s, y, x, y + s, x - s, y];
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
