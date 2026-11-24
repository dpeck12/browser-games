import { Rng } from "@bg/core";
import { toPixels } from "@bg/physics";
import { Container, Graphics, Text } from "pixi.js";
import type { Body, CircleShape, PolygonShape } from "planck";
import { GROUND_Y, PLATFORM_LEFT, PLATFORM_RIGHT, type Fighter, type PartData } from "./sim/fighter";
import type { HitEvent, Match } from "./sim/match";

/** Width of the arena in design pixels (25.6 m). The view centres it when wider. */
export const ARENA_WIDTH = 1280;
const ARENA_ZOOM = 1.3;

const COLORS = {
  skyTop: "#2b1d4a",
  skyBottom: "#e07a5f",
  hills: "#3d2c5e",
  castle: "#2a1f45",
  platform: "#8a5a3c",
  platformTop: "#c48a5a",
  platformEdge: "#5b3a26",
  metal: "#cfd6de",
  metalDark: "#8b96a3",
  visor: "#1b1f27",
  limb: "#4a4f5a",
  pillow: "#fff4e6",
  pillowStripe: "#f2b8c6",
  feather: "#ffffff",
};

interface Feather {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  life: number;
}

interface Popup {
  text: Text;
  life: number;
  vy: number;
}

/**
 * Draws a match with plain shapes: sky, castle silhouettes, a wooden
 * platform, two knights (helmet, tabard in their colour, limbs, pillow), and
 * feathers + "BONK!" popups on hits.
 */
export class ArenaView {
  readonly root = new Container();
  private readonly backdrop = new Graphics();
  private readonly arena = new Container();
  private readonly ground = new Graphics();
  private readonly knights = new Graphics();
  private readonly effects = new Graphics();
  private readonly popupLayer = new Container();
  private feathers: Feather[] = [];
  private popups: Popup[] = [];
  private readonly rng = new Rng(7);
  private viewWidth = ARENA_WIDTH;
  private shake = 0;
  /** Word pop-ups and screen shake on hits (off for the store thumbnail, which must have no text). */
  showPopups = true;

  constructor(private readonly height: number) {
    this.arena.addChild(this.ground, this.knights, this.effects, this.popupLayer);
    this.root.addChild(this.backdrop, this.arena);
    this.drawBackdrop();
    this.drawGround();
  }

  setViewWidth(width: number): void {
    this.viewWidth = width;
    this.drawBackdrop();
  }

  draw(match: Match, colors: [string, string], dt: number): void {
    for (const e of match.events) this.spawnHit(e);
    this.shake = Math.max(0, this.shake - dt * 30);
    const sx = this.shake ? (this.rng.next() - 0.5) * this.shake : 0;
    const sy = this.shake ? (this.rng.next() - 0.5) * this.shake : 0;
    // Zoom in so knights read well on phones: platform centred, ground at ~85% height.
    const groundPx = toPixels(GROUND_Y) * ARENA_ZOOM;
    this.arena.scale.set(ARENA_ZOOM);
    this.arena.position.set(this.viewWidth / 2 - (ARENA_WIDTH / 2) * ARENA_ZOOM + sx, this.height * 0.85 - groundPx + sy);

    const g = this.knights.clear();
    match.fighters.forEach((f, i) => this.drawKnight(g, f, colors[i]!));
    this.updateEffects(dt);
  }

  /** Where a world point (metres) appears in this view's design coordinates. */
  toView(xm: number, ym: number): { x: number; y: number } {
    return { x: this.arena.x + toPixels(xm) * this.arena.scale.x, y: this.arena.y + toPixels(ym) * this.arena.scale.y };
  }

  // --- backdrop ------------------------------------------------------------

