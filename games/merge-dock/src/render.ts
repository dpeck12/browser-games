import { Container, Graphics, Text } from "pixi.js";
import { SLOT_COUNT, TUNING, emptySlots, lineOf, tierOf, type DayState, type DockEvent } from "./sim/dock";

/** Dock layout on the 1280x720 design stage. */
export const SLOT = 150;
export const SLOT_GAP = 14;
export const DOCK_X = 548;
export const DOCK_Y = 168;
/** Where crates can be dropped to deliver them. */
export const SHIP_ZONE = { x: 30, y: 150, w: 470, h: 520 };
const SHIP_X = 265;
const SHIP_Y = 520;
const SIGN_Y = 200;

const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";

/** Harbour palettes: Fishers' Quay (sunny) and Tea Wharf (evening). */
const HARBOURS = [
  { sky: "#8fd3f4", seaTop: "#2b8fc4", seaBottom: "#145a8a", wave: "#7fd0f0", plank: "#b98552", plankDark: "#8a5a32", sun: "#ffe27a" },
  { sky: "#f4a97f", seaTop: "#3a7f9c", seaBottom: "#1c4a66", wave: "#ffd1a8", plank: "#9a6a52", plankDark: "#6e4533", sun: "#fff0c8" },
] as const;

/** Tea crates reuse the fish art in a green and purple palette. */
const TEA = [
  { body: "#000000", dark: "#000000" },
  { body: "#8fd46a", dark: "#4a8a2a" },
  { body: "#7d5aa8", dark: "#463066" },
  { body: "#d8f0b8", dark: "#7fa860" },
  { body: "#c79adf", dark: "#7a4a96" },
  { body: "#d6a54a", dark: "#8a6420" },
] as const;

const COLORS = {
  sky: "#8fd3f4",
  seaTop: "#2b8fc4",
  seaBottom: "#145a8a",
  wave: "#7fd0f0",
  plank: "#b98552",
  plankDark: "#8a5a32",
  slot: "#9c6a3e",
  slotEdge: "#d9a774",
  hull: "#c8402f",
  hullDark: "#7d2219",
  deck: "#f4e3c1",
  sign: "#fff6e0",
  signEdge: "#5b3a1e",
  tick: "#3fbf6a",
  tide: "#4ad0ff",
  tideLow: "#ff6b4a",
  glow: "#fff27a",
};

/** Per-tier look: fish, fish barrel, cold crate, pallet, container. */
const TIER = [
  { body: "#000000", dark: "#000000", size: 0 },
  { body: "#5cc8c0", dark: "#2a807a", size: 0.5 },
  { body: "#b9773d", dark: "#6e4220", size: 0.6 },
  { body: "#bfe6ff", dark: "#5d93b8", size: 0.7 },
  { body: "#ffb347", dark: "#a8641a", size: 0.8 },
  { body: "#e8504a", dark: "#8c2420", size: 0.92 },
];

interface SlotFx {
  ox: number;
  oy: number;
  scale: number;
  vs: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Flyer {
  tier: number;
  x0: number;
  y0: number;
  t: number;
}

interface Popup {
  text: Text;
  life: number;
}

export function slotCenter(i: number): { x: number; y: number } {
  const c = i % TUNING.cols;
  const r = Math.floor(i / TUNING.cols);
  return { x: DOCK_X + c * (SLOT + SLOT_GAP) + SLOT / 2, y: DOCK_Y + r * (SLOT + SLOT_GAP) + SLOT / 2 };
}

/** Slot under a design-space point, or -1. */
export function slotAt(x: number, y: number): number {
  for (let i = 0; i < SLOT_COUNT; i++) {
    const c = slotCenter(i);
    if (Math.abs(x - c.x) <= SLOT / 2 + SLOT_GAP / 2 && Math.abs(y - c.y) <= SLOT / 2 + SLOT_GAP / 2) return i;
  }
  return -1;
}

export function inShipZone(x: number, y: number): boolean {
  const z = SHIP_ZONE;
  return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
}

/**
 * Draws the harbour with plain shapes from the simulation state each frame.
 * Tweens (slides, pops, ship sailing) are view-only and never touch the sim.
 */
export class DockView {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly world = new Graphics();
  private readonly crates = new Graphics();
  private readonly top = new Graphics();
  private readonly popups = new Container();
  private readonly fx: SlotFx[] = Array.from({ length: SLOT_COUNT }, () => ({ ox: 0, oy: 0, scale: 1, vs: 0 }));
  private particles: Particle[] = [];
  private flyers: Flyer[] = [];
  private popupList: Popup[] = [];
  /** Ship's horizontal offset from its berth (negative: still sailing in). */
  private shipOffset = -600;
  private shipTarget = 0;
  private sailing: { offset: number; happy: boolean; lines: { tier: number; count: number; line?: number }[] } | null = null;
  private shake = 0;
  private harbour = 0;
  /** Order on the ship at the berth, kept so a ship sailing off still shows its sign. */
  private lastLines: { tier: number; count: number; line?: number }[] = [];

