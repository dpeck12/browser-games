import { Rng } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import { TUNING, isLive, type OrbitState } from "./sim/orbit";

export const COLORS = {
  bg: "#0b0f24",
  planet: "#5b6cff",
  planetGlow: "#8f9bff",
  ring: "#2c3a7a",
  ringActive: "#4ad0ff",
  ship: "#ffffff",
  shipTrim: "#ffd166",
  debris: "#ff8a5b",
  comet: "#7cf3ff",
  warn: "#ff4d6d",
  dust: "#ffd166",
  shield: "#7cf3ff",
};

/** Plain-shape view of the simulation. No assets. */
export class WorldView {
  readonly root = new Container();
  private readonly stars = new Graphics();
  private readonly rings = new Graphics();
  private readonly things = new Graphics();
  private cx = 640;
  private cy = 360;

  constructor(
    private viewWidth: number,
    private readonly height: number,
  ) {
    this.root.addChild(this.stars, this.rings, this.things);
    this.setViewWidth(viewWidth);
  }

  setViewWidth(w: number): void {
    this.viewWidth = w;
    this.cx = w / 2;
    this.cy = this.height / 2 + 20;
    const rng = new Rng(9);
    this.stars.clear();
    for (let i = 0; i < 120; i++) {
      this.stars.circle(rng.range(0, w), rng.range(0, this.height), rng.range(0.8, 2.2)).fill({ color: "#ffffff", alpha: rng.range(0.15, 0.6) });
    }
  }

  /**
   * @param shipAngleOverride  draw the ship here instead of s.angle (title screen spin)
   * @param crashed            draw a burst at the ship
   */
  draw(s: OrbitState, time: number, crashed: boolean, shipAngleOverride?: number): void {
    const { cx, cy } = this;
    const g = this.rings.clear();
    // Planet.
    g.circle(cx, cy, 70).fill({ color: COLORS.planetGlow, alpha: 0.18 });
    g.circle(cx, cy, 58).fill(COLORS.planet);
    g.circle(cx - 16, cy - 16, 18).fill({ color: "#ffffff", alpha: 0.12 });
    TUNING.ringRadii.forEach((r, i) => {
      const active = i === s.ring;
      g.circle(cx, cy, r).stroke({ color: active ? COLORS.ringActive : COLORS.ring, width: active ? 4 : 3, alpha: active ? 0.7 : 1 });
    });

    const t = this.things.clear();
    const at = (ring: number, angle: number, offset = 0) => {
      const r = TUNING.ringRadii[ring]! + offset;
      return { x: cx + Math.cos(angle) * r, y: cy - Math.sin(angle) * r };
    };

    for (const d of s.dust) {
      const p = at(d.ring, d.angle);
      const fade = Math.min(1, (TUNING.dustLife - d.age) / 0.6);
      const k = 9 + Math.sin(time * 6 + d.angle * 3) * 2;
      t.poly([p.x, p.y - k, p.x + k * 0.7, p.y, p.x, p.y + k, p.x - k * 0.7, p.y]).fill({ color: COLORS.dust, alpha: fade });
    }

    for (const h of s.hazards) {
      const p = at(h.ring, h.angle);
      if (h.age < TUNING.telegraph) {
        // Warning: a pulsing red marker where it will appear, pointing along its path.
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 12));
        t.circle(p.x, p.y, 18).stroke({ color: COLORS.warn, width: 4, alpha: pulse });
        const dir = Math.sign(h.speed) || 1;
        const q = at(h.ring, h.angle + dir * 0.18);
        t.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: COLORS.warn, width: 4, alpha: pulse });
        continue;
      }
      const alpha = isLive(h) ? 1 : Math.max(0, (h.life - h.age) / TUNING.fadeOut) * 0.6;
      if (h.kind === "comet") {
        for (let i = 1; i <= 5; i++) {
          const q = at(h.ring, h.angle - Math.sign(h.speed) * i * 0.05);
          t.circle(q.x, q.y, TUNING.cometRadius * (1 - i * 0.15)).fill({ color: COLORS.comet, alpha: alpha * (0.5 - i * 0.08) });
        }
        t.circle(p.x, p.y, TUNING.cometRadius).fill({ color: COLORS.comet, alpha });
        t.circle(p.x, p.y, TUNING.cometRadius * 0.5).fill({ color: "#ffffff", alpha });
      } else {
        const r = TUNING.debrisRadius;
        const spin = time * 2 + h.angle * 5;
        const pts: number[] = [];
        for (let i = 0; i < 6; i++) {
          const a = spin + (i / 6) * Math.PI * 2;
          const rr = r * (i % 2 ? 0.8 : 1.05);
          pts.push(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
        }
        t.poly(pts).fill({ color: COLORS.debris, alpha });
      }
    }

    // Ship: a small arrow pointing along its orbit.
    const angle = shipAngleOverride ?? s.angle;
    const sx = cx + Math.cos(angle) * s.radius;
    const sy = cy - Math.sin(angle) * s.radius;
    if (crashed) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        t.moveTo(sx + Math.cos(a) * 10, sy + Math.sin(a) * 10)
          .lineTo(sx + Math.cos(a) * 30, sy + Math.sin(a) * 30)
          .stroke({ color: COLORS.shipTrim, width: 4 });
      }
      return;
    }
    const fx = -Math.sin(angle);
    const fy = -Math.cos(angle);
    const nx = -fy;
    const ny = fx;
    const L = 15;
    const W = 10;
    // Trail.
    for (let i = 1; i <= 4; i++) {
      const a = angle - i * 0.06;
      t.circle(cx + Math.cos(a) * s.radius, cy - Math.sin(a) * s.radius, 6 - i).fill({ color: COLORS.shipTrim, alpha: 0.5 - i * 0.1 });
    }
    t.poly([sx + fx * L, sy + fy * L, sx - fx * L * 0.6 + nx * W, sy - fy * L * 0.6 + ny * W, sx - fx * L * 0.2, sy - fy * L * 0.2, sx - fx * L * 0.6 - nx * W, sy - fy * L * 0.6 - ny * W]).fill(COLORS.ship);
    if (s.shield > 0) t.circle(sx, sy, 22).stroke({ color: COLORS.shield, width: 3, alpha: 0.4 + 0.4 * Math.sin(time * 15) });
  }

  /** Screen position of a point on a ring, for HUD hints. */
  ringPoint(ring: number, angle: number): { x: number; y: number } {
    const r = TUNING.ringRadii[ring]!;
    return { x: this.cx + Math.cos(angle) * r, y: this.cy - Math.sin(angle) * r };
  }
}
