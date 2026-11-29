import { Rng, artLine, artPoly, artRect, artTexture, darken, hashSeed, neonGrid, objectRadius } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import { GROUND_Y, TUNING, barEnds, wallGapCenter, type FlightState } from "./sim/flight";
import type { Level } from "./sim/types";
import { theme } from "./theme";

/** Kite's fixed position on screen; the world scrolls past it. */
export const KITE_SCREEN_X = 300;

const M = theme.materials;
const COLORS = {
  skyTop: theme.colors.bg,
  skyBottom: theme.colors.secondary,
  cloud: M.cloud!,
  // Pillars: opaque warm stone, much lighter than the dusk sky and unlike the faint clouds.
  wall: theme.colors.accent,
  gustUp: M.water!,
  gustDown: M.fire!,
  bar: theme.colors.danger,
  pivot: theme.colors.text,
  ground: darken(M.grass!, 0.72),
  grass: M.grass!,
  kite: theme.colors.primary,
  kiteCrashed: theme.colors.danger,
  kiteEdge: theme.colors.text,
  kiteSpar: theme.colors.onPrimary,
  tail: theme.colors.accent,
  finishA: theme.colors.text,
  finishB: theme.colors.bg,
};

/** Kite colours by skin id (see SKINS in meta.ts). Every one is a theme colour, and none is the crash red. */
export const SKIN_COLORS: Record<string, string> = {
  orchid: theme.colors.primary,
  sky: M.water!,
  lime: theme.colors.accent,
  glow: M.glow!,
  crystal: M.crystal!,
};

interface Cloud {
  x: number;
  y: number;
  r: number;
}

/**
 * Draws the level with plain shapes. Everything is redrawn each frame from
 * the simulation state, so what the player sees is exactly what collides.
 */
export class WorldView {
  readonly root = new Container();
  private readonly sky = new Graphics();
  private readonly clouds = new Graphics();
  private readonly world = new Graphics();
  private readonly kite = new Graphics();
  private cloudList: Cloud[] = [];
  private kiteColor = COLORS.kite;
  private readonly trail: Array<{ x: number; y: number }> = [];

  constructor(
    private width: number,
    private readonly height: number,
  ) {
    this.drawSky();
    this.root.addChild(this.sky, this.clouds, this.world, this.kite);
  }

  /** Visible width changed (wide phones see further ahead). */
  setViewWidth(width: number): void {
    if (width === this.width) return;
    this.width = width;
    this.drawSky();
  }

  setLevel(level: Level): void {
    const rng = new Rng(hashSeed(level.id));
    const span = level.length * 0.3 + this.width * 2;
    this.cloudList = Array.from({ length: Math.ceil(span / 220) }, (_, i) => ({
      x: i * 220 + rng.range(-60, 60),
      y: rng.range(40, GROUND_Y - 260),
      r: rng.range(26, 60),
    }));
    this.trail.length = 0;
  }

  /** Kite colour from a skin id; an unknown id keeps the starting kite. */
  setSkin(id: string): void {
    this.kiteColor = SKIN_COLORS[id] ?? COLORS.kite;
  }

  /** Forget the kite's tail. Call whenever the kite jumps back to the start (a retry), or the tail draws a line across the screen (#134). */
  clearTrail(): void {
    this.trail.length = 0;
  }

  /**
   * `bob` offsets the kite visually while waiting to start. `kiteScale` draws
   * the kite larger than its collision size (used only for the store thumbnail).
   */
  draw(level: Level, s: FlightState, time: number, crashed: boolean, bob = 0, kiteScale = 1): void {
    const camX = s.x - KITE_SCREEN_X;
    this.drawClouds(camX);
    this.drawWorld(level, s, camX, time);
    this.drawKite(level, s, camX, crashed, bob, kiteScale);
  }