  /** Crate being dragged: drawn at the pointer instead of in its slot. */
  drag: { slot: number; x: number; y: number } | null = null;

  constructor() {
    this.drawBackground();
    this.root.addChild(this.bg, this.world, this.crates, this.top, this.popups);
  }

  /** Picks the harbour palette (0 = Fishers' Quay, 1 = Tea Wharf) and redraws the backdrop. */
  setHarbour(index: number): void {
    const h = Math.max(0, Math.min(HARBOURS.length - 1, Math.floor(index)));
    if (h === this.harbour) return;
    this.harbour = h;
    this.bg.clear();
    this.drawBackground();
  }

  /** Reset tweens for a fresh day. */
  reset(): void {
    for (const f of this.fx) Object.assign(f, { ox: 0, oy: 0, scale: 1, vs: 0 });
    this.particles = [];
    this.flyers = [];
    for (const p of this.popupList) p.text.destroy();
    this.popupList = [];
    this.shipOffset = -600;
    this.sailing = null;
    this.drag = null;
    this.shake = 0;
  }

  /** Crate let go somewhere it can't go: slide it back from where it was dropped. */
  snapBack(slot: number, x: number, y: number): void {
    const c = slotCenter(slot);
    this.fx[slot]!.ox = x - c.x;
    this.fx[slot]!.oy = y - c.y;
  }

  /** Turn simulation events into tweens. `dropAt` is where the dragged crate was released. */
  consume(s: DayState, dropAt: { x: number; y: number } | null): void {
    for (const e of s.events) this.onEvent(e, s, dropAt);
    s.events.length = 0;
  }

  private onEvent(e: DockEvent, s: DayState, dropAt: { x: number; y: number } | null): void {
    switch (e.type) {
      case "arrive": {
        const f = this.fx[e.slot]!;
        f.oy = -90;
        f.scale = 0.2;
        f.vs = 0;
        break;
      }
      case "merge": {
        // TODO(sound): merge pop, pitch rising with tier.
        const f = this.fx[e.to]!;
        f.ox = f.oy = 0;
        f.scale = 1.45;
        f.vs = 0;
        const c = slotCenter(e.to);
        this.burst(c.x, c.y, lookOf(e.tier).body, 10 + tierOf(e.tier) * 3);
        this.popup(c.x, c.y - 60, mergeWord(tierOf(e.tier)), "#ffffff");
        break;
      }
      case "move": {
        const from = dropAt ?? slotCenter(e.from);
        const c = slotCenter(e.to);
        this.fx[e.to]!.ox = from.x - c.x;
        this.fx[e.to]!.oy = from.y - c.y;
        break;
      }
      case "deliver": {
        // TODO(sound): cargo thunk on deck.
        const from = dropAt ?? slotCenter(e.slot);
        this.flyers.push({ tier: e.tier, x0: from.x, y0: from.y, t: 0 });
        this.popup(SHIP_X, SHIP_Y - 120, `+${2 ** (tierOf(e.tier) - 1)}`, "#ffe066");
        break;
      }
      case "ship-arrive":
        // TODO(sound): ship horn.
        this.shipOffset = -600;
        this.shipTarget = 0;
        break;
      case "ship-sail": {
        // TODO(sound): happy horn / sad horn.
        this.sailing = { offset: this.shipOffset, happy: e.happy, lines: s.ship?.order.lines ?? this.lastLines };
        if (e.happy) this.burst(SHIP_X, SIGN_Y + 40, COLORS.tick, 24);
        this.shipOffset = -600;
        break;
      }
      case "lost":
        // TODO(sound): loss sting.
        this.shake = 0.5;
        break;
      case "won":
        // TODO(sound): day-clear fanfare.
        break;
    }
  }

