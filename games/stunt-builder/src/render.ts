import { Particles, darken, drawToyDisc, lightColour, outlineColour, type BurstOptions } from "@bg/core";
import { Container, Graphics } from "pixi.js";
import type { Body, CircleShape, PolygonShape } from "planck";
import type { Run } from "./sim/run";
import { theme } from "./theme";

/** Pixels per metre on screen (zoomed in from the shared 50 so the car reads on phones). */
export const PPM = 58;

/**
 * Palette read from the theme: sand sky, dune and rock layers behind, sand ground with a scrub-grass crest, and a
 * primary-blue truck (the focus) with ink outlines so it stands out from every desert tone.
 */
const COLORS = {
  skyTop: theme.colors.bg,
  skyBottom: theme.colors.surface,
  farHills: mix(theme.colors.surface, theme.materials.sand!, 0.35),
  junk: theme.materials.stone!,
  dirt: theme.materials.sand!,
  grass: theme.materials.grass!,
  body: theme.colors.primary,
  cabin: theme.colors.accent,
  helmet: theme.colors.bg,
  tyre: theme.colors.ink,
  hub: theme.colors.surface,
  spoke: theme.materials.metal!,
  flame: theme.materials.fire!,
  marker: theme.colors.ink,
  flag: theme.colors.danger,
  ink: theme.colors.ink,
};
const OUTLINE = theme.shape.outline;

/** Draws a run with plain shapes; the camera follows the car. */
export class RunView {
  readonly root = new Container();
  /** Everything but the sky; shake this so the sky never shows a gap. */
  readonly shakeLayer = new Container();
  /** Distance (m) of the previous best on this course; draws a flag there. 0 = none. */
  bestMarker = 0;
  private readonly fx = new Particles(260);
  private readonly fxLayer = new Container();
  private lastCamX = 0;
  private lastCamY = 0;
  private readonly sky = new Graphics();
  private readonly far = new Graphics();
  private readonly world = new Graphics();
  private width = 1280;
  private camX = 0;
  private camY = 0;

  constructor(private readonly height: number) {
    this.fxLayer.addChild(this.fx.root);
    this.shakeLayer.addChild(this.far, this.world, this.fxLayer);
    this.root.addChild(this.sky, this.shakeLayer);
    this.drawSky();
  }

  setViewWidth(w: number): void {
    this.width = w;
    this.drawSky();
  }

  /** Snap the camera to the car (at the start of a run). */
  resetCamera(run: Run): void {
    const p = run.car.position;
    this.camX = p.x - (this.width * 0.3) / PPM;
    this.camY = p.y - (this.height * 0.6) / PPM;
    this.lastCamX = this.camX;
    this.lastCamY = this.camY;
    this.fxLayer.position.set(0, 0);
    this.fx.update(100);
  }

  /** Burst of particles at a world position (metres). Effects stay put in the world as the camera moves. */
  burst(wx: number, wy: number, o: BurstOptions): void {
    this.fx.burst(this.sx(wx) - this.fxLayer.x, this.sy(wy) - this.fxLayer.y, o);
  }

  draw(run: Run, dt: number): void {
    const p = run.car.position;
    const k = Math.min(1, dt * 5);
    this.camX += (p.x - (this.width * 0.3) / PPM - this.camX) * Math.min(1, dt * 8);
    this.camY += (p.y - (this.height * 0.6) / PPM - this.camY) * k;
    // Particles sit in a layer that counter-scrolls with the camera, so they stay put in the world.
    this.fxLayer.x -= (this.camX - this.lastCamX) * PPM;
    this.fxLayer.y -= (this.camY - this.lastCamY) * PPM;
    this.lastCamX = this.camX;
    this.lastCamY = this.camY;
    this.fx.update(dt);
    this.drawFar();
    const g = this.world.clear();
    this.drawTerrain(g, run);
    this.drawCar(g, run);
  }

  private sx(x: number): number {
    return (x - this.camX) * PPM;
  }

  private sy(y: number): number {
    return (y - this.camY) * PPM;
  }

