import { Container, Graphics } from "pixi.js";
import type { Body, PolygonShape } from "planck";
import { CHARGE, GROUND_Y, type Demolition, type Material } from "./sim/world";

export const PPM = 50;
/** Width of the play area in design pixels (25.6 m). Wider views centre it. */
export const ARENA_WIDTH = 1280;

const MAT_COLORS: Record<Material, { fill: string; line: string }> = {
  wood: { fill: "#d9a066", line: "#8f5a2b" },
  brick: { fill: "#b5483b", line: "#6e231b" },
  steel: { fill: "#8d99a6", line: "#4b5560" },
};

interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
}

/** Plain-shape renderer for a demolition attempt. */
export class SiteView {
  readonly root = new Container();
  readonly arena = new Container();
  private readonly sky = new Graphics();
  private readonly g = new Graphics();
  private readonly fx = new Graphics();
  private width = ARENA_WIDTH;
  private dust: Dust[] = [];
  private rings: Array<{ x: number; y: number; t: number }> = [];

  constructor(private readonly height: number) {
    this.arena.addChild(this.g, this.fx);
    this.root.addChild(this.sky, this.arena);
    this.drawSky();
  }

  setViewWidth(w: number): void {
    this.width = w;
    this.arena.x = (w - ARENA_WIDTH) / 2;
    this.drawSky();
  }

  /** Design-space point → world metres (for placing charges). */
  toWorld(px: number, py: number): { x: number; y: number } {
    return { x: (px - this.arena.x) / PPM, y: py / PPM };
  }

  draw(d: Demolition, charges: Array<{ x: number; y: number }>, dt: number, fuse = 0): void {
    for (const b of d.blasts) {
      this.rings.push({ x: b.x * PPM, y: b.y * PPM, t: 0 });
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 80 + Math.random() * 220;
        this.dust.push({ x: b.x * PPM, y: b.y * PPM, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 6 + Math.random() * 12, life: 1 + Math.random() * 0.8 });
      }
    }
    const g = this.g.clear();
    const gy = GROUND_Y * PPM;
    const lv = d.level;

    // Target zone: a hazard-striped strip plus a soft glow column.
    const tx0 = lv.target.x0 * PPM;
    const tx1 = lv.target.x1 * PPM;
    g.rect(tx0, gy - 110, tx1 - tx0, 110).fill({ color: "#ffd166", alpha: 0.13 });
    for (let x = tx0; x < tx1; x += 24) g.poly([x, gy, x + 12, gy, x + 24, gy + 10, x + 12, gy + 10]).fill("#222222");
    g.rect(tx0, gy, tx1 - tx0, 10).stroke({ color: "#ffd166", width: 2 });

    // Ground.
    g.rect(-2000, gy, 6000, this.height - gy + 50).fill("#6d8c3c");
    g.rect(-2000, gy, 6000, 6).fill("#8fb34f");
    for (let x = tx0; x < tx1; x += 24) g.poly([x, gy, x + 12, gy, x + 24, gy + 12, x + 12, gy + 12]).fill("#f4c430");

    this.drawCottage(g, d.cottage, lv.cottage.w, lv.cottage.h, d.cottageHit);

    for (const { body, spec } of d.blocks) {
      const c = MAT_COLORS[spec.m];
      const pts = poly(body);
      g.poly(pts, true).fill(c.fill).stroke({ color: c.line, width: 2 });
      if (spec.m === "brick") {
        // Mortar line through the middle.
        const a = body.getWorldPoint({ x: -spec.w / 2, y: 0 });
        const b = body.getWorldPoint({ x: spec.w / 2, y: 0 });
        g.moveTo(a.x * PPM, a.y * PPM).lineTo(b.x * PPM, b.y * PPM).stroke({ color: c.line, width: 1.5 });
      } else if (spec.m === "wood") {
        const a = body.getWorldPoint({ x: -spec.w / 2 + 0.08, y: -spec.h / 4 });
        const b = body.getWorldPoint({ x: spec.w / 2 - 0.08, y: -spec.h / 4 });
        g.moveTo(a.x * PPM, a.y * PPM).lineTo(b.x * PPM, b.y * PPM).stroke({ color: c.line, width: 1, alpha: 0.5 });
      }
    }

