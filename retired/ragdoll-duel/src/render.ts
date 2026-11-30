import { Rng, darken, displayStyle, drawPixelDisc, drawPixelLine, drawPixelPoly, fillPixelDisc, snapTo, type GameTheme } from "@bg/core";
import { toPixels } from "@bg/physics";
import { Container, Graphics, Text } from "pixi.js";
import type { Body, CircleShape, PolygonShape } from "planck";
import { GROUND_Y, PLATFORM_LEFT, PLATFORM_RIGHT, type Fighter, type PartData } from "./sim/fighter";
import type { HitEvent, Match } from "./sim/match";
import { theme } from "./theme";

/** Width of the arena in design pixels (25.6 m). The view centres it when wider. */
export const ARENA_WIDTH = 1280;
const ARENA_ZOOM = 1.3;
/**
 * Art direction: Pixel. The arena is drawn at ARENA_ZOOM, so its pixel grid is 4 / ARENA_ZOOM in arena units: one "pixel"
 * is then exactly 4 design units on screen, the same as the UI around it.
 */
const ARENA_THEME: GameTheme = { ...theme, art: { ...theme.art!, pixelGrid: 4 / ARENA_ZOOM } };
/** Knights are small on screen, so they use a thinner ink outline than the 5-unit UI one. */
const OUTLINE = theme.shape.outline * 0.6;

const { colors: TC, materials: TM } = theme;

/** Every scene colour comes from the theme: dusk sky from bg toward accent, silhouettes darkened, bridge from the wood material. */
const COLORS = {
  skyTop: TC.bg,
  skyBottom: mix(TC.bg, TC.accent, 0.42),
  sun: mix(TM.gold!, TC.accent, 0.35),
  hills: darken(TC.surface, 0.12),
  castle: darken(TC.bg, 0.35),
  platform: darken(TM.wood!, 0.45),
  platformTop: TM.wood!,
  platformEdge: darken(TM.wood!, 0.7),
  metal: TM.metal!,
  metalDark: darken(TM.metal!, 0.4),
  visor: TC.ink,
  pillow: TC.text,
  pillowStripe: TC.accent,
  feather: TC.text,
  outline: TC.ink,
};

/**
 * How a knight is told apart: tabard colour plus a shape cue (emblem on the tabard and plume shape),
 * so ownership never relies on colour alone.
 */
export interface KnightLook {
  color: string;
  emblem: "circle" | "diamond";
  plume: "ball" | "spike";
}

/** You: teal (the theme's primary) with a round emblem and a round plume. */
export const PLAYER_LOOK: KnightLook = { color: TC.primary, emblem: "circle", plume: "ball" };

/**
 * Your unlockable tabard colours by id (see TABARDS in meta.ts). Every one is a theme colour, none is a rival colour
 * or the danger red, and the round emblem and ball plume stay, so ownership never rests on colour alone.
 */
const TABARD_COLORS: Record<string, string> = { teal: TC.primary, sky: TM.water!, meadow: TM.slime!, cream: TM.bone! };
export function playerLook(tabard: string): KnightLook {
  return { ...PLAYER_LOOK, color: TABARD_COLORS[tabard] ?? PLAYER_LOOK.color };
}

/**
 * Rivals: warm gold, violet crystal and accent pink (hues far from the teal player and from the danger red used for low balance),
 * all with a diamond emblem and a spiked plume.
 */