  private drawSky(): void {
    const g = this.sky.clear();
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      g.rect(0, (this.height / bands) * i, this.width, this.height / bands + 1).fill(mix(COLORS.skyTop, COLORS.skyBottom, i / (bands - 1)));
    }
    // Soft toy sky: fat pill clouds with a lip and a gloss bar, light on the sand sky and quieter than the truck.
    for (let i = 0; i < 5; i++) {
      const w = 190 + (i % 3) * 50;
      const x = (this.width / 5) * i + 40 + (i % 2) * 60;
      const y = this.height * (0.14 + 0.1 * ((i * 7) % 4) / 3);
      g.roundRect(x, y + theme.shape.lip, w, 64, 32).fill(mix(COLORS.skyTop, COLORS.dirt, 0.12));
      g.roundRect(x, y, w, 64, 32).fill(mix(COLORS.skyTop, lightColour(theme), 0.55));
      g.roundRect(x + 22, y + 10, w * 0.4, 10, 5).fill({ color: lightColour(theme), alpha: 0.5 });
    }
  }

  private drawFar(): void {
    // Parallax hills and junk piles drifting slowly with the camera.
    const g = this.far.clear();
    const off = this.camX * PPM * 0.2;
    const base = this.height * 0.7 - (this.camY * PPM * 0.1) % 80;
    g.moveTo(0, this.height);
    for (let x = 0; x <= this.width + 40; x += 40) {
      const wx = x + off;
      g.lineTo(x, base - 50 - Math.sin(wx * 0.004) * 50 - Math.sin(wx * 0.011) * 20);
    }
    g.lineTo(this.width + 40, this.height).closePath().fill(COLORS.farHills);
    for (let i = -1; i < this.width / 260 + 2; i++) {
      const wx = Math.floor(off / 260) * 260 + i * 260;
      const x = wx - off + ((wx * 37) % 90);
      const h = 40 + ((wx * 13) % 50);
      // Soft toy direction: the junk piles are fat blocks, a big one with a small one on top.
      g.roundRect(x - 64, base + 30 - h * 0.6, 128, h * 0.6, 40).fill(COLORS.junk);
      g.roundRect(x - 30, base + 30 - h, 60, h * 0.55, 24).fill(COLORS.junk);
    }
  }

  private drawTerrain(g: Graphics, run: Run): void {
    const pts = run.points;
    const left = this.camX - 2;
    const right = this.camX + this.width / PPM + 2;
    const poly: number[] = [];
    let first = true;
    for (const p of pts) {
      if (p.x < left || p.x > right) continue;
      if (first) {
        poly.push(this.sx(p.x), this.height + 10);
        first = false;
      }
      poly.push(this.sx(p.x), this.sy(p.y));
    }
    if (poly.length < 4) return;
    poly.push(poly[poly.length - 2]!, this.height + 10);
    g.poly(poly, true).fill(COLORS.dirt);
    g.moveTo(poly[2]!, poly[3]!);
    for (let i = 4; i < poly.length - 2; i += 2) g.lineTo(poly[i]!, poly[i + 1]!);
    g.stroke({ color: COLORS.ink, width: OUTLINE + 7, join: "round" });
    // Soft toy ground: a darker lip under the crest and three faint strata bands, like layers of a toy cake.
    for (const [dy, a] of [[34, 0.12], [76, 0.1], [118, 0.08]] as const) {
      g.moveTo(poly[2]!, poly[3]! + dy);
      for (let i = 4; i < poly.length - 2; i += 2) g.lineTo(poly[i]!, poly[i + 1]! + dy);
      g.stroke({ color: COLORS.ink, width: 8, alpha: a, join: "round" });
    }
    g.moveTo(poly[2]!, poly[3]! + theme.shape.lip);
    for (let i = 4; i < poly.length - 2; i += 2) g.lineTo(poly[i]!, poly[i + 1]! + theme.shape.lip);
    g.stroke({ color: darken(COLORS.grass, 0.35), width: 9, join: "round" });
    g.moveTo(poly[2]!, poly[3]!);
    for (let i = 4; i < poly.length - 2; i += 2) g.lineTo(poly[i]!, poly[i + 1]!);
    g.stroke({ color: COLORS.grass, width: 9, join: "round" });
    // Gloss along the crest: a thin light line on the top of the grass.
    g.moveTo(poly[2]!, poly[3]! - 3);
    for (let i = 4; i < poly.length - 2; i += 2) g.lineTo(poly[i]!, poly[i + 1]! - 3);
    g.stroke({ color: lightColour(theme), width: 3, alpha: 0.35, join: "round" });

    // Distance markers every 50 m and the finish flag.
    for (let m = 50; m < run.course.length; m += 50) {
      if (m < left || m > right) continue;
      const y = heightNear(pts, m);
      g.rect(this.sx(m) - 3, this.sy(y) - 46, 6, 46).fill(COLORS.marker);
      g.rect(this.sx(m) + 3, this.sy(y) - 46, 26, 18).fill(COLORS.flag).stroke({ color: COLORS.ink, width: 3 });
    }
    const bm = this.bestMarker;
    if (bm > left && bm < right && bm < run.course.length) {
      const bx = this.sx(bm);
      const by = this.sy(heightNear(pts, bm));
      g.rect(bx - 2, by - 90, 4, 90).fill(theme.colors.accent);
      g.poly([bx + 2, by - 90, bx + 46, by - 74, bx + 2, by - 58]).fill(theme.colors.positive).stroke({ color: COLORS.ink, width: 3 });
    }
    const fx = run.course.length;
    if (fx > left && fx < right) {
      const y = this.sy(heightNear(pts, fx));
      const x = this.sx(fx);
      g.rect(x - 3, y - 120, 6, 120).fill(COLORS.marker);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.rect(x + 3 + c * 14, y - 120 + r * 14, 14, 14).fill((r + c) % 2 ? theme.colors.bg : COLORS.ink);
    }
  }

  private drawCar(g: Graphics, run: Run): void {
    const car = run.car;
    if (car.boosting) {
      const a = car.chassis.getAngle();
      const tail = car.chassis.getWorldPoint({ x: -car.halfLength - 0.1, y: 0 });
      const flicker = 0.8 + Math.random() * 0.5;
      g.poly([
        this.sx(tail.x) + Math.sin(a) * 10, this.sy(tail.y) - Math.cos(a) * 10,
        this.sx(tail.x) - Math.cos(a) * 55 * flicker, this.sy(tail.y) - Math.sin(a) * 55 * flicker,
        this.sx(tail.x) - Math.sin(a) * 10, this.sy(tail.y) + Math.cos(a) * 10,
      ]).fill(COLORS.flame);
    }
    // Chassis fixtures: body, cabin, head.
    for (let f = car.chassis.getFixtureList(); f; f = f.getNext()) {
      const kind = f.getUserData();
      const shape = f.getShape();
      if (shape.getType() === "circle") {
        const c = shape as CircleShape;
        const p = car.chassis.getWorldPoint(c.getCenter());
        drawToyDisc(g, theme, this.sx(p.x), this.sy(p.y), c.getRadius() * PPM, COLORS.helmet);
        const v = car.chassis.getWorldPoint({ x: c.getCenter().x + 0.12, y: c.getCenter().y });
        g.circle(this.sx(v.x), this.sy(v.y), 4).fill(COLORS.ink);
      } else {
        const pts = polygon(car.chassis, shape as PolygonShape).map((v, i) => (i % 2 ? this.sy(v) : this.sx(v)));
        const isBody = kind === "chassis" && (shape as PolygonShape).m_vertices[0]!.y > -0.3;
        toyPoly(g, pts, isBody ? COLORS.body : COLORS.cabin);
      }
    }
    for (const w of [car.rear, car.front]) this.drawWheel(g, w, car.wheelRadius);
  }

  private drawWheel(g: Graphics, w: Body, r: number): void {
    const p = w.getPosition();
    const x = this.sx(p.x);
    const y = this.sy(p.y);
    const R = r * PPM;
    drawToyDisc(g, theme, x, y, R, COLORS.tyre);
    g.circle(x, y, R * 0.55).fill(COLORS.hub);
    const a = w.getAngle();
    for (let i = 0; i < 3; i++) {
      const t = a + (i * Math.PI * 2) / 3;
      g.moveTo(x, y).lineTo(x + Math.cos(t) * R * 0.55, y + Math.sin(t) * R * 0.55);
    }
    g.stroke({ color: COLORS.spoke, width: 4 });
  }
}

