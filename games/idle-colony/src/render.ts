import { darken, displayStyle, hatchRect, inkCircle, inkColour, inkPoly, inkRect, objectRadius } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { rockCapacity, type ColonyEvent, type ColonyState } from "./sim/economy";
import { theme } from "./theme";

/**
 * The colony view: a lumpy rock that fills up with buildings and drones as
 * the player buys them, plus floating "+12" pops. Plain Graphics only.
 */

/** "#rrggbb" to the number the particle system wants. */
export const hexNum = (hex: string): number => parseInt(hex.slice(1), 16);

export const ROCK = { x: 390, y: 400, r: 220 };

/** Buildings drawn on the rock surface (beyond this they are counted, not drawn). */
const MAX_DRAWN_PER_KIND = 24;
const MAX_DRONES = 40;
const MAX_PADS = 16;
const GOLDEN = 2.399963;

const M = theme.materials;
const COLORS = {
  rock: M.stone!,
  rockDark: darken(M.stone!, 0.5),
  rockLight: theme.colors.text,
  ore: M.gold!,
  smelter: M.fire!,
  smelterChimney: darken(M.fire!, 0.5),
  habitat: M.glow!,
  drill: M.crystal!,
  drone: M.sand!,
  droneCore: darken(M.sand!, 0.7),
  light: theme.colors.text,
  meteor: M.fire!,
  surge: M.glow!,
};

interface Pop {
  text: Text;
  vy: number;
  life: number;
}

export class ColonyView {
  readonly root = new Container();
  private readonly stars = new Graphics();
  private readonly rockBody = new Graphics();
  private readonly rock = new Container();
  private readonly buildings = new Graphics();
  private readonly drones = new Graphics();
  private readonly glow = new Graphics();
  private readonly eventGfx = new Graphics();
  private readonly popLayer = new Container();
  private readonly pops: Pop[] = [];
  private builtKey = "";
  private squash = 0;
  /** Rock outline radius per angle step, so buildings sit on the surface. */
  private readonly outline: number[] = [];

