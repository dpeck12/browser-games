import { Rng } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import { DEFAULT_SHIP, DEFAULT_TRAIL, itemById, trailColor, type ShipShape, type ShopItem } from "./shop";
import { TUNING, gateBlockedRings, isLive, type Hazard, type OrbitState } from "./sim/orbit";
import { theme } from "./theme";
import { DEFAULT_WORLD, worldById, type WorldDef } from "./worlds";

const { colors, materials } = theme;

/** Colours of the things on the playfield, all read from the theme (roles and materials). */
export const COLORS = {
  bg: colors.bg,
  ship: colors.text,
  shipTrim: colors.primary,
  /** Debris is made of fire; the red warning ring and the satellite light use the danger role. */
  debris: materials.fire!,
  comet: colors.accent,
  warn: colors.danger,
  dust: colors.primary,
  shield: colors.accent,
  satellitePanel: materials.metal!,
  satelliteBody: colors.text,
  holeHalo: materials.crystal!,
  holeCore: colors.ink,
  gate: materials.brick!,
  ink: colors.ink,
};

/** "#rrggbb" to the 0xrrggbb number that particles take. */
export function hexNum(hex: string): number {
  return parseInt(hex.slice(1), 16);
}
/** Per-frame drawing options: interpolated pose and effect state. */
export interface DrawFx {
  /** Seconds since the crash; set to draw the crash burst instead of the ship. */
  crashT?: number;
  /** 1 = normal; briefly above 1 right after a hop. */
  shipScale?: number;
  /** Draw the ship here instead of s.angle / s.radius (interpolation, title spin). */
  shipAngle?: number;
  shipRadius?: number;
  /** Interpolated hazard angle. */
  hazardAngle?: (h: Hazard) => number;
}

/** Ship outline as a flat polygon. (sx, sy) is the centre, (dirX, dirY) the unit heading, L and W the base length and half-width. */
export function shipPoints(shape: ShipShape, sx: number, sy: number, dirX: number, dirY: number, L: number, W: number): number[] {
  const k = shape === "dart" ? { l: 1.25, w: 0.7, rear: 0.7, notch: 0.05 } : shape === "wing" ? { l: 1.05, w: 1.45, rear: 0.8, notch: 0.4 } : { l: 1, w: 1, rear: 0.6, notch: 0.2 };
  const nx = -dirY;
  const ny = dirX;
  const l = L * k.l;
  const w = W * k.w;
  return [
    sx + dirX * l,
    sy + dirY * l,
    sx - dirX * l * k.rear + nx * w,
    sy - dirY * l * k.rear + ny * w,
    sx - dirX * l * k.notch,
    sy - dirY * l * k.notch,
    sx - dirX * l * k.rear - nx * w,
    sy - dirY * l * k.rear - ny * w,
  ];
}

/** Draws a ship of the given look, used by the world and by the hangar previews. */
export function drawShip(g: Graphics, ship: ShopItem, sx: number, sy: number, dirX: number, dirY: number, scale: number, alpha = 1): void {
  const L = 15 * scale;
  const W = 10 * scale;
  const hull = shipPoints(ship.shape ?? "arrow", sx, sy, dirX, dirY, L, W);
  // The ink outline goes down first so only its outer half shows around the hull.
  if (theme.shape.outline > 0) g.poly(hull).stroke({ color: COLORS.ink, width: theme.shape.outline, alpha, join: "round" });
  g.poly(hull).fill({ color: ship.color, alpha });
  // A small trim spot toward the nose.
  g.circle(sx + dirX * L * 0.15, sy + dirY * L * 0.15, 2.6 * scale).fill({ color: ship.accent, alpha });
}

/** Plain-shape view of the simulation. No assets. */
export class WorldView {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly stars = new Graphics();
  private readonly rings = new Graphics();
  private readonly things = new Graphics();
  private cx = 640;
  private cy = 360;
  private ship: ShopItem = itemById(DEFAULT_SHIP)!;
  private trail: ShopItem = itemById(DEFAULT_TRAIL)!;
  private world: WorldDef = worldById(DEFAULT_WORLD);

  constructor(
    private viewWidth: number,
    private readonly height: number,
  ) {
    this.root.addChild(this.bg, this.stars, this.rings, this.things);
    this.setViewWidth(viewWidth);
  }

  /** Chooses the equipped ship and trail (ids from the shop); unknown ids fall back to the defaults. */
  setLook(shipId: string, trailId: string): void {
    this.ship = itemById(shipId) ?? itemById(DEFAULT_SHIP)!;
    this.trail = itemById(trailId) ?? itemById(DEFAULT_TRAIL)!;
  }

  /** Chooses the background world (palette); unknown ids fall back to home. */
  setWorld(id: string): void {
    this.world = worldById(id);
    this.bg.clear().rect(0, 0, this.viewWidth, this.height).fill(this.world.bg);
  }

