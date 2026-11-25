import { darken, objectRadius } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import { theme } from "./theme";
import {
  TUNING,
  enemyPos,
  slotAngle,
  slotPos,
  waveLanes,
  type BattleState,
  type EnemyKind,
  type MapDef,
  type TowerKind,
} from "./sim/battle";

const M = theme.materials;
const C = theme.colors;
const OUTLINE = theme.shape.outline;

/**
 * One strong colour per type, so a busy phone screen still reads. Enemies use the hazard red and cool or pale materials,
 * towers use the warm and bright materials, so the two sets never share a hue; shapes (see drawTower) separate them further.
 */
export const ENEMY_COLOR: Record<EnemyKind, string> = {
  grunt: C.danger,
  runner: M.gold!,
  brute: M.glow!,
  armored: M.metal!,
  splitter: M.bone!,
};
export const TOWER_COLOR: Record<TowerKind, string> = {
  cannon: M.wood!,
  frost: M.water!,
  bolt: M.slime!,
  mortar: M.fire!,
  pulse: M.crystal!,
};

export interface DrawOptions {
  time: number;
  /** Slot highlighted for building, or -1. */
  selected: number;
  /** Show the next wave's lanes (build phase). */
  showNext: boolean;
  /** Empty slot to pulse as the tutorial's "tap here", or -1. */
  guide?: number;
}

/** How long an enemy stays white after being hit, in seconds. */
const HIT_FLASH = 0.09;

/** Draws the battlefield with plain Graphics. Sim units map to design pixels via `scale`. */
export class FieldView {
  readonly root = new Container();
  private readonly ground = new Graphics();
  private readonly arcs = new Graphics();
  private readonly units = new Graphics();
  private readonly fx = new Graphics();
  private cx = 640;
  private cy = 372;
  private k = 1;
  /** Last seen hp and flash expiry per enemy id, for hit flashes. */
  private seen = new Map<number, { hp: number; until: number }>();

  constructor(private map: MapDef) {
    this.root.addChild(this.ground, this.arcs, this.units, this.fx);
  }

  /** Switches to another map: its lanes are drawn on the ground. */
  setMap(map: MapDef): void {
    if (map === this.map) return;
    this.map = map;
    this.drawGround();
  }

  setLayout(cx: number, cy: number, scale: number): void {
    this.cx = cx;
    this.cy = cy;
    this.k = scale;
    this.root.position.set(cx, cy);
    this.drawGround();
  }

  /** Screen (design) position of a slot. */
  slotScreen(s: BattleState, slot: number): { x: number; y: number } {
    const p = slotPos(s, slot);
    return { x: this.cx + p.x * this.k, y: this.cy + p.y * this.k };
  }

  /** Design pixels per sim unit. */
  get scale(): number {
    return this.k;
  }

  get center(): { x: number; y: number } {
    return { x: this.cx, y: this.cy };
  }

  private drawGround(): void {
    const k = this.k;
    const g = this.ground.clear();
    g.circle(0, 0, TUNING.spawnRadius * k).fill({ color: C.surface });
    g.circle(0, 0, TUNING.spawnRadius * k).stroke({ color: M.grass!, width: 3, alpha: 0.55 });
    for (const deg of this.map.lanes) {
      const a = (deg * Math.PI) / 180;
      g.moveTo(Math.cos(a) * TUNING.keepRadius * k, Math.sin(a) * TUNING.keepRadius * k)
        .lineTo(Math.cos(a) * TUNING.spawnRadius * k, Math.sin(a) * TUNING.spawnRadius * k)
        .stroke({ color: darken(M.wood!, 0.55), width: 26, cap: "round" });
    }
  }

