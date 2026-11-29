import { darken, drawPixelDiamond, drawPixelDisc, drawPixelLine, drawPixelPoly, drawPixelRect, drawPixelRing, fillPixelDisc, snapTo } from "@bg/core";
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
/** Art direction: Pixel. Every position and size below is snapped to the theme's 4-unit grid. */
const sn = (v: number): number => snapTo(theme, v);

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

/** Points of a wedge (the tower's arc of fire) as straight segments: pixel art has no curves, so the arc is a coarse fan. */
function wedge(facing: number, spread: number, inner: number, reach: number): number[] {
  const pts: number[] = [Math.cos(facing) * inner, Math.sin(facing) * inner];
  const steps = Math.max(4, Math.ceil((spread * 2) / 0.35));
  for (let i = 0; i <= steps; i++) {
    const a = facing - spread + (spread * 2 * i) / steps;
    pts.push(Math.cos(a) * reach, Math.sin(a) * reach);
  }
  return pts;
}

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
    this.cx = sn(cx);
    this.cy = sn(cy);
    this.k = scale;
    this.root.position.set(this.cx, this.cy);
    this.drawGround();
  }

  /** Screen (design) position of a slot. */
  slotScreen(s: BattleState, slot: number): { x: number; y: number } {
    const p = slotPos(s, slot);
    return { x: this.cx + sn(p.x * this.k), y: this.cy + sn(p.y * this.k) };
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
    // The field: a stepped disc with a lighter rim, then the lanes as a path of squares, then the ring band over them.
    fillPixelDisc(g, theme, 0, 0, TUNING.spawnRadius * k + 4, M.grass!, 0.55);
    fillPixelDisc(g, theme, 0, 0, TUNING.spawnRadius * k, C.surface);
    for (const deg of this.map.lanes) {
      const a = (deg * Math.PI) / 180;
      drawPixelLine(g, theme, Math.cos(a) * TUNING.keepRadius * k, Math.sin(a) * TUNING.keepRadius * k, Math.cos(a) * TUNING.spawnRadius * k, Math.sin(a) * TUNING.spawnRadius * k, darken(M.wood!, 0.55), 6);
    }
    drawPixelRing(g, theme, 0, 0, TUNING.ringRadius * k + 6, 12, C.textMuted, 0.85);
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
      a.poly(wedge(facing, def.arc, TUNING.ringRadius * k, reach)).fill({ color: TOWER_COLOR[kind], alpha: 0.1 }).stroke({ color: TOWER_COLOR[kind], alpha: 0.35, width: 4 });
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
    drawPixelDisc(u, theme, 0, 0, TUNING.keepRadius * k, M.stone!);
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      u.rect(sn(Math.cos(t) * 34 * k) - 4, sn(Math.sin(t) * 34 * k) - 4, 8, 8);
    }
    u.fill(M.bone!);
    const hpFrac = s.keep / TUNING.keepHp;
    fillPixelDisc(u, theme, 0, 0, 16 * k, hpFrac > 0.5 ? C.positive : hpFrac > 0.25 ? C.primary : C.danger);

    // Slots.
    for (let i = 0; i < TUNING.slots; i++) {
      const p = slotPos(s, i);
      const x = sn(p.x * k);
      const y = sn(p.y * k);
      const kind = s.towers[i];
      if (o.selected === i) drawPixelRing(u, theme, x, y, 36, 4, C.text, 0.6 + 0.4 * Math.sin(o.time * 8));
      if (o.guide === i && !kind) {
        const pulse = 0.5 + 0.5 * Math.sin(o.time * 6);
        drawPixelRing(u, theme, x, y, 36 + 8 * pulse, 8, C.primary, 0.5 + 0.5 * pulse);
      }
      if (!kind) {
        drawPixelDisc(u, theme, x, y, 24, C.bg, C.textMuted);
        u.rect(x - 8, y - 4, 16, 8).rect(x - 4, y - 8, 8, 16).fill({ color: C.textMuted, alpha: 0.8 });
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
      const x = sn(p.x * k);
      const y = sn(p.y * k);
      const r = def.radius * 1.25;
      drawPixelDisc(u, theme, x, y, r, until > o.time ? C.text : ENEMY_COLOR[e.kind]);
      if (e.kind === "brute") drawPixelRing(u, theme, x, y, r * 0.55, 4, C.ink);
      // Armored: a thick plate ring. Splitter: a seam across it, so the two read without colour.
      if (e.kind === "armored") drawPixelRing(u, theme, x, y, r + 8, 4, C.text);
      if (e.kind === "splitter") u.rect(sn(x - r * 0.8), y - 2, sn(r * 1.6), 4).fill(C.ink);
      if (e.slow > 0) drawPixelRing(u, theme, x, y, r + 12, 4, TOWER_COLOR.frost);
      if (e.hp < e.maxHp) {
        u.rect(x - 16, sn(y - r - 12), 32, 8).fill(C.ink);
        u.rect(x - 16, sn(y - r - 12), sn((32 * Math.max(0, e.hp)) / e.maxHp), 8).fill(C.text);
      }
    }

    this.seen = seen;

    // Shots and pops.
    const f = this.fx.clear();
    for (const fx of s.effects) {
      const t = 1 - fx.age / TUNING.effectLife;
      if (fx.kind === "pop") {
        drawPixelRing(f, theme, fx.x1 * k, fx.y1 * k, 10 + 24 * (1 - t), 4, C.text, t);
      } else if (fx.kind === "leak") {
        drawPixelRing(f, theme, 0, 0, TUNING.keepRadius * k + 10 * (1 - t), 8, C.danger, t);
      } else {
        if (fx.kind === "pulse") {
          // An expanding ring from the tower: it hits everything in the arc, so draw the reach.
          drawPixelRing(f, theme, fx.x1 * k, fx.y1 * k, TUNING.towers.pulse.range * k * (1 - t * 0.55), 4, TOWER_COLOR.pulse, 0.7 * t);
          continue;
        }
        const width = fx.kind === "cannon" ? 2 : fx.kind === "mortar" ? 2 : 1;
        drawPixelLine(f, theme, fx.x1 * k, fx.y1 * k, fx.x2 * k, fx.y2 * k, TOWER_COLOR[fx.kind], width, t);
        if (fx.kind === "cannon" || fx.kind === "mortar") {
          const splash = TUNING.towers[fx.kind].splash;
          fillPixelDisc(f, theme, fx.x2 * k, fx.y2 * k, splash * k * (1.2 - t * 0.4), TOWER_COLOR[fx.kind], 0.35 * t);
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
    drawPixelLine(g, theme, x, y, x + ox * size * 1.1, y + oy * size * 1.1, darken(c, 0.55), 3);
    drawPixelRect(g, theme, x - size * 0.7, y - size * 0.7, size * 1.4, size * 1.4, c);
  } else if (kind === "frost") {
    drawPixelDiamond(g, theme, x, y, size, c);
    fillPixelDisc(g, theme, x + ox * size * 0.4, y + oy * size * 0.4, Math.max(4, size * 0.25), C.text);
  } else if (kind === "mortar") {
    // A wide barrel on a round base.
    drawPixelDisc(g, theme, x, y, size * 0.85, c);
    drawPixelLine(g, theme, x, y, x + ox * size * 1.25, y + oy * size * 1.25, darken(c, 0.65), 4);
  } else if (kind === "pulse") {
    // A hexagon with a ring: it radiates rather than aims.
    const hex: number[] = [];
    for (let i = 0; i < 6; i++) hex.push(x + Math.cos((i * Math.PI) / 3) * size, y + Math.sin((i * Math.PI) / 3) * size);
    drawPixelPoly(g, theme, hex, c);
    drawPixelRing(g, theme, x, y, size * 0.45, 4, C.text);
  } else {
    const p = (a: number, r: number): [number, number] => [x + Math.cos(facing + a) * r, y + Math.sin(facing + a) * r];
    drawPixelPoly(g, theme, [...p(0, size * 1.1), ...p(2.3, size), ...p(-2.3, size)], c);
  }
}