  draw(s: DayState, dt: number, time: number): void {
    this.animate(dt);
    const shakeX = this.shake > 0 ? Math.sin(time * 70) * 10 * this.shake : 0;
    this.root.x = shakeX;

    const w = this.world.clear();
    this.drawWaves(w, time);
    if (s.ship) this.lastLines = s.ship.order.lines;
    // The departing ship sails off to the left while the next one comes in.
    if (this.sailing) this.drawShip(w, SHIP_X + this.sailing.offset, time, null, this.sailing.happy);
    if (s.ship) this.drawShip(w, SHIP_X + this.shipOffset, time, s, true);
    this.drawSlots(w, s);

    const g = this.crates.clear();
    for (let i = 0; i < SLOT_COUNT; i++) {
      const tier = s.slots[i]!;
      if (!tier || this.drag?.slot === i) continue;
      const c = slotCenter(i);
      const f = this.fx[i]!;
      if (s.fog[i]! > 0) {
        // Hidden by fog: a few drifting puffs where the crate is, until it clears.
        const k = Math.min(1, s.fog[i]! / 0.6);
        for (let p = 0; p < 4; p++) {
          const a = time * 0.9 + p * 1.7 + i;
          g.circle(c.x + Math.cos(a) * 26, c.y + Math.sin(a * 1.3) * 20, 46 - p * 4).fill({ color: "#eef3f7", alpha: 0.86 * k + 0.1 });
        }
        continue;
      }
      drawCrate(g, tier, c.x + f.ox, c.y + f.oy + Math.sin(time * 2 + i) * 1.5, SLOT * f.scale);
    }
    for (const fl of this.flyers) {
      const k = easeInOut(Math.min(1, fl.t));
      const x = fl.x0 + (SHIP_X - fl.x0) * k;
      const y = fl.y0 + (SHIP_Y - 60 - fl.y0) * k - Math.sin(k * Math.PI) * 120;
      drawCrate(g, fl.tier, x, y, SLOT * (1 - 0.4 * k));
    }

    const t = this.top.clear();
    if (this.drag) {
      const tier = s.slots[this.drag.slot] ?? 0;
      if (tier) {
        // Highlight where this crate can go.
        for (let i = 0; i < SLOT_COUNT; i++) {
          if (i === this.drag.slot || s.slots[i] !== tier || tierOf(tier) >= TUNING.maxTier || s.fog[i]! > 0) continue;
          const c = slotCenter(i);
          t.roundRect(c.x - SLOT / 2, c.y - SLOT / 2, SLOT, SLOT, 18).stroke({ color: COLORS.glow, width: 6, alpha: 0.6 + 0.4 * Math.sin(time * 10) });
        }
        if (s.ship && (s.ship.needs[tier] ?? 0) > 0) {
          const z = SHIP_ZONE;
          t.roundRect(z.x, z.y, z.w, z.h, 24).stroke({ color: COLORS.glow, width: 6, alpha: 0.5 + 0.4 * Math.sin(time * 10) });
        }
        drawCrate(t, tier, this.drag.x, this.drag.y - 10, SLOT * 1.1);
      }
    }
    for (const p of this.particles) t.circle(p.x, p.y, 4 + 6 * p.life).fill({ color: p.color, alpha: Math.min(1, p.life * 2) });
  }

