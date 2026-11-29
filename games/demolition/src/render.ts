import { darken, drawGrain, drawPaperRidge, mix, type GameTheme } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import type { Body, PolygonShape } from "planck";
import { CHARGE, GROUND_Y, type Demolition, type Material } from "./sim/world";

export const PPM = 50;
/** Width of the play area in design pixels (25.6 m). Wider views centre it. */
export const ARENA_WIDTH = 1280;

/**
 * Block fills from theme materials. Wood and brick are both warm reds in this theme, so brick is darkened and
 * each type also carries its own pattern (grain, mortar, brace) drawn in `draw`, not colour alone.
 */
function blockFill(theme: GameTheme, m: Material): string {
  if (m === "wood") return theme.materials.wood!;
  if (m === "brick") return darken(theme.materials.brick!, 0.3);
  return theme.materials.metal!;
}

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

  constructor(
    private readonly height: number,
    private readonly theme: GameTheme,
  ) {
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
    const th = this.theme;
    const ink = th.colors.ink;
    const ol = th.shape.outline;

    // Ground: grass over darker earth, ink outline on top.
    const grass = th.materials.grass!;
    // Paper ground: a soft offset shadow of the grass sheet on the earth sheet below it, no outline.
    g.rect(-2000, gy, 6000, this.height - gy + 50).fill(darken(grass, 0.35));
    g.rect(-2000, gy + 6, 6000, 30).fill({ color: ink, alpha: 0.18 });
    g.rect(-2000, gy, 6000, 30).fill(grass);

    // Target zone: soft column plus a hatched pad (white and ink stripes) on the ground.
    const tx0 = lv.target.x0 * PPM;
    const tx1 = lv.target.x1 * PPM;
    g.rect(tx0, gy - 110, tx1 - tx0, 110).fill({ color: th.colors.accent, alpha: 0.16 });
    g.rect(tx0, gy, tx1 - tx0, 22).fill(th.colors.onPrimary);
    for (let x = tx0; x < tx1 - 1; x += 24) {
      const xa = Math.min(x + 12, tx1);
      const xb = Math.min(x + 24, tx1);
      g.poly([x, gy, xa, gy, xb, gy + 22, xa, gy + 22]).fill(ink);
    }
    g.moveTo(tx0, gy - 110).lineTo(tx0, gy).moveTo(tx1, gy - 110).lineTo(tx1, gy).stroke({ color: th.colors.accent, width: 3 });

    this.drawCottage(g, d.cottage, lv.cottage.w, lv.cottage.h, d.cottageHit);

    const bol = Math.max(2, Math.round(ol * 0.6)); // blocks are only about 40 units wide, so a thin cut edge
    for (const { body, spec } of d.blocks) {
      const pts = poly(body);
      const fill = blockFill(th, spec.m);
      // A cut block of card: soft offset shadow, the fill, and a darker cut edge (never an ink outline).
      g.poly(pts.map((v, i) => v + (i % 2 ? 6 : 3)), true).fill({ color: ink, alpha: 0.14 });
      g.poly(pts, true).fill(fill).stroke({ color: darken(fill, 0.3), width: bol, join: "round" });
      const at = (x: number, y: number) => {
        const p = body.getWorldPoint({ x, y });
        return [p.x * PPM, p.y * PPM] as const;
      };
      const light = { color: th.colors.onPrimary, width: 2, alpha: 0.55 };
      if (spec.m === "brick") {
        // Mortar: a horizontal joint and a vertical joint on the top half.
        const a = at(-spec.w / 2 + 0.06, 0);
        const b = at(spec.w / 2 - 0.06, 0);
        g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke(light);
        const t1 = at(0, -spec.h / 2 + 0.05);
        const t2 = at(0, 0);
        g.moveTo(t1[0], t1[1]).lineTo(t2[0], t2[1]).stroke(light);
      } else if (spec.m === "wood") {
        for (const k of [-0.22, 0.22]) {
          const a = at(-spec.w / 2 + 0.1, spec.h * k);
          const b = at(spec.w / 2 - 0.1, spec.h * k);
          g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ color: darken(fill, 0.4), width: 2, alpha: 0.8 });
        }
      } else {
        // Steel: cross brace.
        const c1 = at(-spec.w / 2 + 0.08, -spec.h / 2 + 0.08);
        const c2 = at(spec.w / 2 - 0.08, spec.h / 2 - 0.08);
        const c3 = at(spec.w / 2 - 0.08, -spec.h / 2 + 0.08);
        const c4 = at(-spec.w / 2 + 0.08, spec.h / 2 - 0.08);
        g.moveTo(c1[0], c1[1]).lineTo(c2[0], c2[1]).moveTo(c3[0], c3[1]).lineTo(c4[0], c4[1]).stroke(light);
      }
    }

    // Placed charges (before the blast), with a blast-radius hint.
    if (!d.detonated) {
      for (const ch of charges) {
        const x = ch.x * PPM;
        const y = ch.y * PPM;
        g.circle(x, y, CHARGE.radius * PPM).fill({ color: th.materials.fire!, alpha: 0.1 }).stroke({ color: th.materials.fire!, width: 2, alpha: 0.6 });
        drawCharge(g, th, x, y, fuse > 0 && Math.floor(fuse * 10) % 2 === 0);
      }
    }
    this.updateFx(dt);
  }

  drawTrayCharge(g: Graphics, x: number, y: number): void {
    drawCharge(g, this.theme, x, y, false);
  }

  private drawCottage(g: Graphics, body: Body, w: number, h: number, hit: boolean): void {
    const th = this.theme;
    const ink = th.colors.ink;
    const ol = th.shape.outline;
    const P = (x: number, y: number) => {
      const p = body.getWorldPoint({ x, y });
      return [p.x * PPM, p.y * PPM] as const;
    };
    const wall = hit ? darken(th.colors.onPrimary, 0.3) : th.colors.onPrimary;
    g.poly(poly(body).map((v, i) => v + (i % 2 ? 7 : 4)), true).fill({ color: ink, alpha: 0.14 });
    g.poly(poly(body), true).fill(wall).stroke({ color: darken(wall, 0.3), width: 3, join: "round" });
    const tl = P(-w / 2 - 0.15, -h / 2);
    const tr = P(w / 2 + 0.15, -h / 2);
    const apex = P(0, -h / 2 - 0.7);
    g.poly([tl[0], tl[1], apex[0], apex[1], tr[0], tr[1]]).fill(hit ? darken(th.colors.danger, 0.4) : th.colors.danger).stroke({ color: darken(th.colors.danger, 0.4), width: 3, join: "round" });
    const door = [P(-0.15, h / 2), P(-0.15, h / 2 - 0.55), P(0.15, h / 2 - 0.55), P(0.15, h / 2)].flatMap((p) => [p[0], p[1]]);
    g.poly(door).fill(darken(th.materials.wood!, 0.45)).stroke({ color: ink, width: 3 });
    const win = P(-w / 2 + 0.35, -0.1);
    g.roundRect(win[0] - 9, win[1] - 9, 18, 18, 4).fill(th.colors.bg).stroke({ color: ink, width: 3 });
  }

  private drawSky(): void {
    const g = this.sky.clear();
    const th = this.theme;
    g.rect(0, 0, this.width, this.height).fill(th.colors.bg);
    // Paper sky: two far hills of card behind the ground, cloud sheets with soft offset shadows, fine grain.
    const gy = GROUND_Y * PPM;
    drawPaperRidge(g, th, 0, this.width, gy - 150, gy, 24, mix(th.colors.bg, th.materials.grass!, 0.3), 4);
    drawPaperRidge(g, th, 0, this.width, gy - 80, gy, 18, mix(th.colors.bg, th.materials.grass!, 0.55), 9);
    for (const [cx, cy, r] of [[0.15, 0.2, 40], [0.55, 0.12, 55], [0.85, 0.25, 35]] as const) {
      const x = cx * this.width;
      const y = cy * this.height;
      g.circle(x + 4, y + 12, r).circle(x + r + 4, y + 18, r * 0.75).circle(x - r + 4, y + 20, r * 0.65).fill({ color: th.colors.ink, alpha: 0.12 });
      g.circle(x, y, r).circle(x + r, y + 8, r * 0.75).circle(x - r, y + 10, r * 0.65).fill(th.colors.onPrimary);
    }
    drawGrain(g, th, 0, 0, this.width, this.height, 7, 520);
  }

  private updateFx(dt: number): void {
    const g = this.fx.clear();
    this.rings = this.rings.filter((r) => (r.t += dt) < 0.45);
    for (const r of this.rings) {
      const k = r.t / 0.45;
      g.circle(r.x, r.y, CHARGE.radius * PPM * (0.3 + k)).stroke({ color: this.theme.materials.fire!, width: 10 * (1 - k), alpha: 1 - k });
      g.circle(r.x, r.y, 30 * (1 - k)).fill({ color: this.theme.colors.onPrimary, alpha: 1 - k });
    }
    this.dust = this.dust.filter((p) => (p.life -= dt) > 0);
    for (const p of this.dust) {
      p.vx *= 1 - 2.5 * dt;
      p.vy = p.vy * (1 - 2.5 * dt) - 20 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.circle(p.x, p.y, p.r * (1.6 - p.life * 0.4)).fill({ color: this.theme.colors.textMuted, alpha: Math.min(0.55, p.life * 0.5) });
    }
  }
}

function drawCharge(g: Graphics, th: GameTheme, x: number, y: number, flash: boolean): void {
  const ink = th.colors.ink;
  g.roundRect(x - 12, y - 14, 24, 28, 7).fill(flash ? th.materials.gold! : th.colors.danger).stroke({ color: ink, width: 3 });
  g.rect(x - 9, y - 4, 18, 6).fill(th.colors.onPrimary);
  g.moveTo(x, y - 14).quadraticCurveTo(x + 6, y - 24, x + 2, y - 30).stroke({ color: ink, width: 3 });
  g.circle(x + 2, y - 31, 4).fill(flash ? th.colors.onPrimary : th.materials.fire!).stroke({ color: ink, width: 2 });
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