  draw(s: BattleState, o: DrawOptions): void {
    const k = this.k;

    // Tower arcs: translucent wedges, the main read of where the ring points.
    const a = this.arcs.clear();
    for (let i = 0; i < TUNING.slots; i++) {
      const kind = s.towers[i];
      if (!kind) continue;
      const def = TUNING.towers[kind];
      const facing = slotAngle(s, i);
      const reach = (TUNING.ringRadius + def.range) * k;
      a.moveTo(Math.cos(facing) * TUNING.ringRadius * k, Math.sin(facing) * TUNING.ringRadius * k)
        .arc(0, 0, reach, facing - def.arc, facing + def.arc)
        .closePath()
        .fill({ color: TOWER_COLOR[kind], alpha: 0.1 })
        .stroke({ color: TOWER_COLOR[kind], alpha: 0.35, width: 2 });
    }

    // Next wave warnings at the edge.
    if (o.showNext) {
      const pulse = 0.55 + 0.45 * Math.sin(o.time * 5);
      for (const lane of waveLanes(this.map, s.wave)) {
        const r = (TUNING.spawnRadius - 22) * k;
        const x = Math.cos(lane.angle) * r;
        const y = Math.sin(lane.angle) * r;
        const ax = Math.cos(lane.angle);
        const ay = Math.sin(lane.angle);
        // Arrow pointing inward.
        a.poly([x - ax * 22, y - ay * 22, x + ay * 16 + ax * 6, y - ax * 16 + ay * 6, x - ay * 16 + ax * 6, y + ax * 16 + ay * 6]).fill({
          color: ENEMY_COLOR[lane.kind],
          alpha: pulse,
        });
      }
    }

    const u = this.units.clear();
    // Keep.
    u.circle(0, 0, TUNING.keepRadius * k).fill(M.stone!).stroke({ color: C.ink, width: OUTLINE });
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      u.rect(Math.cos(t) * 34 * k - 5, Math.sin(t) * 34 * k - 5, 10, 10).fill(M.bone!);
    }
    const hpFrac = s.keep / TUNING.keepHp;
    u.circle(0, 0, 16 * k).fill(hpFrac > 0.5 ? C.positive : hpFrac > 0.25 ? C.primary : C.danger);

    // Ring band and slots.
    u.circle(0, 0, TUNING.ringRadius * k).stroke({ color: C.textMuted, width: 12, alpha: 0.85 });
    for (let i = 0; i < TUNING.slots; i++) {
      const p = slotPos(s, i);
      const x = p.x * k;
      const y = p.y * k;
      const kind = s.towers[i];
      if (o.selected === i) u.circle(x, y, 34).stroke({ color: C.text, width: 4, alpha: 0.6 + 0.4 * Math.sin(o.time * 8) });
      if (o.guide === i && !kind) {
        const pulse = 0.5 + 0.5 * Math.sin(o.time * 6);
        u.circle(x, y, 32 + 8 * pulse).stroke({ color: C.primary, width: 5, alpha: 0.5 + 0.5 * pulse });
      }
      if (!kind) {
        u.circle(x, y, 22).fill({ color: C.bg, alpha: 0.9 }).stroke({ color: C.textMuted, width: 3 });
        u.rect(x - 9, y - 2, 18, 4).rect(x - 2, y - 9, 4, 18).fill({ color: C.textMuted, alpha: 0.8 });
      } else {
        drawTower(u, kind, x, y, 25, slotAngle(s, i));
      }
    }

    // Enemies. A hit (hp dropped since last frame) flashes the body white for a moment.
    const seen = new Map<number, { hp: number; until: number }>();
    for (const e of s.enemies) {
      const prev = this.seen.get(e.id);
      const until = prev && e.hp < prev.hp ? o.time + HIT_FLASH : (prev?.until ?? 0);
      seen.set(e.id, { hp: e.hp, until });
      const p = enemyPos(e);
      const def = TUNING.enemies[e.kind];
      const x = p.x * k;
      const y = p.y * k;
      const r = def.radius * 1.25;
      u.circle(x, y, r).fill(until > o.time ? C.text : ENEMY_COLOR[e.kind]).stroke({ color: C.ink, width: OUTLINE });
      if (e.kind === "brute") u.circle(x, y, r * 0.55).stroke({ color: C.ink, width: 3 });
      // Armored: a thick plate ring. Splitter: a seam across it, so the two read without colour.
      if (e.kind === "armored") u.circle(x, y, r + 3).stroke({ color: C.text, width: 4 });
      if (e.kind === "splitter") u.moveTo(x - r * 0.8, y).lineTo(x + r * 0.8, y).stroke({ color: C.ink, width: 3 });
      if (e.slow > 0) u.circle(x, y, r + 4).stroke({ color: TOWER_COLOR.frost, width: 3 });
      if (e.hp < e.maxHp) {
        u.rect(x - 14, y - r - 10, 28, 5).fill(C.ink);
        u.rect(x - 14, y - r - 10, (28 * Math.max(0, e.hp)) / e.maxHp, 5).fill(C.text);
      }
    }