  setViewWidth(w: number): void {
    this.viewWidth = w;
    this.bg.clear().rect(0, 0, w, this.height).fill(this.world.bg);
    this.cx = w / 2;
    this.cy = this.height / 2 + 20;
    const rng = new Rng(9);
    this.stars.clear();
    for (let i = 0; i < 120; i++) {
      this.stars.circle(rng.range(0, w), rng.range(0, this.height), rng.range(0.8, 2.2)).fill({ color: colors.text, alpha: rng.range(0.15, 0.6) });
    }
  }

  draw(s: OrbitState, time: number, fx: DrawFx = {}): void {
    const { cx, cy } = this;
    const g = this.rings.clear();
    // Planet.
    const wd = this.world;
    g.circle(cx, cy, 70).fill({ color: wd.glow, alpha: 0.18 });
    g.circle(cx, cy, 58).stroke({ color: COLORS.ink, width: theme.shape.outline });
    g.circle(cx, cy, 58).fill(wd.planet);
    g.circle(cx - 16, cy - 16, 18).fill({ color: colors.text, alpha: 0.12 });
    TUNING.ringRadii.forEach((r, i) => {
      const active = i === s.ring;
      g.circle(cx, cy, r).stroke({ color: active ? wd.ringActive : wd.ring, width: active ? 4 : 3, alpha: active ? 0.7 : 1 });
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
      const hAngle = fx.hazardAngle ? fx.hazardAngle(h) : h.angle;
      const p = at(h.ring, hAngle);
      if (h.age < TUNING.telegraph && h.kind === "gate") {
        // The gate's two beams are announced on the rings they will block.
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 12));
        for (const r of gateBlockedRings(h)) {
          const q = at(r, hAngle);
          t.circle(q.x, q.y, 18).stroke({ color: COLORS.warn, width: 4, alpha: pulse });
        }
        continue;
      }
      if (h.age < TUNING.telegraph) {
        // Warning: a pulsing red marker where it will appear, pointing along its path.
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 12));
        t.circle(p.x, p.y, 18).stroke({ color: COLORS.warn, width: 4, alpha: pulse });
        const dir = Math.sign(h.speed) || 1;
        const q = at(h.ring, hAngle + dir * 0.18);
        t.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: COLORS.warn, width: 4, alpha: pulse });
        continue;
      }
      const alpha = isLive(h) ? 1 : Math.max(0, (h.life - h.age) / TUNING.fadeOut) * 0.6;
      if (h.kind === "satellite") {
        const ang = hAngle + Math.PI / 2;
        const ux = Math.cos(ang);
        const uy = -Math.sin(ang);
        const r = TUNING.satelliteRadius;
        // Two solar panels along the orbit direction and a body in the middle.
        for (const side of [-1, 1]) {
          const px = p.x + ux * side * r * 0.62;
          const py = p.y + uy * side * r * 0.62;
          const panel = [px - uy * 8 + ux * 8, py + ux * 8 + uy * 8, px - uy * 8 - ux * 8, py + ux * 8 - uy * 8, px + uy * 8 - ux * 8, py - ux * 8 - uy * 8, px + uy * 8 + ux * 8, py - ux * 8 + uy * 8];
          t.poly(panel).stroke({ color: COLORS.ink, width: theme.shape.outline, alpha, join: "round" });
          t.poly(panel).fill({ color: COLORS.satellitePanel, alpha });
        }
        t.circle(p.x, p.y, 11).stroke({ color: COLORS.ink, width: theme.shape.outline, alpha });
        t.circle(p.x, p.y, 11).fill({ color: COLORS.satelliteBody, alpha }).circle(p.x, p.y, 5).fill({ color: COLORS.warn, alpha });
      } else if (h.kind === "hole") {
        const spin = time * 3;
        const rz = TUNING.holePullArc * TUNING.ringRadii[h.ring]!;
        // Gravity well: a faint halo showing where the ship is slowed.
        t.circle(p.x, p.y, rz).stroke({ color: COLORS.holeHalo, width: 2, alpha: 0.3 * alpha });
        for (let i = 0; i < 3; i++) {
          const a0 = spin + (i * Math.PI * 2) / 3;
          // moveTo first: the circle drawn just before would otherwise be joined to this arc through the origin (#175).
          t.moveTo(p.x + Math.cos(a0) * 24, p.y + Math.sin(a0) * 24).arc(p.x, p.y, 24, a0, a0 + 1.2).stroke({ color: COLORS.holeHalo, width: 4, alpha });
        }
        t.circle(p.x, p.y, TUNING.holeRadius).fill({ color: COLORS.holeCore, alpha });
        t.circle(p.x, p.y, TUNING.holeRadius).stroke({ color: COLORS.holeHalo, width: 2, alpha });
      } else if (h.kind === "gate") {
        const rings = gateBlockedRings(h);
        // Faint guide across every ring so the opening reads; bright beams on the blocked ones.
        const inner = at(0, hAngle, -26);
        const outer = at(TUNING.ringRadii.length - 1, hAngle, 26);
        t.moveTo(inner.x, inner.y).lineTo(outer.x, outer.y).stroke({ color: COLORS.gate, width: 2, alpha: 0.2 * alpha });
        for (const r of rings) {
          const a0 = at(r, hAngle, -24);
          const a1 = at(r, hAngle, 24);
          t.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y).stroke({ color: COLORS.gate, width: 14, alpha: 0.25 * alpha, cap: "round" });
          t.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y).stroke({ color: colors.text, width: 5, alpha, cap: "round" });
          t.circle(a0.x, a0.y, 6).fill({ color: COLORS.gate, alpha }).circle(a1.x, a1.y, 6).fill({ color: COLORS.gate, alpha });
        }
      } else if (h.kind === "comet") {
        for (let i = 1; i <= 5; i++) {
          const q = at(h.ring, hAngle - Math.sign(h.speed) * i * 0.05);
          t.circle(q.x, q.y, TUNING.cometRadius * (1 - i * 0.15)).fill({ color: COLORS.comet, alpha: alpha * (0.5 - i * 0.08) });
        }
        t.circle(p.x, p.y, TUNING.cometRadius).fill({ color: COLORS.comet, alpha });
        t.circle(p.x, p.y, TUNING.cometRadius * 0.5).fill({ color: colors.text, alpha });
      } else {
        const r = TUNING.debrisRadius;
        const spin = time * 2 + hAngle * 5;
        const pts: number[] = [];
        for (let i = 0; i < 6; i++) {
          const a = spin + (i / 6) * Math.PI * 2;
          const rr = r * (i % 2 ? 0.8 : 1.05);
          pts.push(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
        }
        t.poly(pts).stroke({ color: COLORS.ink, width: theme.shape.outline, alpha, join: "round" });
        t.poly(pts).fill({ color: COLORS.debris, alpha });
      }
    }

    // Ship: a small arrow pointing along its orbit.
    const angle = fx.shipAngle ?? s.angle;
    const radius = fx.shipRadius ?? s.radius;
    const sx = cx + Math.cos(angle) * radius;
    const sy = cy - Math.sin(angle) * radius;
    if (fx.crashT !== undefined) {
      // Expanding, fading ring of spokes (particles add the debris).
      const k = Math.min(1, fx.crashT / 0.5);
      const out = 1 - (1 - k) * (1 - k);
      const alpha = 1 - k * 0.85;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        t.moveTo(sx + Math.cos(a) * (10 + out * 24), sy + Math.sin(a) * (10 + out * 24))
          .lineTo(sx + Math.cos(a) * (30 + out * 46), sy + Math.sin(a) * (30 + out * 46))
          .stroke({ color: COLORS.shipTrim, width: 4, alpha });
      }
      t.circle(sx, sy, 14 + out * 60).stroke({ color: colors.text, width: 3, alpha: (1 - k) * 0.8 });
      return;
    }
    const dirX = -Math.sin(angle);
    const dirY = -Math.cos(angle);
    const scale = fx.shipScale ?? 1;
    // Trail: four dots, or a longer fading tail for the ghost trail.
    const dots = this.trail.trailStyle === "ghost" ? 9 : 4;
    const gap = this.trail.trailStyle === "ghost" ? 0.045 : 0.06;
    for (let i = 1; i <= dots; i++) {
      const a = angle - i * gap;
      const fade = this.trail.trailStyle === "ghost" ? 0.55 * (1 - i / (dots + 1)) : 0.5 - i * 0.1;
      t.circle(cx + Math.cos(a) * radius, cy - Math.sin(a) * radius, Math.max(1.5, (this.trail.trailStyle === "ghost" ? 7 : 6) - i * (this.trail.trailStyle === "ghost" ? 0.55 : 1)))
        .fill({ color: trailColor(this.trail, i, time), alpha: fade });
    }
    drawShip(t, this.ship, sx, sy, dirX, dirY, scale);
    if (s.shield > 0) t.circle(sx, sy, 22).stroke({ color: COLORS.shield, width: 3, alpha: 0.4 + 0.4 * Math.sin(time * 15) });
  }

  /** Screen position of the ship at (radius, angle), for effects. */
  shipPoint(radius: number, angle: number): { x: number; y: number } {
    return { x: this.cx + Math.cos(angle) * radius, y: this.cy - Math.sin(angle) * radius };
  }

  /** Screen position of a point on a ring, for HUD hints. */
  ringPoint(ring: number, angle: number): { x: number; y: number } {
    const r = TUNING.ringRadii[ring]!;
    return { x: this.cx + Math.cos(angle) * r, y: this.cy - Math.sin(angle) * r };
  }
}