    // Placed charges (before the blast), with a blast-radius hint.
    if (!d.detonated) {
      for (const ch of charges) {
        const x = ch.x * PPM;
        const y = ch.y * PPM;
        g.circle(x, y, CHARGE.radius * PPM).fill({ color: "#ff5a36", alpha: 0.07 }).stroke({ color: "#ff5a36", width: 1.5, alpha: 0.35 });
        drawCharge(g, x, y, fuse > 0 && Math.floor(fuse * 10) % 2 === 0);
      }
    }
    this.updateFx(dt);
  }

  drawTrayCharge(g: Graphics, x: number, y: number): void {
    drawCharge(g, x, y, false);
  }

  private drawCottage(g: Graphics, body: Body, w: number, h: number, hit: boolean): void {
    const pts = poly(body);
    g.poly(pts, true).fill(hit ? "#d9b38c" : "#f2e3c6").stroke({ color: "#7a5c3a", width: 2 });
    const tl = body.getWorldPoint({ x: -w / 2 - 0.15, y: -h / 2 });
    const tr = body.getWorldPoint({ x: w / 2 + 0.15, y: -h / 2 });
    const apex = body.getWorldPoint({ x: 0, y: -h / 2 - 0.7 });
    g.poly([tl.x * PPM, tl.y * PPM, apex.x * PPM, apex.y * PPM, tr.x * PPM, tr.y * PPM]).fill(hit ? "#8a3324" : "#c0503a");
    const door = [
      body.getWorldPoint({ x: -0.15, y: h / 2 }),
      body.getWorldPoint({ x: -0.15, y: h / 2 - 0.55 }),
      body.getWorldPoint({ x: 0.15, y: h / 2 - 0.55 }),
      body.getWorldPoint({ x: 0.15, y: h / 2 }),
    ].flatMap((p) => [p.x * PPM, p.y * PPM]);
    g.poly(door).fill("#6b4423");
    const win = body.getWorldPoint({ x: -w / 2 + 0.35, y: -0.1 });
    g.rect(win.x * PPM - 7, win.y * PPM - 7, 14, 14).fill("#9ad1ff").stroke({ color: "#6b4423", width: 2 });
  }

  private drawSky(): void {
    const g = this.sky.clear();
    const bands = 12;
    for (let i = 0; i < bands; i++) g.rect(0, (this.height / bands) * i, this.width, this.height / bands + 1).fill(mix("#8ecae6", "#fbe7c6", i / (bands - 1)));
    for (const [cx, cy, r] of [[0.15, 0.2, 40], [0.55, 0.12, 55], [0.85, 0.25, 35]] as const) {
      const x = cx * this.width;
      const y = cy * this.height;
      g.circle(x, y, r).circle(x + r, y + 8, r * 0.75).circle(x - r, y + 10, r * 0.65).fill({ color: "#ffffff", alpha: 0.7 });
    }
  }

  private updateFx(dt: number): void {
    const g = this.fx.clear();
    this.rings = this.rings.filter((r) => (r.t += dt) < 0.45);
    for (const r of this.rings) {
      const k = r.t / 0.45;
      g.circle(r.x, r.y, CHARGE.radius * PPM * (0.3 + k)).stroke({ color: "#ffb347", width: 10 * (1 - k), alpha: 1 - k });
      g.circle(r.x, r.y, 30 * (1 - k)).fill({ color: "#fff3b0", alpha: 1 - k });
    }
    this.dust = this.dust.filter((p) => (p.life -= dt) > 0);
    for (const p of this.dust) {
      p.vx *= 1 - 2.5 * dt;
      p.vy = p.vy * (1 - 2.5 * dt) - 20 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.circle(p.x, p.y, p.r * (1.6 - p.life * 0.4)).fill({ color: "#a89f91", alpha: Math.min(0.55, p.life * 0.5) });
    }
  }
}

function drawCharge(g: Graphics, x: number, y: number, flash: boolean): void {
  g.roundRect(x - 11, y - 14, 22, 28, 5).fill(flash ? "#ffe066" : "#d62828").stroke({ color: "#5a0f0f", width: 2 });
  g.rect(x - 11, y - 4, 22, 5).fill("#f1faee");
  g.moveTo(x, y - 14).quadraticCurveTo(x + 6, y - 24, x + 2, y - 30).stroke({ color: "#333333", width: 2 });
  g.circle(x + 2, y - 31, 3).fill(flash ? "#ffffff" : "#ff9f1c");
}

function poly(body: Body): number[] {
  const out: number[] = [];
  const shape = body.getFixtureList()!.getShape() as PolygonShape;
  for (let i = 0; i < shape.m_count; i++) {
    const v = body.getWorldPoint(shape.m_vertices[i]!);
    out.push(v.x * PPM, v.y * PPM);
  }
  return out;
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