const RIVAL_COLORS = [TM.gold!, TM.crystal!, TC.accent];
export function rivalLook(index: number): KnightLook {
  return { color: RIVAL_COLORS[index % RIVAL_COLORS.length]!, emblem: "diamond", plume: "spike" };
}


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

  draw(match: Match, looks: [KnightLook, KnightLook], dt: number): void {
    for (const e of match.events) this.spawnHit(e);
    this.shake = Math.max(0, this.shake - dt * 30);
    const sx = this.shake ? (this.rng.next() - 0.5) * this.shake : 0;
    const sy = this.shake ? (this.rng.next() - 0.5) * this.shake : 0;
    // Zoom in so knights read well on phones: platform centred, ground at ~85% height.
    const groundPx = toPixels(GROUND_Y) * ARENA_ZOOM;
    this.arena.scale.set(ARENA_ZOOM);
    this.arena.position.set(this.viewWidth / 2 - (ARENA_WIDTH / 2) * ARENA_ZOOM + sx, this.height * 0.85 - groundPx + sy);

    const g = this.knights.clear();
    match.fighters.forEach((f, i) => this.drawKnight(g, f, looks[i]!));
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
    // The page behind the canvas can be wider than the arena: bleed the bands 640 units past each side.
    const bands = 14;
    for (let i = 0; i < bands; i++) {
      const y0 = snapTo(theme, (this.height / bands) * i);
      const y1 = snapTo(theme, (this.height / bands) * (i + 1));
      g.rect(-640, y0, w + 1280, Math.max(4, y1 - y0)).fill(mix(COLORS.skyTop, COLORS.skyBottom, i / (bands - 1)));
    }
    // Sun: a stepped disc.
    fillPixelDisc(g, theme, w * 0.5, this.height * 0.62, 120, COLORS.sun, 0.6);
    // Hills: columns of the rolling height, 40 wide, so the horizon climbs in steps.
    const hillY = toPixels(GROUND_Y) - 40;
    const hill = (x: number) => hillY - 60 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017) * 15;
    for (let x = 0; x < w; x += 40) {
      const top = snapTo(theme, hill(x + 20));
      g.rect(x, top, 40, this.height - top);
    }
    g.fill(COLORS.hills);
    // Two castle silhouettes: blocky towers with stepped spires and battlements.
    for (const cx of [snapTo(theme, w * 0.18), snapTo(theme, w * 0.82)]) {
      const base = snapTo(theme, hillY - 40);
      g.rect(cx - 72, base - 108, 144, 120);
      for (const tx of [-80, 60]) {
        g.rect(cx + tx, base - 168, 32, 180);
        drawPixelPoly(g, theme, [cx + tx - 8, base - 168, cx + tx + 16, base - 204, cx + tx + 40, base - 168], COLORS.castle, COLORS.castle);
      }
      for (let bx = -72; bx < 72; bx += 24) g.rect(cx + bx, base - 124, 12, 16);
      g.fill(COLORS.castle);
    }
  }

  private drawGround(): void {
    const g = this.ground;
    const left = toPixels(PLATFORM_LEFT);
    const right = toPixels(PLATFORM_RIGHT);
    const top = toPixels(GROUND_Y);
    const s = (v: number): number => snapTo(ARENA_THEME, v);
    const grid = ARENA_THEME.art!.pixelGrid;
    // Everything here is snapped to the arena's pixel grid (4 design units on screen).
    g.rect(s(left), s(top), s(right - left), s(50)).fill(COLORS.platform);
    g.rect(s(left), s(top), s(right - left), s(8)).fill(COLORS.platformTop);
    for (let x = left + 60; x < right; x += 90) g.rect(s(x), s(top) + s(8), grid, s(42));
    g.fill(COLORS.platformEdge);
    // Supports dropping off-screen, so falling off clearly means "out".
    for (const x of [left + 30, right - 50]) g.rect(s(x), s(top) + s(50), s(20), this.height - top);
    g.fill(COLORS.platformEdge);
  }

  // --- knights ---------------------------------------------------------------

  private drawKnight(g: Graphics, f: Fighter, look: KnightLook): void {
    const order: Array<keyof Fighter["bodies"]> = ["backArm", "thighB", "shinB", "thighF", "shinF", "torso", "head", "upperArm", "forearm"];
    for (const name of order) {
      const body = f.bodies[name];
      for (let fx = body.getFixtureList(); fx; fx = fx.getNext()) {
        const data = fx.getUserData() as PartData;
        const shape = fx.getShape();
        if (shape.getType() === "circle") {
          this.drawHead(g, body, (shape as CircleShape).getRadius(), f.dir, look);
        } else {
          const pts = polygonPoints(body, shape as PolygonShape);
          // Pixel direction: each part is rasterised on the grid; the torso, pillow and limbs get a one-pixel outline.
          if (data.kind === "weapon") {
            drawPixelPoly(g, ARENA_THEME, pts, COLORS.pillow, COLORS.pillowStripe);
          } else if (data.kind === "torso") {
            drawPixelPoly(g, ARENA_THEME, pts, look.color, COLORS.outline);
            this.drawEmblem(g, pts, look);
          } else {
            const back = name === "backArm" || name === "thighB" || name === "shinB";
            drawPixelPoly(g, ARENA_THEME, pts, back ? COLORS.metalDark : COLORS.metal, COLORS.outline);
          }
        }
      }
    }
  }

  private drawHead(g: Graphics, body: Body, r: number, dir: number, look: KnightLook): void {
    const p = body.getPosition();
    const a = body.getAngle();
    const cx = toPixels(p.x);
    const cy = toPixels(p.y);
    const R = toPixels(r);
    drawPixelDisc(g, ARENA_THEME, cx, cy, R, COLORS.metal, COLORS.outline);
    // Visor slit facing forward.
    const vx = Math.cos(a) * dir;
    const vy = Math.sin(a) * dir;
    const px = -vy;
    const py = vx;
    const fx = cx + vx * R * 0.45;
    const fy = cy + vy * R * 0.45;
    drawPixelLine(g, ARENA_THEME, fx - px * R * 0.1 - vx * R * 0.35, fy - py * R * 0.1 - vy * R * 0.35, fx - px * R * 0.1 + vx * R * 0.45, fy - py * R * 0.1 + vy * R * 0.45, COLORS.visor);
    // Plume: a round puff for you, a spike for rivals.
    // Always on top of the helmet: "up" follows the head body, whichever way the knight faces.
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const bx = cx - vx * R * 0.2 + ux * R * 1.0;
    const by = cy - vy * R * 0.2 + uy * R * 1.0;
    if (look.plume === "ball") {
      drawPixelDisc(g, ARENA_THEME, bx, by, R * 0.4, look.color, COLORS.outline);
    } else {
      const k = R * 0.45;
      drawPixelPoly(g, ARENA_THEME, [bx - vx * k, by - vy * k, bx + vx * k, by + vy * k, bx + ux * k * 1.8, by + uy * k * 1.8], look.color, COLORS.outline);
    }
  }

  /** Emblem on the tabard (circle or diamond) in the ink colour, a second cue besides the tabard colour. */
  private drawEmblem(g: Graphics, pts: number[], look: KnightLook): void {
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i += 2) {
      cx += pts[i]!;
      cy += pts[i + 1]!;
    }
    cx /= pts.length / 2;
    cy /= pts.length / 2;
    const size = Math.min(Math.hypot(pts[0]! - pts[2]!, pts[1]! - pts[3]!), Math.hypot(pts[2]! - pts[4]!, pts[3]! - pts[5]!)) * 0.3;
    const r = Math.max(4, size);
    const dx = pts[2]! - pts[0]!;
    const dy = pts[3]! - pts[1]!;
    const a = Math.atan2(dy, dx);
    if (look.emblem === "circle") {
      fillPixelDisc(g, ARENA_THEME, cx, cy, r, COLORS.outline);
    } else {
      const p = (t: number, d: number) => [cx + Math.cos(a + t) * d, cy + Math.sin(a + t) * d];
      drawPixelPoly(g, ARENA_THEME, [...p(0, r * 1.25), ...p(Math.PI / 2, r * 1.25), ...p(Math.PI, r * 1.25), ...p(-Math.PI / 2, r * 1.25)] as number[], COLORS.outline, COLORS.outline);
    }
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
        ...displayStyle(theme, e.head ? 46 : 36),
        fill: e.blocked ? TM.water! : TC.accent,
        stroke: { color: COLORS.outline, width: OUTLINE },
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
      drawPixelLine(g, ARENA_THEME, f.x - c, f.y - s, f.x + c, f.y + s, COLORS.feather, 1, Math.min(1, f.life * 1.5));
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