  private drawSky(): void {
    this.sky.clear();
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      this.sky.rect(0, (this.height / bands) * i, this.width, this.height / bands + 1).fill(mix(COLORS.skyTop, COLORS.skyBottom, t * 0.6));
    }
    // Dark neon: a faint grid of the night sky and scanlines over it (the direction's texture).
    neonGrid(this.sky, theme, 0, 0, this.width, GROUND_Y, 80, 0.06);
    artTexture(this.sky, theme, 0, 0, this.width, this.height);
  }

  private drawClouds(camX: number): void {
    const g = this.clouds.clear();
    const px = camX * 0.3;
    for (const c of this.cloudList) {
      const x = c.x - px;
      if (x < -150 || x > this.width + 150) continue;
      g.circle(x, c.y, c.r).circle(x + c.r * 0.9, c.y + c.r * 0.2, c.r * 0.7).circle(x - c.r * 0.9, c.y + c.r * 0.25, c.r * 0.6);
    }
    g.stroke({ color: COLORS.cloud, width: 2, alpha: 0.22 });
  }

  private drawWorld(level: Level, s: FlightState, camX: number, time: number): void {
    const g = this.world.clear();
    const left = camX - 200;
    const right = camX + this.width + 200;

    for (const h of level.hazards) {
      if (h.kind !== "gust") continue;
      if (h.x + h.w < left || h.x > right) continue;
      const x = h.x - camX;
      const up = h.force < 0;
      const color = up ? COLORS.gustUp : COLORS.gustDown;
      g.rect(x, h.top, h.w, h.bottom - h.top).fill({ color, alpha: 0.08 });
      // Streaks drifting in the push direction.
      const drift = ((time * Math.abs(h.force) * 0.25) % 80) * (up ? -1 : 1);
      for (let sx = x + 20; sx < x + h.w; sx += 55) {
        for (let sy = h.top - 80; sy < h.bottom + 80; sy += 80) {
          const y = sy + drift + ((sx * 7) % 40);
          if (y < h.top || y + 26 > h.bottom) continue;
          g.moveTo(sx, y).lineTo(sx, y + 26);
        }
      }
      g.stroke({ color, width: 3, alpha: 0.35, cap: "round" });
    }

    for (const h of level.hazards) {
      if (h.kind !== "wall") continue;
      if (h.x + h.w < left || h.x > right) continue;
      const x = h.x - camX;
      const c = wallGapCenter(h, s.t);
      const top = c - h.gapH / 2;
      const bottom = c + h.gapH / 2;
      const r = objectRadius(theme, h.w, h.w);
      artRect(g, theme, x, -20, h.w, top + 20, r, COLORS.wall, { fill: 0.2 });
      artRect(g, theme, x, bottom, h.w, GROUND_Y - bottom + 20, r, COLORS.wall, { fill: 0.2 });
    }

    for (const h of level.hazards) {
      if (h.kind !== "bar") continue;
      if (h.x + h.halfLength < left || h.x - h.halfLength > right) continue;
      const [x1, y1, x2, y2] = barEnds(h, s.t);
      // The bar is a capsule as thick as its hit area, drawn as a neon outline so what glows is what hurts.
      const bx1 = x1 - camX;
      const bx2 = x2 - camX;
      const len = Math.hypot(bx2 - bx1, y2 - y1) || 1;
      const nx = (-(y2 - y1) / len) * (TUNING.barThickness / 2);
      const ny = ((bx2 - bx1) / len) * (TUNING.barThickness / 2);
      artPoly(g, theme, [bx1 + nx, y1 + ny, bx2 + nx, y2 + ny, bx2 - nx, y2 - ny, bx1 - nx, y1 - ny], COLORS.bar, { fill: 0.3 });
      artLine(g, theme, [bx1, y1, bx2, y2], COLORS.bar, 3);
      g.circle(h.x - camX, h.y, 7).fill(COLORS.pivot);
    }

    // Finish line.
    const fx = level.length - camX;
    if (fx > -40 && fx < this.width + 40) {
      const size = 20;
      for (let row = 0; row * size < GROUND_Y; row++) {
        for (let col = 0; col < 2; col++) {
          g.rect(fx + col * size, row * size, size, size).fill((row + col) % 2 === 0 ? COLORS.finishA : COLORS.finishB);
        }
      }
    }

    // Ground.
    g.rect(0, GROUND_Y, this.width, this.height - GROUND_Y).fill(COLORS.ground);
    artLine(g, theme, [0, GROUND_Y, this.width, GROUND_Y], COLORS.grass, 4);
  }

  private drawKite(level: Level, s: FlightState, camX: number, crashed: boolean, bob: number, k: number): void {
    const g = this.kite.clear();
    const kx = s.x - camX;
    const ky = s.y + bob;

    // Tail: remember recent world positions and draw them as a ribbon.
    this.trail.push({ x: s.x, y: ky });
    if (this.trail.length > 26) this.trail.shift();
    if (this.trail.length > 1) {
      const n = this.trail.length;
      this.trail.forEach((p, i) => {
        const x = p.x - camX - 14 * k - (n - i) * 2;
        const y = p.y + Math.sin(i * 0.9) * 3;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke({ color: COLORS.tail, width: 6 * k, alpha: 0.14, cap: "round", join: "round" });
      this.trail.forEach((p, i) => {
        const x = p.x - camX - 14 * k - (n - i) * 2;
        const y = p.y + Math.sin(i * 0.9) * 3;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke({ color: COLORS.tail, width: 3 * k, alpha: 0.95, cap: "round", join: "round" });
    }

    const angle = crashed ? 1.2 : Math.atan2(s.vy, level.speed) * 0.8;
    const pts = [
      [24, 0],
      [0, -15],
      [-16, 0],
      [0, 15],
    ].flatMap(([px, py]) => rotate(px! * k, py! * k, angle, kx, ky));
    artPoly(g, theme, pts, crashed ? COLORS.kiteCrashed : this.kiteColor, { fill: 0.35, width: 3 * k });
    const [ax, ay] = rotate(24 * k, 0, angle, kx, ky);
    const [bx, by] = rotate(-16 * k, 0, angle, kx, ky);
    const [cx, cy] = rotate(0, -15 * k, angle, kx, ky);
    const [dx, dy] = rotate(0, 15 * k, angle, kx, ky);
    g.moveTo(ax, ay).lineTo(bx, by).moveTo(cx, cy).lineTo(dx, dy).stroke({ color: COLORS.kiteSpar, width: 1.5 * k, alpha: 0.8 });
  }
}

function rotate(x: number, y: number, a: number, ox: number, oy: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [ox + x * c - y * s, oy + x * s + y * c];
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
