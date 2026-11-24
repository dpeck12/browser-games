import { Container, Graphics, Text } from "pixi.js";
import { RULES, type World } from "./sim/world";

export const MAP_WIDTH = 1280;
export const PLAYER_COLOR = "#3a86ff";
const NEUTRAL = "#b8b0a2";
const SEA_TOP = "#1d5c7a";
const SEA_BOTTOM = "#0e3a52";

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
    const g = this.sea.clear();
    for (let i = 0; i < 10; i++) g.rect(0, (this.height / 10) * i, w, this.height / 10 + 1).fill(mix(SEA_TOP, SEA_BOTTOM, i / 9));
  }

  /** Static land: islands and bridges. Call when a new map loads. */
  setWorld(w: World): void {
    const g = this.land.clear();
    for (const [a, b] of w.bridges) {
      const p = w.towns[a]!;
      const q = w.towns[b]!;
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: "#6b4f32", width: 16, cap: "round" });
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: "#a37a4f", width: 9, cap: "round" });
    }
    for (const t of w.towns) {
      const r = townRadius(t.size) + 22;
      g.ellipse(t.x, t.y + 6, r + 6, r * 0.8 + 6).fill({ color: "#ffffff", alpha: 0.08 });
      g.ellipse(t.x, t.y + 4, r, r * 0.8).fill("#e9d8a6");
      g.ellipse(t.x, t.y, r - 8, r * 0.8 - 8).fill("#8cb369");
    }
    for (const t of this.labelTexts) t.destroy();
    this.labelTexts = w.towns.map((t) => {
      const txt = new Text({
        text: "",
        style: { fill: "#ffffff", fontFamily: "system-ui, sans-serif", fontSize: 22 + t.size * 2, fontWeight: "800", stroke: { color: "#00000088", width: 4 } },
      });
      txt.anchor.set(0.5);
      txt.position.set(t.x, t.y);
      this.labels.addChild(txt);
      return txt;
    });
  }

  draw(w: World, rivalColor: string, dt: number, selected: number | null, drag: { x: number; y: number } | null, hover: number | null): void {
    this.time += dt;
    const color = (o: number) => (o === 0 ? PLAYER_COLOR : o === 1 ? rivalColor : NEUTRAL);
    const g = this.dynamic.clear();

    // Drag line from the selected town to the pointer.
    if (selected !== null && drag) {
      const s = w.towns[selected]!;
      const ok = hover !== null && w.connected(selected, hover);
      g.moveTo(s.x, s.y).lineTo(drag.x, drag.y).stroke({ color: ok ? "#ffffff" : "#ffffff66", width: 6, cap: "round" });
    }
    for (const t of w.towns) {
      const r = townRadius(t.size);
      if (t.id === selected) g.circle(t.x, t.y, r + 10 + Math.sin(this.time * 6) * 2).stroke({ color: "#ffffff", width: 4 });
      if (selected !== null && t.id !== selected && w.connected(selected, t.id)) g.circle(t.x, t.y, r + 6).stroke({ color: "#ffffffaa", width: 3 });
      g.circle(t.x, t.y, r).fill(color(t.owner)).stroke({ color: "#00000055", width: 3 });
      // Roof shape for size: little houses ring.
      for (let k = 0; k < t.size + 2; k++) {
        const a = (k / (t.size + 2)) * Math.PI * 2 - Math.PI / 2;
        g.rect(t.x + Math.cos(a) * (r - 7) - 4, t.y + Math.sin(a) * (r - 7) - 4, 8, 8).fill("#00000033");
      }
      const cap = RULES.capPerSize * t.size;
      if (t.owner !== -1 && t.troops >= cap) g.circle(t.x, t.y, r + 3).stroke({ color: "#ffd166", width: 3 });
      const label = this.labelTexts[t.id];
      if (label && label.text !== String(t.troops)) label.text = String(t.troops);
    }
    for (const s of w.squads) {
      const a = w.towns[s.from]!;
      const b = w.towns[s.to]!;
      const x = a.x + (b.x - a.x) * s.t;
      const y = a.y + (b.y - a.y) * s.t;
      const r = 7 + Math.min(12, Math.sqrt(s.troops) * 1.6);
      g.circle(x, y, r).fill(color(s.owner)).stroke({ color: "#ffffff", width: 2 });
    }
  }
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