/**
 * A toy part from a polygon in screen coordinates (Soft toy direction): a darker lip copy one lip-height lower, the fill,
 * a gloss (the polygon pulled toward its centre and lifted, in the light colour at low alpha) and the thick outline.
 */
function toyPoly(g: Graphics, pts: number[], fill: string): void {
  const lip = theme.shape.lip * 0.6;
  const o = OUTLINE * 0.8;
  g.poly(pts.map((v, i) => (i % 2 ? v + lip : v)), true).fill(darken(fill, 0.3));
  g.poly(pts, true).fill(fill);
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i += 2) {
    cx += pts[i]!;
    cy += pts[i + 1]!;
  }
  cx /= pts.length / 2;
  cy /= pts.length / 2;
  g.poly(pts.map((v, i) => (i % 2 ? cy + (v - cy) * 0.45 - 4 : cx + (v - cx) * 0.6)), true).fill({ color: lightColour(theme), alpha: 0.3 });
  g.poly(pts, true).stroke({ color: outlineColour(theme, fill), width: o, join: "round" });
}

function polygon(body: Body, shape: PolygonShape): number[] {
  const out: number[] = [];
  for (let i = 0; i < shape.m_count; i++) {
    const v = body.getWorldPoint(shape.m_vertices[i]!);
    out.push(v.x, v.y);
  }
  return out;
}

function heightNear(pts: Array<{ x: number; y: number }>, x: number): number {
  const i = Math.max(0, Math.min(pts.length - 1, Math.round(x - pts[0]!.x)));
  return pts[i]!.y;
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}