  constructor() {
    // Lumpy outline: a fixed sum of sines, so every colony gets the same rock.
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      this.outline.push(1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2) + 0.03 * Math.sin(a * 9));
    }
    this.drawStars();
    this.drawRock();
    this.rock.position.set(ROCK.x, ROCK.y);
    this.rock.addChild(this.glow, this.rockBody, this.buildings, this.drones);
    this.root.addChild(this.stars, this.rock, this.eventGfx, this.popLayer);
  }

  /** Called on a tap on the rock: a little squash and a "+N" pop. */
  tapAt(x: number, y: number, label: string): void {
    this.squash = 1;
    let pop = this.pops.find((p) => p.life <= 0) ?? (this.pops.length >= 30 ? this.pops[0] : undefined);
    if (!pop) {
      const text = new Text({ text: "", style: displayStyle(theme, 32, { fill: theme.colors.accent, stroke: { color: theme.colors.ink, width: 5 } }) });
      text.anchor.set(0.5);
      this.popLayer.addChild(text);
      pop = { text, vy: 0, life: 0 };
      this.pops.push(pop);
    }
    pop.text.text = label;
    pop.text.position.set(x + (Math.random() - 0.5) * 30, y - 20);
    pop.text.alpha = 1;
    pop.text.visible = true;
    pop.life = 1;
    pop.vy = -90;
  }

  /** Draws the ore event: a glowing vein to tap on the rock, or a pulsing ring for a meteor shower or a surge. */
  drawEvent(ev: ColonyEvent | null, time: number): void {
    const g = this.eventGfx.clear();
    if (!ev) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    if (ev.kind === "vein") {
      const x = ROCK.x + Math.cos(ev.angle) * ROCK.r * 0.78;
      const y = ROCK.y + Math.sin(ev.angle) * ROCK.r * 0.78;
      const fade = Math.min(1, ev.left / 2);
      g.circle(x, y, 48 + pulse * 10).fill({ color: COLORS.ore, alpha: 0.2 * fade });
      g.circle(x, y, 30).fill({ color: COLORS.ore, alpha: 0.95 * fade }).stroke({ color: COLORS.light, width: 4, alpha: fade });
      g.poly([x, y - 16, x + 11, y, x, y + 16, x - 11, y]).fill({ color: COLORS.light, alpha: fade });
      return;
    }
    const color = ev.kind === "meteors" ? COLORS.meteor : COLORS.surge;
    g.circle(ROCK.x, ROCK.y, ROCK.r + 16 + pulse * 6).stroke({ color, width: 7, alpha: 0.35 + 0.35 * pulse });
    if (ev.kind === "meteors") {
      // A few streaks falling past the rock.
      for (let i = 0; i < 6; i++) {
        const x = ROCK.x - 260 + ((i * 97 + time * 220) % 520);
        const y = ROCK.y - 300 + ((i * 131 + time * 380) % 560);
        g.moveTo(x, y).lineTo(x - 26, y - 44).stroke({ color: COLORS.meteor, width: 4, alpha: 0.7 });
      }
    }
  }

  draw(s: ColonyState, time: number, dt: number, canTap: boolean): void {
    const mined = Math.min(1, s.mined / rockCapacity(s));
    // The rock shrinks a little as it is mined out.
    const base = 1 - 0.25 * mined;
    this.squash = Math.max(0, this.squash - dt * 6);
    const sq = this.squash * 0.05;
    this.rock.scale.set(base * (1 + sq), base * (1 - sq));

    const key = `${s.counts.join(",")}|${s.launches}`;
    if (key !== this.builtKey) {
      this.builtKey = key;
      this.drawBuildings(s);
    }
    this.drawDrones(s.counts[0] ?? 0, time);

    const pulse = canTap ? 0.18 + 0.08 * Math.sin(time * 3) : 0.1;
    this.glow
      .clear()
      .circle(0, 0, ROCK.r * 1.18)
      .fill({ color: COLORS.ore, alpha: pulse * 0.5 })
      .circle(0, 0, ROCK.r * 1.08)
      .fill({ color: COLORS.ore, alpha: pulse });

    for (const p of this.pops) {
      if (p.life <= 0) continue;
      p.life -= dt * 1.2;
      p.text.y += p.vy * dt;
      p.text.alpha = Math.max(0, p.life);
      if (p.life <= 0) p.text.visible = false;
    }
  }

  private surface(angle: number): number {
    const t = (((angle / (Math.PI * 2)) % 1) + 1) % 1;
    return ROCK.r * this.outline[Math.floor(t * this.outline.length) % this.outline.length]!;
  }

  private drawStars(): void {
    // Deterministic star field.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      this.stars.circle(rnd() * 1280, rnd() * 720, rnd() * 1.8 + 0.4).fill({ color: theme.colors.textMuted, alpha: 0.15 + rnd() * 0.4 });
    }
  }

  private drawRock(): void {
    const pts: number[] = [];
    this.outline.forEach((k, i) => {
      const a = (i / this.outline.length) * Math.PI * 2;
      pts.push(Math.cos(a) * ROCK.r * k, Math.sin(a) * ROCK.r * k);
    });
    inkPoly(this.rockBody, theme, pts, COLORS.rock, { width: 5, seed: 17 });
    // Hatched shading on the lower right, where the rock turns away from the light.
    hatchRect(this.rockBody, 20, 70, 110, 70, inkColour(theme, COLORS.rock), 0.5, 10, 2);
    hatchRect(this.rockBody, -120, 110, 80, 50, inkColour(theme, COLORS.rock), 0.4, 10, 2);
    // Craters.
    const craters: [number, number, number][] = [
      [-80, -60, 34],
      [70, 40, 26],
      [-30, 90, 20],
      [100, -90, 16],
      [-130, 40, 14],
    ];
    for (const [x, y, r] of craters) {
      inkCircle(this.rockBody, theme, x, y, r, COLORS.rockDark, { width: 3, seed: Math.round(x + y) });
    }
    // Ore veins.
    for (let i = 0; i < 9; i++) {
      const a = i * GOLDEN * 2;
      const d = ROCK.r * (0.3 + 0.5 * ((i * 37) % 10) / 10);
      inkCircle(this.rockBody, theme, Math.cos(a) * d, Math.sin(a) * d, 7, COLORS.ore, { width: 2.5, seed: i + 3 });
    }
  }

  /** Smelters, habitats and drills sit on the rock surface in a fixed order, so the rock fills up. */
  private drawBuildings(s: ColonyState): void {
    const g = this.buildings.clear();
    const kinds: [number, (x: number, y: number, a: number) => void][] = [
      [s.counts[1] ?? 0, (x, y) => {
        inkRect(g, theme, x - 11, y - 11, 22, 22, objectRadius(theme, 22, 22), COLORS.smelter, { width: 3, seed: 3 });
        inkRect(g, theme, x + 3, y - 22, 7, 12, 2, COLORS.smelterChimney, { width: 2.5, seed: 4 });
      }],
      [s.counts[2] ?? 0, (x, y) => {
        inkCircle(g, theme, x, y, 13, COLORS.habitat, { width: 3, seed: 5 });
        g.circle(x, y, 4).fill(COLORS.light);
      }],
      [s.counts[3] ?? 0, (x, y, a) => {
        const c = Math.cos(a);
        const sn = Math.sin(a);
        // A small tower pointing outward from the rock.
        inkPoly(g, theme, [x - sn * 10, y + c * 10, x + sn * 10, y - c * 10, x + c * 34, y + sn * 34], COLORS.drill, { width: 3, seed: 6 });
      }],
    ];
    // Landing pads: every drone bought lights a pad on the inner rock, so the very first purchase visibly changes the rock.
    const pads = Math.min(s.counts[0] ?? 0, MAX_PADS);
    for (let i = 0; i < pads; i++) {
      const a = i * GOLDEN + 2;
      const d = this.surface(a) * (0.3 + 0.2 * ((i * 7) % 5) / 4);
      g.circle(Math.cos(a) * d, Math.sin(a) * d, 11).fill({ color: COLORS.drone, alpha: 0.25 });
      g.circle(Math.cos(a) * d, Math.sin(a) * d, 5).fill(COLORS.light);
    }
    let slot = 0;
    kinds.forEach(([count, drawOne], kind) => {
      const n = Math.min(count, MAX_DRAWN_PER_KIND);
      for (let i = 0; i < n; i++, slot++) {
        // Golden-angle spiral around the rim, alternating rim and inner ring.
        const a = slot * GOLDEN + kind * 0.7;
        const ring = slot % 3 === 2 ? 0.62 : 0.86;
        const d = this.surface(a) * ring;
        drawOne(Math.cos(a) * d, Math.sin(a) * d, a);
      }
    });
    // The colony beacon: one light per launch.
    for (let i = 0; i < Math.min(s.launches, 8); i++) g.star(-40 + i * 12, -ROCK.r * 0.2, 5, 6, 3).fill(COLORS.light);
  }

  private drawDrones(count: number, time: number): void {
    const g = this.drones.clear();
    const n = Math.min(count, MAX_DRONES);
    for (let i = 0; i < n; i++) {
      const speed = 0.4 + (i % 5) * 0.08;
      const a = time * speed + i * GOLDEN;
      const d = ROCK.r * (1.12 + (i % 4) * 0.07);
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d * 0.85;
      g.circle(x, y, 6).fill(COLORS.drone).circle(x, y, 2.5).fill(COLORS.droneCore);
    }
  }
}

/** A simple rocket for the launch screen. */
export function drawRocket(g: Graphics, x: number, y: number, flame: number): Graphics {
  return g
    .clear()
    .poly([x, y - 70, x + 24, y - 20, x + 24, y + 30, x - 24, y + 30, x - 24, y - 20])
    .fill(COLORS.light)
    .circle(x, y - 10, 10)
    .fill(COLORS.habitat)
    .poly([x - 24, y + 10, x - 44, y + 40, x - 24, y + 30])
    .fill(COLORS.smelter)
    .poly([x + 24, y + 10, x + 44, y + 40, x + 24, y + 30])
    .fill(COLORS.smelter)
    .poly([x - 14, y + 30, x + 14, y + 30, x, y + 50 + flame * 30])
    .fill(COLORS.ore);
}