    this.seen = seen;

    // Shots and pops.
    const f = this.fx.clear();
    for (const fx of s.effects) {
      const t = 1 - fx.age / TUNING.effectLife;
      if (fx.kind === "pop") {
        f.circle(fx.x1 * k, fx.y1 * k, 10 + 24 * (1 - t)).stroke({ color: C.text, width: 3, alpha: t });
      } else if (fx.kind === "leak") {
        f.circle(0, 0, TUNING.keepRadius * k + 10 * (1 - t)).stroke({ color: C.danger, width: 6, alpha: t });
      } else {
        if (fx.kind === "pulse") {
          // An expanding ring from the tower: it hits everything in the arc, so draw the reach.
          f.circle(fx.x1 * k, fx.y1 * k, TUNING.towers.pulse.range * k * (1 - t * 0.55)).stroke({ color: TOWER_COLOR.pulse, width: 4, alpha: 0.7 * t });
          continue;
        }
        const width = fx.kind === "cannon" ? 7 : fx.kind === "mortar" ? 9 : fx.kind === "bolt" ? 4 : 3;
        f.moveTo(fx.x1 * k, fx.y1 * k).lineTo(fx.x2 * k, fx.y2 * k).stroke({ color: TOWER_COLOR[fx.kind], width, alpha: t });
        if (fx.kind === "cannon" || fx.kind === "mortar") {
          const splash = TUNING.towers[fx.kind].splash;
          f.circle(fx.x2 * k, fx.y2 * k, splash * k * (1.2 - t * 0.4)).fill({ color: TOWER_COLOR[fx.kind], alpha: 0.35 * t });
        }
      }
    }
  }
}

/** Tower icon: cannon = square, frost = diamond, bolt = triangle, mortar = round with a barrel, pulse = hexagon. Also used on build buttons. */
export function drawTower(g: Graphics, kind: TowerKind, x: number, y: number, size: number, facing = -Math.PI / 2): void {
  const c = TOWER_COLOR[kind];
  const ox = Math.cos(facing);
  const oy = Math.sin(facing);
  if (kind === "cannon") {
    g.moveTo(x, y).lineTo(x + ox * size * 1.1, y + oy * size * 1.1).stroke({ color: darken(c, 0.55), width: size * 0.45 });
    g.roundRect(x - size * 0.7, y - size * 0.7, size * 1.4, size * 1.4, objectRadius(theme, size * 1.4, size * 1.4)).fill(c).stroke({ color: C.ink, width: OUTLINE });
  } else if (kind === "frost") {
    g.poly([x, y - size, x + size, y, x, y + size, x - size, y]).fill(c).stroke({ color: C.ink, width: OUTLINE });
    g.circle(x + ox * size * 0.4, y + oy * size * 0.4, size * 0.25).fill(C.text);
  } else if (kind === "mortar") {
    // A wide barrel on a round base.
    g.circle(x, y, size * 0.85).fill(c).stroke({ color: C.ink, width: OUTLINE });
    g.moveTo(x, y).lineTo(x + ox * size * 1.25, y + oy * size * 1.25).stroke({ color: darken(c, 0.65), width: size * 0.6, cap: "round" });
  } else if (kind === "pulse") {
    // A hexagon with a ring: it radiates rather than aims.
    const hex: number[] = [];
    for (let i = 0; i < 6; i++) hex.push(x + Math.cos((i * Math.PI) / 3) * size, y + Math.sin((i * Math.PI) / 3) * size);
    g.poly(hex).fill(c).stroke({ color: C.ink, width: OUTLINE });
    g.circle(x, y, size * 0.45).stroke({ color: C.text, width: 3 });
  } else {
    const p = (a: number, r: number): [number, number] => [x + Math.cos(facing + a) * r, y + Math.sin(facing + a) * r];
    g.poly([...p(0, size * 1.1), ...p(2.3, size), ...p(-2.3, size)]).fill(c).stroke({ color: C.ink, width: OUTLINE });
  }
}
