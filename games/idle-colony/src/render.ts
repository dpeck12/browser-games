import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import { rockCapacity, type ColonyEvent, type ColonyState } from "./sim/economy";

/**
 * The colony view: a lumpy rock that fills up with buildings and drones as
 * the player buys them, plus floating "+12" pops. Plain Graphics only.
 */

export const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";
export const style = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => ({
  fill: "#ffffff",
  fontFamily: FONT,
  fontSize: size,
  fontWeight: "700",
  ...extra,
});

export const ROCK = { x: 390, y: 400, r: 220 };

/** Buildings drawn on the rock surface (beyond this they are counted, not drawn). */
const MAX_DRAWN_PER_KIND = 24;
const MAX_DRONES = 40;
const GOLDEN = 2.399963;

const COLORS = {
  rock: 0x6b5b7b,
  rockDark: 0x4a3f57,
  rockLight: 0x8c7aa0,
  ore: 0xffc95c,
  smelter: 0xff8a4c,
  habitat: 0x7fe3ff,
  drill: 0xc9a7ff,
  drone: 0xfff2a8,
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
      const text = new Text({ text: "", style: style(32, { fill: "#ffd36b", stroke: { color: "#1b1026", width: 5 } }) });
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
      g.circle(x, y, 48 + pulse * 10).fill({ color: 0xffd36b, alpha: 0.2 * fade });
      g.circle(x, y, 30).fill({ color: 0xffd36b, alpha: 0.95 * fade }).stroke({ color: 0xffffff, width: 4, alpha: fade });
      g.poly([x, y - 16, x + 11, y, x, y + 16, x - 11, y]).fill({ color: 0xfff7d0, alpha: fade });
      return;
    }
    const color = ev.kind === "meteors" ? 0xff8a4c : 0x7fe3ff;
    g.circle(ROCK.x, ROCK.y, ROCK.r + 16 + pulse * 6).stroke({ color, width: 7, alpha: 0.35 + 0.35 * pulse });
    if (ev.kind === "meteors") {
      // A few streaks falling past the rock.
      for (let i = 0; i < 6; i++) {
        const x = ROCK.x - 260 + ((i * 97 + time * 220) % 520);
        const y = ROCK.y - 300 + ((i * 131 + time * 380) % 560);
        g.moveTo(x, y).lineTo(x - 26, y - 44).stroke({ color: 0xffb27a, width: 4, alpha: 0.7 });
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
      this.stars.circle(rnd() * 1280, rnd() * 720, rnd() * 1.8 + 0.4).fill({ color: 0xffffff, alpha: 0.25 + rnd() * 0.5 });
    }
  }

  private drawRock(): void {
    const pts: number[] = [];
    this.outline.forEach((k, i) => {
      const a = (i / this.outline.length) * Math.PI * 2;
      pts.push(Math.cos(a) * ROCK.r * k, Math.sin(a) * ROCK.r * k);
    });
    this.rockBody.poly(pts).fill(COLORS.rock).stroke({ color: COLORS.rockDark, width: 6 });
    // Craters.
    const craters: [number, number, number][] = [
      [-80, -60, 34],
      [70, 40, 26],
      [-30, 90, 20],
      [100, -90, 16],
      [-130, 40, 14],
    ];
    for (const [x, y, r] of craters) {
      this.rockBody.circle(x, y, r).fill(COLORS.rockDark).circle(x - r * 0.25, y - r * 0.25, r * 0.6).fill({ color: COLORS.rockLight, alpha: 0.25 });
    }
    // Ore veins.
    for (let i = 0; i < 9; i++) {
      const a = i * GOLDEN * 2;
      const d = ROCK.r * (0.3 + 0.5 * ((i * 37) % 10) / 10);
      this.rockBody.circle(Math.cos(a) * d, Math.sin(a) * d, 6).fill({ color: COLORS.ore, alpha: 0.8 });
    }
  }

  /** Smelters, habitats and drills sit on the rock surface in a fixed order, so the rock fills up. */
  private drawBuildings(s: ColonyState): void {
    const g = this.buildings.clear();
    const kinds: [number, (x: number, y: number, a: number) => void][] = [
      [s.counts[1] ?? 0, (x, y) => g.roundRect(x - 11, y - 11, 22, 22, 4).fill(COLORS.smelter).rect(x + 3, y - 20, 6, 10).fill(0x9a5536)],
      [s.counts[2] ?? 0, (x, y) => g.circle(x, y, 13).fill(COLORS.habitat).circle(x, y, 6).fill({ color: 0xffffff, alpha: 0.7 })],
      [s.counts[3] ?? 0, (x, y, a) => {
        const c = Math.cos(a);
        const sn = Math.sin(a);
        // A small tower pointing outward from the rock.
        g.poly([x - sn * 10, y + c * 10, x + sn * 10, y - c * 10, x + c * 34, y + sn * 34]).fill(COLORS.drill);
      }],
    ];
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
    for (let i = 0; i < Math.min(s.launches, 8); i++) g.star(-40 + i * 12, -ROCK.r * 0.2, 5, 6, 3).fill(0xffffff);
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
      g.circle(x, y, 6).fill(COLORS.drone).circle(x, y, 2.5).fill(0x3a2a10);
    }
  }
}

/** A simple rocket for the launch screen. */
export function drawRocket(g: Graphics, x: number, y: number, flame: number): Graphics {
  return g
    .clear()
    .poly([x, y - 70, x + 24, y - 20, x + 24, y + 30, x - 24, y + 30, x - 24, y - 20])
    .fill(0xeeeaf7)
    .circle(x, y - 10, 10)
    .fill(0x7fe3ff)
    .poly([x - 24, y + 10, x - 44, y + 40, x - 24, y + 30])
    .fill(0xff8a4c)
    .poly([x + 24, y + 10, x + 44, y + 40, x + 24, y + 30])
    .fill(0xff8a4c)
    .poly([x - 14, y + 30, x + 14, y + 30, x, y + 50 + flame * 30])
    .fill(0xffc95c);
}