  private drawBackdrop(): void {
    const g = this.backdrop.clear();
    const w = this.viewWidth;
    const bands = 14;
    for (let i = 0; i < bands; i++) {
      g.rect(0, (this.height / bands) * i, w, this.height / bands + 1).fill(mix(COLORS.skyTop, COLORS.skyBottom, i / (bands - 1)));
    }
    // Sun.
    g.circle(w * 0.5, this.height * 0.62, 120).fill({ color: "#ffd29d", alpha: 0.5 });
    // Rolling hills.
    const hillY = toPixels(GROUND_Y) - 40;
    g.moveTo(0, this.height);
    const hill = (x: number) => hillY - 60 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017) * 15;
    for (let x = 0; x < w; x += 40) g.lineTo(x, hill(x));
    g.lineTo(w, hill(w)).lineTo(w, this.height).closePath().fill(COLORS.hills);
    // Two castle silhouettes.
    for (const cx of [w * 0.18, w * 0.82]) {
      const base = hillY - 40;
      g.rect(cx - 70, base - 110, 140, 120).fill(COLORS.castle);
      for (const tx of [-80, 60]) {
        g.rect(cx + tx, base - 170, 30, 180).fill(COLORS.castle);
        g.poly([cx + tx - 6, base - 170, cx + tx + 15, base - 205, cx + tx + 36, base - 170]).fill(COLORS.castle);
      }
      for (let bx = -70; bx < 70; bx += 20) g.rect(cx + bx, base - 124, 12, 14).fill(COLORS.castle);
    }
  }

  private drawGround(): void {
    const g = this.ground;
    const left = toPixels(PLATFORM_LEFT);
    const right = toPixels(PLATFORM_RIGHT);
    const top = toPixels(GROUND_Y);
    g.rect(left, top, right - left, 50).fill(COLORS.platform);
    g.rect(left, top, right - left, 8).fill(COLORS.platformTop);
    for (let x = left + 60; x < right; x += 90) g.rect(x, top + 8, 3, 42).fill(COLORS.platformEdge);
    // Supports dropping off-screen, so falling off clearly means "out".
    for (const x of [left + 30, right - 50]) g.rect(x, top + 50, 20, this.height - top).fill(COLORS.platformEdge);
  }

  // --- knights ---------------------------------------------------------------

  private drawKnight(g: Graphics, f: Fighter, color: string): void {
    const order: Array<keyof Fighter["bodies"]> = ["backArm", "thighB", "shinB", "thighF", "shinF", "torso", "head", "upperArm", "forearm"];
    for (const name of order) {
      const body = f.bodies[name];
      for (let fx = body.getFixtureList(); fx; fx = fx.getNext()) {
        const data = fx.getUserData() as PartData;
        const shape = fx.getShape();
        if (shape.getType() === "circle") {
          this.drawHead(g, body, (shape as CircleShape).getRadius(), f.dir);
        } else {
          const pts = polygonPoints(body, shape as PolygonShape);
          if (data.kind === "weapon") {
            g.poly(pts, true).fill(COLORS.pillow).stroke({ color: COLORS.pillowStripe, width: 3 });
          } else if (data.kind === "torso") {
            g.poly(pts, true).fill(color).stroke({ color: "#00000055", width: 2 });
          } else {
            const back = name === "backArm" || name === "thighB" || name === "shinB";
            g.poly(pts, true).fill(back ? COLORS.metalDark : COLORS.metal).stroke({ color: "#00000044", width: 1.5 });
          }
        }
      }
    }
  }

  private drawHead(g: Graphics, body: Body, r: number, dir: number): void {
    const p = body.getPosition();
    const a = body.getAngle();
    const cx = toPixels(p.x);
    const cy = toPixels(p.y);
    const R = toPixels(r);
    g.circle(cx, cy, R).fill(COLORS.metal).stroke({ color: "#00000055", width: 2 });
    // Visor slit facing forward.
    const vx = Math.cos(a) * dir;
    const vy = Math.sin(a) * dir;
    const px = -vy;
    const py = vx;
    const fx = cx + vx * R * 0.45;
    const fy = cy + vy * R * 0.45;
    g.moveTo(fx - px * R * 0.1 - vx * R * 0.35, fy - py * R * 0.1 - vy * R * 0.35)
      .lineTo(fx - px * R * 0.1 + vx * R * 0.45, fy - py * R * 0.1 + vy * R * 0.45)
      .stroke({ color: COLORS.visor, width: 5, cap: "round" });
    // Plume.
    g.circle(cx - vx * R * 0.2 - px * R * 1.0, cy - vy * R * 0.2 - py * R * 1.0, R * 0.32).fill("#e63946");
  }

  // --- effects ---------------------------------------------------------------

  private spawnHit(e: HitEvent): void {
    const x = toPixels(e.x);
    const y = toPixels(e.y);
    const count = e.blocked ? 6 : e.head ? 22 : 14;
    for (let i = 0; i < count; i++) {
      this.feathers.push({
        x,
        y,
        vx: this.rng.range(-260, 260),
        vy: this.rng.range(-380, -80),
        rot: this.rng.range(0, Math.PI),
        spin: this.rng.range(-6, 6),
        life: this.rng.range(0.8, 1.5),
      });
    }
    if (!this.showPopups) return;
    const word = e.blocked ? "BLOCK" : e.head ? this.rng.pick(["BONK!", "CLONK!", "DONG!"]) : this.rng.pick(["THWAP!", "FWUMP!", "WHAP!"]);
    const text = new Text({
      text: word,
      style: {
        fill: e.blocked ? "#9ad1ff" : "#ffe066",
        fontFamily: "system-ui, sans-serif",
        fontSize: e.head ? 46 : 36,
        fontWeight: "900",
        stroke: { color: "#2b1d4a", width: 6 },
      },
    });
    text.anchor.set(0.5);
    text.position.set(x, y - 30);
    text.rotation = this.rng.range(-0.25, 0.25);
    this.popupLayer.addChild(text);
    this.popups.push({ text, life: 0.8, vy: -90 });
    this.shake = Math.max(this.shake, e.blocked ? 4 : e.head ? 14 : 9);
  }

  private updateEffects(dt: number): void {
    const g = this.effects.clear();
    this.feathers = this.feathers.filter((f) => (f.life -= dt) > 0);
    for (const f of this.feathers) {
      f.vy += 300 * dt;
      f.vx *= 1 - 1.8 * dt;
      f.vy *= 1 - 1.8 * dt;
      f.x += f.vx * dt + Math.sin(f.life * 9) * 0.6;
      f.y += f.vy * dt;
      f.rot += f.spin * dt;
      const c = Math.cos(f.rot) * 7;
      const s = Math.sin(f.rot) * 7;
      g.moveTo(f.x - c, f.y - s).lineTo(f.x + c, f.y + s).stroke({ color: COLORS.feather, width: 3, alpha: Math.min(1, f.life * 1.5), cap: "round" });
    }
    this.popups = this.popups.filter((p) => {
      p.life -= dt;
      p.text.y += p.vy * dt;
      p.text.alpha = Math.min(1, p.life * 2.5);
      p.text.scale.set(1 + Math.max(0, p.life - 0.6) * 1.5);
      if (p.life <= 0) {
        p.text.destroy();
        return false;
      }
      return true;
    });
  }
}

function polygonPoints(body: Body, shape: PolygonShape): number[] {
  const pts: number[] = [];
  for (let i = 0; i < shape.m_count; i++) {
    const v = body.getWorldPoint(shape.m_vertices[i]!);
    pts.push(toPixels(v.x), toPixels(v.y));
  }
  return pts;
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