  private animate(dt: number): void {
    const decay = Math.exp(-dt * 14);
    for (const f of this.fx) {
      f.ox *= decay;
      f.oy *= decay;
      // Springy scale for pops and arrivals.
      f.vs += (1 - f.scale) * 260 * dt;
      f.vs *= Math.exp(-dt * 11);
      f.scale += f.vs * dt;
    }
    this.shipOffset += (this.shipTarget - this.shipOffset) * (1 - Math.exp(-dt * 3));
    if (this.sailing) {
      this.sailing.offset -= dt * 520;
      if (this.sailing.offset < -700) this.sailing = null;
    }
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 600 * dt;
      p.life -= dt * 1.6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const fl of this.flyers) fl.t += dt * 2.6;
    this.flyers = this.flyers.filter((f) => f.t < 1);
    for (const p of this.popupList) {
      p.life -= dt;
      p.text.y -= dt * 60;
      p.text.alpha = Math.min(1, p.life * 2);
      if (p.life <= 0) p.text.destroy();
    }
    this.popupList = this.popupList.filter((p) => p.life > 0);
    this.shake = Math.max(0, this.shake - dt);
  }

  private burst(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const sp = 220 + (i % 3) * 90;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150, life: 1, color });
    }
  }

  private popup(x: number, y: number, text: string, color: string): void {
    const t = new Text({
      text,
      style: { fill: color, fontFamily: FONT, fontSize: 34, fontWeight: "800", stroke: { color: "#3a2410", width: 6 } },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.popups.addChild(t);
    this.popupList.push({ text: t, life: 0.9 });
  }

  private drawBackground(): void {
    const g = this.bg;
    const pal = HARBOURS[this.harbour]!;
    g.rect(0, 0, 1280, 720).fill(pal.sky);
    // Sea on the left, dock planks on the right.
    g.rect(0, 120, 520, 600).fill(pal.seaTop);
    g.rect(0, 420, 520, 300).fill({ color: pal.seaBottom, alpha: 0.6 });
    g.rect(520, 100, 760, 620).fill(pal.plank);
    for (let y = 100; y < 720; y += 34) g.rect(520, y, 760, 3).fill(pal.plankDark);
    for (let x = 520; x < 1280; x += 190) g.rect(x, 100, 3, 620).fill({ color: pal.plankDark, alpha: 0.5 });
    // Bollards on the dock edge.
    for (const y of [180, 420, 660]) g.circle(520, y, 16).fill("#3d2a1a").circle(520, y, 10).fill("#5e4430");
    // Sun.
    g.circle(1000, 52, 30).fill(pal.sun);
  }

  private drawWaves(g: Graphics, time: number): void {
    for (let row = 0; row < 6; row++) {
      const y = 160 + row * 95;
      for (let x = -40 + ((time * 30 + row * 37) % 120); x < 520; x += 120) {
        g.roundRect(x, y + Math.sin(time * 1.5 + row) * 4, 54, 6, 3).fill({ color: HARBOURS[this.harbour]!.wave, alpha: 0.5 });
      }
    }
  }

  private drawSlots(g: Graphics, s: DayState): void {
    for (let i = 0; i < SLOT_COUNT; i++) {
      const c = slotCenter(i);
      if (s.blocked[i]) {
        // Not yet built: a dark, hatched plank with a padlock. The "Bigger dock" upgrade opens it.
        g.roundRect(c.x - SLOT / 2, c.y - SLOT / 2, SLOT, SLOT, 18).fill({ color: "#1a1008", alpha: 0.55 }).stroke({ color: COLORS.slotEdge, width: 3, alpha: 0.35 });
        for (let k = -2; k <= 2; k++) {
          const o = k * 38;
          g.moveTo(c.x - SLOT / 2 + 14 + Math.max(0, o), c.y - SLOT / 2 + 14 + Math.max(0, -o))
            .lineTo(c.x + SLOT / 2 - 14 + Math.min(0, o), c.y + SLOT / 2 - 14 + Math.min(0, -o))
            .stroke({ color: "#000000", width: 3, alpha: 0.18 });
        }
        g.roundRect(c.x - 18, c.y - 4, 36, 28, 5).fill({ color: "#d9c9a8", alpha: 0.8 });
        g.arc(c.x, c.y - 4, 11, Math.PI, 0).stroke({ color: "#d9c9a8", width: 5, alpha: 0.8 });
        continue;
      }
      g.roundRect(c.x - SLOT / 2, c.y - SLOT / 2, SLOT, SLOT, 18)
        .fill({ color: COLORS.slot, alpha: 0.75 })
        .stroke({ color: COLORS.slotEdge, width: 3, alpha: 0.6 });
    }
    // Crate chute: shows when the next crate lands.
    const p = 1 - s.arrivalTimer / s.day.arrivalInterval;
    const x = DOCK_X;
    const y = DOCK_Y - 40;
    const w = TUNING.cols * (SLOT + SLOT_GAP) - SLOT_GAP;
    g.roundRect(x, y, w, 14, 7).fill({ color: "#000000", alpha: 0.25 });
    const free = emptySlots(s).length;
    g.roundRect(x, y, Math.max(14, w * p), 14, 7).fill(free <= 2 ? COLORS.tideLow : "#ffe066");
  }

  private drawShip(g: Graphics, x: number, time: number, s: DayState | null, happy: boolean): void {
    const bob = Math.sin(time * 1.8) * 5;
    const y = SHIP_Y + bob;
    // Hull, deck, cabin, mast.
    g.poly([x - 190, y - 40, x + 190, y - 40, x + 150, y + 50, x - 160, y + 50]).fill(COLORS.hull);
    g.rect(x - 190, y - 48, 380, 12).fill(COLORS.deck);
    g.rect(x - 160, y + 20, 310, 10).fill(COLORS.hullDark);
    g.roundRect(x + 60, y - 120, 100, 72, 8).fill("#ffffff");
    for (let i = 0; i < 3; i++) g.circle(x + 82 + i * 28, y - 90, 8).fill("#7fc8f8");
    g.rect(x - 70, y - 260, 10, 212).fill("#5b3a1e");
    // Order sign hangs from the mast.
    const sx = x - 65;
    const sy = SIGN_Y + bob;
    const lines = s?.ship?.order.lines ?? this.sailing?.lines ?? [];
    const signW = Math.max(220, lines.length * 130 + 30);
    g.roundRect(sx - signW / 2, sy - 70, signW, 140, 16).fill(COLORS.sign).stroke({ color: COLORS.signEdge, width: 5 });
    if (s?.ship) {
      lines.forEach((l, i) => {
        const cx = sx - ((lines.length - 1) * 130) / 2 + i * 130;
        const code = (l.line ?? 0) * 10 + l.tier;
        const left = s.ship!.needs[code] ?? 0;
        drawCrate(g, code, cx - 22, sy - 8, 96, left === 0 ? 0.35 : 1);
        // Count as pips: one dot per crate still wanted, ticks for delivered.
        for (let k = 0; k < l.count; k++) {
          const px = cx + 34;
          const py = sy - 44 + k * 22;
          if (k < l.count - left) g.circle(px, py, 9).fill(COLORS.tick);
          else g.circle(px, py, 9).fill("#5b3a1e");
        }
      });
      // Tide bar under the sign.
      const ship = s.ship;
      const p = ship.tide / ship.tideMax;
      g.roundRect(sx - signW / 2, sy + 80, signW, 16, 8).fill({ color: "#000000", alpha: 0.3 });
      g.roundRect(sx - signW / 2, sy + 80, Math.max(16, signW * p), 16, 8).fill(p < 0.3 ? COLORS.tideLow : COLORS.tide);
    } else if (happy) {
      // Big tick on a filled order as it sails.
      g.moveTo(sx - 40, sy).lineTo(sx - 10, sy + 30).lineTo(sx + 45, sy - 35).stroke({ color: COLORS.tick, width: 16, cap: "round", join: "round" });
    } else {
      g.moveTo(sx - 35, sy - 35).lineTo(sx + 35, sy + 35).moveTo(sx + 35, sy - 35).lineTo(sx - 35, sy + 35).stroke({ color: COLORS.tideLow, width: 14, cap: "round" });
    }
  }
}

/** Look of a crate code: the tier's colours, with the tea palette on cargo line 1. */
function lookOf(code: number): { body: string; dark: string; size: number } {
  const tier = tierOf(code);
  const base = TIER[tier] ?? TIER[1]!;
  return lineOf(code) === 1 ? { ...base, ...TEA[tier]! } : base;
}

/** One crate (a crate code: tier, plus 10 for tea), centred on (x, y), fitting in a `size` box. */
export function drawCrate(g: Graphics, code: number, x: number, y: number, size: number, alpha = 1): void {
  const tier = tierOf(code);
  const tea = lineOf(code) === 1;
  const look = tier >= 1 && tier <= TUNING.maxTier ? lookOf(code) : undefined;
  if (!look) return;
  const s = size * look.size;
  const h = s / 2;
  g.ellipse(x, y + h * 0.95, h * 0.95, h * 0.18).fill({ color: "#000000", alpha: 0.18 * alpha });
  switch (tier) {
    case 1: {
      // Open crate with a fish poking out.
      g.roundRect(x - h, y - h * 0.4, s, h * 1.4, 6).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 4, alpha });
      g.ellipse(x - h * 0.1, y - h * 0.55, h * 0.6, h * 0.3).fill({ color: "#c9e8ff", alpha });
      g.poly([x + h * 0.45, y - h * 0.55, x + h * 0.85, y - h * 0.85, x + h * 0.85, y - h * 0.25]).fill({ color: "#c9e8ff", alpha });
      g.circle(x - h * 0.45, y - h * 0.6, h * 0.08).fill({ color: "#1b2a3a", alpha });
      g.rect(x - h, y + h * 0.2, s, 4).fill({ color: look.dark, alpha });
      break;
    }
    case 2: {
      // Barrel with hoops.
      g.roundRect(x - h * 0.8, y - h, h * 1.6, s, h * 0.5).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 4, alpha });
      for (const k of [-0.55, 0.55]) g.rect(x - h * 0.8, y + h * k - 3, h * 1.6, 6).fill({ color: "#5a5a5a", alpha });
      g.ellipse(x, y - h * 0.95, h * 0.6, h * 0.14).fill({ color: look.dark, alpha });
      break;
    }
    case 3: {
      // Insulated crate with a snowflake.
      g.roundRect(x - h, y - h, s, s, 10).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 5, alpha });
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.moveTo(x - Math.cos(a) * h * 0.55, y - Math.sin(a) * h * 0.55).lineTo(x + Math.cos(a) * h * 0.55, y + Math.sin(a) * h * 0.55);
      }
      g.stroke({ color: "#ffffff", width: 6, cap: "round", alpha });
      break;
    }
    case 4: {
      // Pallet stacked with boxes.
      g.rect(x - h, y + h * 0.6, s, h * 0.35).fill({ color: "#8a5a32", alpha });
      for (const [bx, by] of [[-1, -0.2], [0, -0.2], [-0.5, -1]] as const) {
        g.roundRect(x + bx * h, y + by * h, h, h * 0.8, 4).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 4, alpha });
      }
      break;
    }
    case 5: {
      // Shipping container with ridges.
      g.roundRect(x - h, y - h * 0.6, s, h * 1.25, 6).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 5, alpha });
      for (let i = 1; i < 7; i++) g.rect(x - h + (s * i) / 7 - 2, y - h * 0.5, 4, h * 1.05).fill({ color: look.dark, alpha: 0.6 * alpha });
      g.circle(x - h * 0.75, y - h * 0.4, 5).fill({ color: "#ffe066", alpha });
      break;
    }
  }
  // Tea crates carry a leaf, so the two cargo lines read without colour.
  if (tea) {
    g.ellipse(x + h * 0.55, y - h * 0.62, h * 0.3, h * 0.14).fill({ color: "#ffffff", alpha: 0.95 * alpha }).ellipse(x + h * 0.55, y - h * 0.62, h * 0.3, h * 0.14).stroke({ color: look.dark, width: 2, alpha });
  }
  // Tier pips along the bottom so tiers read without colour (gold for tea, white for fish).
  for (let i = 0; i < tier; i++) g.circle(x - (tier - 1) * 7 + i * 14, y + h * 0.95 + 12, 5).fill({ color: tea ? "#ffd84a" : "#ffffff", alpha: 0.9 * alpha });
}

function mergeWord(tier: number): string {
  return ["", "", "Pop!", "Nice!", "Great!", "Huge!"][tier] ?? "Pop!";
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
