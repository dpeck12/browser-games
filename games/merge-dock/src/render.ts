import { Container, Graphics, Text } from "pixi.js";
import { darken, displayStyle, drawGlow, drawShadow, drawVignette, lightColour, mix, moodGradient, objectRadius, verticalGradient } from "@bg/core";
import type { Cue } from "./sound";
import { theme } from "./theme";
import { prefersReducedMotion } from "./motion";
import { L, SLOT, SLOT_GAP } from "./layout";
import { DISCARD, SLOT_COUNT, TUNING, canDiscard, emptySlots, lineOf, tierOf, type DayState, type DockEvent } from "./sim/dock";

// Dock layout: every position comes from layout.ts (landscape 1280x720, or portrait 720 wide and 1280 to 1680 tall, #286, #290),
// read from `L` each time because the layout can change while the game runs.
export { SLOT, SLOT_GAP };

/** Harbour palettes from the theme: Fishers' Quay (sunny) and Tea Wharf (evening, the same hues darkened). */
const HARBOURS = [
  { sky: theme.colors.bg, seaTop: theme.materials.water!, seaBottom: darken(theme.materials.water!, 0.3), wave: theme.colors.bg, plank: theme.materials.wood!, plankDark: darken(theme.materials.wood!, 0.3), sun: theme.materials.fire! },
  { sky: darken(theme.colors.bg, 0.2), seaTop: darken(theme.materials.water!, 0.2), seaBottom: darken(theme.materials.water!, 0.5), wave: theme.colors.bg, plank: darken(theme.materials.wood!, 0.2), plankDark: darken(theme.materials.wood!, 0.5), sun: theme.materials.brick! },
] as const;

const COLORS = {
  slot: darken(theme.materials.wood!, 0.4),
  hull: theme.colors.primary,
  hullDark: darken(theme.colors.primary, 0.4),
  deck: theme.colors.surface,
  sign: theme.colors.surface,
  signPip: darken(theme.materials.wood!, 0.5),
  tick: theme.colors.positive,
  tide: theme.colors.bg,
  tideLow: theme.colors.danger,
  glow: theme.colors.bg,
  mast: darken(theme.materials.wood!, 0.5),
};

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Crate colour ramp (the design system's ramp rule): theme entities first, then the other materials in the fixed order
 * fire, gold, slime, glow, water, crystal, wood, grass, sand, brick, rust, ice, stone, metal, bone, cloud. Wood and water
 * are the dock and the sea, so cargo skips them, and so does any colour too close to one already taken (this theme has
 * several muddy olives), so neighbouring cargo stays distinguishable. Fish takes the even slots, tea the odd ones.
 */
function cargoRamp(): string[] {
  const m = theme.materials;
  const order = [...theme.entities, ...["fire", "gold", "slime", "glow", "water", "crystal", "wood", "grass", "sand", "brick", "rust", "ice", "stone", "metal", "bone", "cloud"].map((k) => m[k]!)];
  const skip = new Set([m.wood, m.water]);
  const out: string[] = [];
  for (const c of order) {
    if (skip.has(c) || out.includes(c)) continue;
    const [r, g, b] = hexRgb(c);
    if (out.every((o) => Math.hypot(r - hexRgb(o)[0], g - hexRgb(o)[1], b - hexRgb(o)[2]) >= 36)) out.push(c);
  }
  for (const c of order) if (out.length < 10 && !skip.has(c) && !out.includes(c)) out.push(c);
  return out;
}
const RAMP = cargoRamp();
// Cargo is lifted 25% toward the light colour (29 Nov) so a crate reads as the brightest thing on the dark brown wells, also at
// 315 px. The same shift applies to every ramp colour, so neighbouring cargo stays as distinguishable as before.
const mkLook = (c: string): { body: string; dark: string } => ({ body: mix(c, lightColour(theme), 0.25), dark: darken(c, 0.35) });
/** Per-tier look: fish line (even ramp slots) and tea line (odd slots), with a size per tier. */
const TIER = [0, 0.5, 0.6, 0.7, 0.8, 0.92];
const FISH = [undefined, ...[0, 2, 4, 6, 8].map((i) => mkLook(RAMP[i]!))];
const TEA = [undefined, ...[1, 3, 5, 7, 9].map((i) => mkLook(RAMP[i]!))];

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
  return { x: L.DOCK_X + c * (SLOT + SLOT_GAP) + SLOT / 2, y: L.DOCK_Y + r * (SLOT + SLOT_GAP) + SLOT / 2 };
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
  const z = L.SHIP_ZONE;
  return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
}

/**
 * Overboard drop target (#308, only used while `DISCARD.enabled`): a 220 x 96 design px pad in the bottom-left corner of the
 * ship zone, so it is derived from `L` and moves with the layout (landscape and every portrait height). It is checked after
 * the ship, and only for a crate the ship does not want, so a drop near it never throws away cargo.
 */
export function discardRect(): { x: number; y: number; w: number; h: number } {
  const z = L.SHIP_ZONE;
  return { x: z.x + 10, y: z.y + z.h - 106, w: 220, h: 96 };
}

export function inDiscardZone(x: number, y: number): boolean {
  const r = discardRect();
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/**
 * Draws the harbour with plain shapes from the simulation state each frame.
 * Tweens (slides, pops, ship sailing) are view-only and never touch the sim.
 */
export class DockView {
  readonly root = new Container();
  /** Sound hook: PlayScene points this at its DockSound. */
  cue: ((c: Cue) => void) | null = null;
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

  /**
   * Title screen (#235): when on and no real ship is berthed, a demo ship with an order sign sits at the berth and its tide
   * bar slowly runs down and refills, so the hook (every ship leaves on the tide) shows before the first tap.
   */
  titleDemo = false;

  /** Crate being dragged: drawn at the pointer instead of in its slot. */
  drag: { slot: number; x: number; y: number } | null = null;

  /** Crate picked by a tap or by Enter (#308): ringed, with its targets lit like a drag. */
  selected: number | null = null;
  /** Keyboard cursor (#308): null until a key moves it, and again after a pointer press. */
  cursor: number | null = null;
  /** `prefers-reduced-motion`: no pops, arrival drops, bobbing, fog drift, shake, pulsing or particles. Re-read by PlayScene each day. */
  reducedMotion = prefersReducedMotion();

  /** Label on the Overboard pad (only visible while a crate that can go overboard is being dragged). */
  private readonly discardLabel = new Text({ text: "Overboard", style: displayStyle(theme, 34, { fill: theme.colors.onPrimary, stroke: { color: theme.colors.ink, width: 6 } }) });

  constructor() {
    this.drawBackground();
    this.discardLabel.anchor.set(0.5);
    this.discardLabel.visible = false;
    this.root.addChild(this.bg, this.world, this.crates, this.top, this.discardLabel, this.popups);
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

  /**
   * The stage shape changed (rotation, a taller screen): redraw the backdrop for it and drop the effects that hold positions
   * of the old one (slot offsets, particles, crates in flight, popups). The ship keeps its berth, so a rotation does not make it sail in again.
   */
  relayout(): void {
    for (const f of this.fx) Object.assign(f, { ox: 0, oy: 0, scale: 1, vs: 0 });
    this.particles = [];
    this.flyers = [];
    for (const p of this.popupList) p.text.destroy();
    this.popupList = [];
    this.drag = null;
    this.bg.clear();
    this.drawBackground();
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
        if (this.reducedMotion) break;
        const f = this.fx[e.slot]!;
        f.oy = -90;
        f.scale = 0.2;
        f.vs = 0;
        break;
      }
      case "merge": {
        this.cue?.({ kind: "merge", tier: tierOf(e.tier) });
        const f = this.fx[e.to]!;
        f.ox = f.oy = 0;
        f.scale = this.reducedMotion ? 1 : 1.45;
        f.vs = 0;
        const c = slotCenter(e.to);
        if (!this.reducedMotion) this.burst(c.x, c.y, (lookOf(e.tier)?.body ?? theme.colors.bg), 10 + tierOf(e.tier) * 3);
        this.popup(c.x, c.y - 60, mergeWord(tierOf(e.tier)), theme.colors.onPrimary);
        break;
      }
      case "move": {
        const from = dropAt ?? slotCenter(e.from);
        const c = slotCenter(e.to);
        if (this.reducedMotion) break;
        this.fx[e.to]!.ox = from.x - c.x;
        this.fx[e.to]!.oy = from.y - c.y;
        break;
      }
      case "deliver": {
        this.cue?.({ kind: "deliver" });
        const from = dropAt ?? slotCenter(e.slot);
        if (!this.reducedMotion) this.flyers.push({ tier: e.tier, x0: from.x, y0: from.y, t: 0 });
        this.popup(L.SHIP_X, L.SHIP_Y - 120, `+${2 ** (tierOf(e.tier) - 1)}`, theme.colors.bg);
        break;
      }
      case "discard": {
        const r = discardRect();
        this.popup(r.x + r.w / 2, r.y - 20, "Overboard", theme.colors.onPrimary);
        if (!this.reducedMotion) this.burst(r.x + r.w / 2, r.y + r.h / 2, lookOf(e.tier)?.body ?? theme.colors.bg, 12);
        break;
      }
      case "ship-arrive":
        this.cue?.({ kind: "ship-arrive" });
        this.shipOffset = -600;
        this.shipTarget = 0;
        break;
      case "ship-sail": {
        this.cue?.({ kind: "sail", happy: e.happy });
        this.sailing = { offset: this.shipOffset, happy: e.happy, lines: s.ship?.order.lines ?? this.lastLines };
        if (e.happy && !this.reducedMotion) this.burst(L.SHIP_X, L.SIGN_Y + 40, COLORS.tick, 24);
        this.shipOffset = -600;
        break;
      }
      case "lost":
        this.cue?.({ kind: "lost" });
        if (!this.reducedMotion) this.shake = 0.5;
        break;
      case "won":
        // The day-clear fanfare is the "day" sample that PlayScene plays when the day ends.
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
    if (this.titleDemo && !s.ship && !this.sailing) {
      const needs = new Array<number>(30).fill(0);
      needs[2] = 1;
      needs[3] = 1;
      // Tide swings between about 20% and 80% (red under 30%), a slow 12 second cycle.
      const tide = 0.5 + 0.32 * Math.sin(time * 0.52);
      const order = { lines: [{ tier: 2, count: 2 }, { tier: 3, count: 1 }] };
      const demo = { ship: { index: 0, order, needs, tide, tideMax: 1 } } as unknown as DayState;
      this.drawShip(w, L.SHIP_X, time, demo, true);
    }
    // The departing ship sails off to the left while the next one comes in.
    if (this.sailing) this.drawShip(w, L.SHIP_X + this.sailing.offset, time, null, this.sailing.happy);
    if (s.ship) this.drawShip(w, L.SHIP_X + this.shipOffset, time, s, true);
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
          const a = (this.reducedMotion ? 0 : time * 0.9) + p * 1.7 + i;
          g.circle(c.x + Math.cos(a) * 26, c.y + Math.sin(a * 1.3) * 20, 46 - p * 4).fill({ color: theme.colors.surface, alpha: 0.86 * k + 0.1 });
        }
        continue;
      }
      drawCrate(g, tier, c.x + f.ox, c.y + f.oy + (this.reducedMotion ? 0 : Math.sin(time * 2 + i) * 1.5), SLOT * f.scale);
    }
    for (const fl of this.flyers) {
      const k = easeInOut(Math.min(1, fl.t));
      const x = fl.x0 + (L.SHIP_X - fl.x0) * k;
      const y = fl.y0 + (L.SHIP_Y - 60 - fl.y0) * k - Math.sin(k * Math.PI) * 120;
      drawCrate(g, fl.tier, x, y, SLOT * (1 - 0.4 * k));
    }

    const t = this.top.clear();
    this.discardLabel.visible = false;
    // A crate in hand: dragged, or selected by a tap or Enter (#308). Its targets light up the same way.
    const lifted = this.drag?.slot ?? this.selected ?? -1;
    const pulse = this.reducedMotion ? 0 : Math.sin(time * 10);
    if (lifted >= 0) {
      const tier = s.slots[lifted] ?? 0;
      if (tier) {
        // Highlight where this crate can go.
        for (let i = 0; i < SLOT_COUNT; i++) {
          if (i === lifted || s.slots[i] !== tier || tierOf(tier) >= TUNING.maxTier || s.fog[i]! > 0) continue;
          const c = slotCenter(i);
          t.roundRect(c.x - SLOT / 2, c.y - SLOT / 2, SLOT, SLOT, theme.shape.radius).stroke({ color: COLORS.glow, width: 6, alpha: 0.6 + 0.4 * pulse });
        }
        if (s.ship && (s.ship.needs[tier] ?? 0) > 0) {
          const z = L.SHIP_ZONE;
          t.roundRect(z.x, z.y, z.w, z.h, theme.shape.panel).stroke({ color: COLORS.glow, width: 6, alpha: 0.5 + 0.4 * pulse });
        }
        if (this.drag && DISCARD.enabled && canDiscard(s, this.drag.slot)) {
          // Overboard pad: shown only while dragging a crate that can go (a charge is held, the ship does not want it).
          const r = discardRect();
          const over = inDiscardZone(this.drag.x, this.drag.y);
          t.roundRect(r.x, r.y, r.w, r.h, theme.shape.panel).fill({ color: COLORS.hullDark, alpha: over ? 0.9 : 0.6 }).stroke({ color: COLORS.glow, width: over ? 8 : 4, alpha: 0.9 });
          this.discardLabel.position.set(r.x + r.w / 2, r.y + r.h / 2);
          this.discardLabel.visible = true;
        }
        if (this.drag) drawCrate(t, tier, this.drag.x, this.drag.y - 10, SLOT * 1.1);
      }
    }
    // Selected crate: a solid ring with corner ticks, so it reads without colour or motion.
    if (this.selected !== null && s.slots[this.selected]) this.drawMarker(t, this.selected, 10, 1);
    // Keyboard cursor: a thinner ring with a gap at each side (dashed look), so it differs from the selection by shape.
    if (this.cursor !== null) this.drawMarker(t, this.cursor, 5, 0.85, true);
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
      style: displayStyle(theme, 34, { fill: color, stroke: { color: theme.colors.ink, width: 6 } }),
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.popups.addChild(t);
    this.popupList.push({ text: t, life: 0.9 });
  }

  /**
   * Portrait backdrop (#286): the same harbour turned a quarter turn. The sea runs across the top, the dock planks across
   * the bottom, and the dock edge (shadow, foam, bollards) is horizontal at `EDGE`.
   */
  private drawBackgroundPortrait(): void {
    const g = this.bg;
    const pal = HARBOURS[this.harbour]!;
    const { W, H, EDGE: e, SUN } = L;
    const light = lightColour(theme);
    g.rect(0, 0, W, H).fill(moodGradient(theme, pal.sky));
    // The sun sets on the horizon at the right, between the header text and the Mute and Pause buttons' row.
    drawGlow(g, theme, SUN.x, SUN.y, 40, pal.sun);
    g.circle(SUN.x, SUN.y, 40).fill(pal.sun).circle(SUN.x - 10, SUN.y - 12, 11).fill({ color: light, alpha: 0.3 });
    // The lower, darker band starts halfway down the sea (y 370 on the 1280 stage).
    const seaMid = Math.round(120 + (e - 120) / 2);
    g.rect(0, 120, W, e - 120).fill(verticalGradient(mix(pal.seaTop, light, 0.18), pal.seaTop));
    g.rect(0, seaMid, W, e - seaMid).fill(verticalGradient(mix(pal.seaBottom, pal.seaTop, 0.4), pal.seaBottom));
    g.rect(0, 120, W, 6).fill({ color: light, alpha: 0.35 });
    g.rect(0, e, W, H - e).fill(pal.plank);
    for (let y = e; y < H; y += 34) g.rect(0, y, W, 3).fill(pal.plankDark);
    for (let x = 0; x < W; x += 190) g.rect(x, e, 3, H - e).fill({ color: pal.plankDark, alpha: 0.5 });
    for (let i = 0; i < 9; i++) {
      const w = 70 - i * 6;
      g.roundRect(SUN.x - w / 2 + (i % 2 ? 8 : -8), 150 + i * 30, w, 7, 3).fill({ color: light, alpha: 0.55 - i * 0.05 });
    }
    // Plank grain and knots from fixed offsets, so the dock looks the same every frame and every run.
    for (let y = e + 17; y < H; y += 34) {
      for (let k = 0; k < 3; k++) {
        const gx = (y * 7 + k * 211) % (W - 130);
        g.roundRect(gx, y, 60 + ((y + k * 37) % 70), 2, 1).fill({ color: pal.plankDark, alpha: 0.28 });
      }
      const kx = 30 + ((y * 13) % (W - 60));
      g.ellipse(kx, y, 9, 5).fill({ color: pal.plankDark, alpha: 0.35 }).ellipse(kx - 2, y - 1, 4, 2).fill({ color: light, alpha: 0.12 });
    }
    for (let i = 4; i >= 1; i--) g.rect(0, e - i * 12, W, i * 12).fill({ color: "#000000", alpha: 0.05 });
    g.rect(0, e - 12, W, 12).fill({ color: light, alpha: 0.22 });
    g.rect(0, e, W, 8).fill({ color: light, alpha: 0.28 });
    g.rect(0, e + 8, W, 4).fill({ color: pal.plankDark, alpha: 0.4 });
    for (const x of [100, 360, 620]) g.circle(x, e, 16).fill(theme.colors.ink).circle(x, e, 10).fill(theme.materials.metal!).circle(x - 4, e - 4, 4).fill({ color: light, alpha: 0.5 });
    drawVignette(g, theme, W, H);
  }

  private drawBackground(): void {
    if (L.portrait) {
      this.drawBackgroundPortrait();
      return;
    }
    const g = this.bg;
    const pal = HARBOURS[this.harbour]!;
    // Depth (#234): the sky and the sea are gradients (lighter at the horizon), the dock throws a soft shadow on the
    // water with a line of foam where they meet, the planks have a lit top edge, and the sun glows. All plain shapes
    // drawn once here, so the per-frame cost is unchanged.
    g.rect(0, 0, 1280, 720).fill(moodGradient(theme, pal.sky));
    // Sun, with a glow (#236). It sets on the horizon between the HUD text and the Skip button: drawn before the sea, so
    // the sea hides its lower half. It used to sit at (820, 52), in the HUD band, where it read as a stray orange button
    // behind Skip and the coin counter on every play frame.
    drawGlow(g, theme, 430, 128, 40, pal.sun);
    g.circle(430, 128, 40).fill(pal.sun).circle(420, 116, 11).fill({ color: lightColour(theme), alpha: 0.3 });
    // Sea on the left, dock planks on the right.
    g.rect(0, 120, 520, 600).fill(verticalGradient(mix(pal.seaTop, lightColour(theme), 0.18), pal.seaTop));
    g.rect(0, 420, 520, 300).fill(verticalGradient(mix(pal.seaBottom, pal.seaTop, 0.4), pal.seaBottom));
    g.rect(0, 120, 520, 6).fill({ color: lightColour(theme), alpha: 0.35 });
    g.rect(520, 100, 760, 620).fill(pal.plank);
    for (let y = 100; y < 720; y += 34) g.rect(520, y, 760, 3).fill(pal.plankDark);
    for (let x = 520; x < 1280; x += 190) g.rect(x, 100, 3, 620).fill({ color: pal.plankDark, alpha: 0.5 });
    // Sun reflection (depth): a column of short glints under the sun that widen and fade down the water.
    for (let i = 0; i < 9; i++) {
      const w = 70 - i * 6;
      g.roundRect(430 - w / 2 + (i % 2 ? 8 : -8), 150 + i * 30, w, 7, 3).fill({ color: lightColour(theme), alpha: 0.55 - i * 0.05 });
    }
    // Plank grain and knots, from fixed offsets so the dock looks the same every frame and every run.
    for (let y = 100 + 17; y < 720; y += 34) {
      for (let k = 0; k < 4; k++) {
        const gx = 520 + ((y * 7 + k * 211) % 700);
        g.roundRect(gx, y, 60 + ((y + k * 37) % 70), 2, 1).fill({ color: pal.plankDark, alpha: 0.28 });
      }
      const kx = 540 + ((y * 13) % 700);
      g.ellipse(kx, y, 9, 5).fill({ color: pal.plankDark, alpha: 0.35 }).ellipse(kx - 2, y - 1, 4, 2).fill({ color: lightColour(theme), alpha: 0.12 });
    }
    // Shadow of the dock on the water, then foam along the edge, then the lit top edge of the planks.
    for (let i = 4; i >= 1; i--) g.rect(520 - i * 12, 120, i * 12, 600).fill({ color: "#000000", alpha: 0.05 });
    g.rect(508, 120, 12, 600).fill({ color: lightColour(theme), alpha: 0.22 });
    g.rect(520, 100, 760, 8).fill({ color: lightColour(theme), alpha: 0.28 });
    g.rect(520, 108, 760, 4).fill({ color: pal.plankDark, alpha: 0.4 });
    // Bollards on the dock edge.
    for (const y of [180, 420, 660]) g.circle(520, y, 16).fill(theme.colors.ink).circle(520, y, 10).fill(theme.materials.metal!).circle(516, y - 4, 4).fill({ color: lightColour(theme), alpha: 0.5 });
    drawVignette(g, theme, 1280, 720);
  }

  private drawWaves(g: Graphics, time: number): void {
    // Landscape: six rows in the sea on the left. Portrait: rows across the sea on top.
    // The portrait sea grows with the screen: a row every 90 units while one still fits above the dock edge (5 rows at 1280).
    const rows = L.portrait ? Math.floor((L.EDGE - 160 - 60) / 90) + 1 : 6;
    const step = L.portrait ? 90 : 95;
    const xMax = L.portrait ? L.W : 520;
    for (let row = 0; row < rows; row++) {
      const y = 160 + row * step;
      for (let x = -40 + ((time * 30 + row * 37) % 120); x < xMax; x += 120) {
        g.roundRect(x, y + Math.sin(time * 1.5 + row) * 4, 54, 6, 3).fill({ color: HARBOURS[this.harbour]!.wave, alpha: 0.5 });
      }
    }
  }

  private drawSlots(g: Graphics, s: DayState): void {
    for (let i = 0; i < SLOT_COUNT; i++) {
      const c = slotCenter(i);
      if (s.blocked[i]) {
        // Not yet built: a dark, hatched plank with a padlock. The "Bigger dock" upgrade opens it.
        g.roundRect(c.x - SLOT / 2, c.y - SLOT / 2, SLOT, SLOT, theme.shape.radius).fill({ color: theme.colors.ink, alpha: 0.55 });
        for (let k = -2; k <= 2; k++) {
          const o = k * 38;
          g.moveTo(c.x - SLOT / 2 + 14 + Math.max(0, o), c.y - SLOT / 2 + 14 + Math.max(0, -o))
            .lineTo(c.x + SLOT / 2 - 14 + Math.min(0, o), c.y + SLOT / 2 - 14 + Math.min(0, -o))
            .stroke({ color: "#000000", width: 3, alpha: 0.18 });
        }
        g.roundRect(c.x - 18, c.y - 4, 36, 28, 5).fill({ color: theme.colors.surface, alpha: 0.9 });
        // The shackle is a half circle drawn from explicit points. `g.arc` with no current point is joined to the origin,
        // which drew a long line from the top-left corner to every padlock (same bug as the mute button's waves).
        for (let k = 0; k <= 10; k++) {
          const t = Math.PI + (Math.PI * k) / 10;
          const px = c.x + 11 * Math.cos(t);
          const py = c.y - 4 + 11 * Math.sin(t);
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke({ color: theme.colors.surface, width: 5, alpha: 0.9, cap: "round", join: "round" });
        continue;
      }
      g.roundRect(c.x - SLOT / 2, c.y - SLOT / 2, SLOT, SLOT, theme.shape.radius).fill({ color: COLORS.slot, alpha: 0.82 });
      // Sunk into the planks: a darker inner top edge and a light lower lip.
      g.roundRect(c.x - SLOT / 2 + 6, c.y - SLOT / 2 + 4, SLOT - 12, 12, 6).fill({ color: "#000000", alpha: 0.16 });
      g.roundRect(c.x - SLOT / 2 + 10, c.y + SLOT / 2 - 8, SLOT - 20, 4, 2).fill({ color: lightColour(theme), alpha: 0.14 });
    }
    // Crate chute: shows when the next crate lands.
    const p = 1 - s.arrivalTimer / s.day.arrivalInterval;
    const x = L.DOCK_X;
    const y = L.DOCK_Y - 40;
    const w = TUNING.cols * (SLOT + SLOT_GAP) - SLOT_GAP;
    g.roundRect(x, y, w, 14, 7).fill({ color: theme.colors.ink, alpha: 0.35 });
    const free = emptySlots(s).length;
    g.roundRect(x, y, Math.max(14, w * p), 14, 7).fill(free <= 2 ? COLORS.tideLow : theme.colors.bg);
  }

  /** Ring round a slot. `dashed` leaves a gap in the middle of each side; solid also gets heavy corner ticks. */
  private drawMarker(g: Graphics, slot: number, width: number, alpha: number, dashed = false): void {
    const c = slotCenter(slot);
    const h = SLOT / 2 + 4;
    const x0 = c.x - h;
    const y0 = c.y - h;
    const x1 = c.x + h;
    const y1 = c.y + h;
    const style = { color: dashed ? theme.colors.ink : COLORS.glow, width, alpha, cap: "round" as const, join: "round" as const };
    if (dashed) {
      const q = h * 0.55;
      g.moveTo(x0, y0 + q).lineTo(x0, y0).lineTo(x0 + q, y0).moveTo(x1 - q, y0).lineTo(x1, y0).lineTo(x1, y0 + q);
      g.moveTo(x0, y1 - q).lineTo(x0, y1).lineTo(x0 + q, y1).moveTo(x1 - q, y1).lineTo(x1, y1).lineTo(x1, y1 - q);
      g.stroke(style);
      return;
    }
    g.roundRect(x0, y0, x1 - x0, y1 - y0, theme.shape.radius).stroke(style);
    const t = 34;
    g.moveTo(x0 - 6, y0 + t).lineTo(x0 - 6, y0 - 6).lineTo(x0 + t, y0 - 6).moveTo(x1 + 6 - t, y0 - 6).lineTo(x1 + 6, y0 - 6).lineTo(x1 + 6, y0 + t);
    g.moveTo(x0 - 6, y1 - t).lineTo(x0 - 6, y1 + 6).lineTo(x0 + t, y1 + 6).moveTo(x1 + 6 - t, y1 + 6).lineTo(x1 + 6, y1 + 6).lineTo(x1 + 6, y1 - t);
    g.stroke({ color: theme.colors.ink, width: 8, cap: "round", join: "round" });
  }

  private drawShip(g: Graphics, x: number, time: number, s: DayState | null, happy: boolean): void {
    const bob = this.reducedMotion ? 0 : Math.sin(time * 1.8) * 5;
    const y = L.SHIP_Y + bob;
    // Shadow and foam on the water under the hull (depth, #234).
    g.ellipse(x - 5, y + 62, 205, 16).fill({ color: "#000000", alpha: 0.16 });
    g.ellipse(x - 5, y + 54, 190, 8).fill({ color: lightColour(theme), alpha: 0.35 });
    // Hull, deck, cabin, mast.
    g.poly([x - 190, y - 40, x + 190, y - 40, x + 150, y + 50, x - 160, y + 50]).fill(COLORS.hull);
    g.rect(x - 190, y - 48, 380, 12).fill(COLORS.deck);
    g.rect(x - 160, y + 20, 310, 10).fill(COLORS.hullDark);
    g.poly([x - 186, y - 36, x + 186, y - 36, x + 178, y - 20, x - 180, y - 20]).fill({ color: lightColour(theme), alpha: 0.18 });
    g.roundRect(x + 60, y - 120, 100, 72, 8).fill(theme.colors.bg);
    for (let i = 0; i < 3; i++) g.circle(x + 82 + i * 28, y - 90, 8).fill(theme.materials.water!);
    g.rect(x - 70, y - 260, 10, 212).fill(COLORS.mast);
    // Order sign hangs from the mast.
    const sx = x - 65;
    const sy = L.SIGN_Y + bob;
    const lines = s?.ship?.order.lines ?? this.sailing?.lines ?? [];
    const signW = Math.max(220, lines.length * 130 + 30);
    drawShadow(g, theme, sx - signW / 2, sy - 70, signW, 140, theme.shape.panel);
    g.roundRect(sx - signW / 2, sy - 70, signW, 140, theme.shape.panel).fill(COLORS.sign);
    g.roundRect(sx - signW / 2 + 12, sy - 66, signW - 24, 10, 5).fill({ color: lightColour(theme), alpha: 0.35 });
    if (s?.ship) {
      lines.forEach((l, i) => {
        const cx = sx - ((lines.length - 1) * 130) / 2 + i * 130;
        const code = (l.line ?? 0) * 10 + l.tier;
        const left = s.ship!.needs[code] ?? 0;
        drawCrate(g, code, cx - 22, sy - 8, 96, left === 0 ? 0.35 : 1);
        // Count as pips: one dot per crate still wanted, ticks for delivered. Radius 15 (30 units across) so they read at
        // phone size (#237); four still fit the 140-high sign.
        for (let k = 0; k < l.count; k++) {
          const px = cx + 36;
          const py = sy - 42 + k * 33;
          if (k < l.count - left) g.circle(px, py, 15).fill(COLORS.tick);
          else g.circle(px, py, 15).fill(COLORS.signPip);
        }
      });
      // Tide bar under the sign.
      const ship = s.ship;
      const p = ship.tide / ship.tideMax;
      g.roundRect(sx - signW / 2, sy + 80, signW, 22, 11).fill({ color: theme.colors.ink, alpha: 0.4 });
      const fillW = Math.max(22, signW * p);
      const low = p < 0.3;
      g.roundRect(sx - signW / 2, sy + 80, fillW, 22, 11).fill(low ? COLORS.tideLow : COLORS.tide);
      if (low) {
        // Not colour alone (#308): dark diagonal stripes across the low bar, a warning triangle at its left end, and (unless reduced
        // motion is on) a slow pulse of the stripes.
        const bx = sx - signW / 2;
        const sa = this.reducedMotion ? 0.55 : 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(time * 6));
        for (let k = 10; k < fillW - 6; k += 22) g.poly([bx + k, sy + 82, bx + k + 9, sy + 82, bx + k + 1, sy + 100, bx + k - 8, sy + 100]).fill({ color: theme.colors.ink, alpha: sa });
        const tx = bx + signW + 26;
        const ty = sy + 91;
        g.poly([tx, ty - 17, tx + 17, ty + 14, tx - 17, ty + 14]).fill(COLORS.tideLow).stroke({ color: theme.colors.ink, width: 3, join: "round" });
        g.rect(tx - 2, ty - 8, 4, 12).fill(theme.colors.ink);
        g.circle(tx, ty + 9, 2.5).fill(theme.colors.ink);
      }
    } else if (happy) {
      // Big tick on a filled order as it sails.
      g.moveTo(sx - 40, sy).lineTo(sx - 10, sy + 30).lineTo(sx + 45, sy - 35).stroke({ color: COLORS.tick, width: 16, cap: "round", join: "round" });
    } else {
      g.moveTo(sx - 35, sy - 35).lineTo(sx + 35, sy + 35).moveTo(sx + 35, sy - 35).lineTo(sx - 35, sy + 35).stroke({ color: COLORS.tideLow, width: 14, cap: "round" });
    }
  }
}

/** Look of a crate code: the tier's colours (fish or tea line) and size. */
function lookOf(code: number): { body: string; dark: string; size: number } | undefined {
  const tier = tierOf(code);
  const c = (lineOf(code) === 1 ? TEA : FISH)[tier];
  return c ? { ...c, size: TIER[tier]! } : undefined;
}

/** One crate (a crate code: tier, plus 10 for tea), centred on (x, y), fitting in a `size` box. */
export function drawCrate(g: Graphics, code: number, x: number, y: number, size: number, alpha = 1): void {
  const tier = tierOf(code);
  const tea = lineOf(code) === 1;
  const look = tier >= 1 && tier <= TUNING.maxTier ? lookOf(code) : undefined;
  if (!look) return;
  const s = size * look.size;
  const h = s / 2;
  const pale = theme.colors.bg;
  // Stand out from the planks (depth, 29 Nov): a pale lit pool behind the crate so a mid-tone crate does not merge with the
  // brown well at 315 px, and a wider, darker cast shadow under it.
  g.ellipse(x, y + h * 0.1, h * 1.15, h * 1.1).fill({ color: lightColour(theme), alpha: 0.2 * alpha });
  g.ellipse(x, y + h * 0.1, h * 0.95, h * 0.9).fill({ color: lightColour(theme), alpha: 0.12 * alpha });
  g.ellipse(x + h * 0.1, y + h * 0.98, h * 1.05, h * 0.22).fill({ color: "#000000", alpha: 0.38 * alpha });
  switch (tier) {
    case 1: {
      // Open crate with a fish poking out.
      g.roundRect(x - h, y - h * 0.4, s, h * 1.4, objectRadius(theme, s, h * 1.4)).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 4, alpha });
      g.ellipse(x - h * 0.1, y - h * 0.55, h * 0.6, h * 0.3).fill({ color: pale, alpha });
      g.poly([x + h * 0.45, y - h * 0.55, x + h * 0.85, y - h * 0.85, x + h * 0.85, y - h * 0.25]).fill({ color: pale, alpha });
      g.circle(x - h * 0.45, y - h * 0.6, h * 0.08).fill({ color: theme.colors.ink, alpha });
      g.rect(x - h, y + h * 0.2, s, 4).fill({ color: look.dark, alpha });
      break;
    }
    case 2: {
      // Barrel with hoops.
      g.roundRect(x - h * 0.8, y - h, h * 1.6, s, h * 0.5).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 4, alpha });
      for (const k of [-0.55, 0.55]) g.rect(x - h * 0.8, y + h * k - 3, h * 1.6, 6).fill({ color: theme.colors.ink, alpha: 0.55 * alpha });
      g.ellipse(x, y - h * 0.95, h * 0.6, h * 0.14).fill({ color: look.dark, alpha });
      break;
    }
    case 3: {
      // Insulated crate with a snowflake.
      g.roundRect(x - h, y - h, s, s, objectRadius(theme, s, s)).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 5, alpha });
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.moveTo(x - Math.cos(a) * h * 0.55, y - Math.sin(a) * h * 0.55).lineTo(x + Math.cos(a) * h * 0.55, y + Math.sin(a) * h * 0.55);
      }
      g.stroke({ color: theme.colors.onPrimary, width: 6, cap: "round", alpha });
      break;
    }
    case 4: {
      // Pallet stacked with boxes.
      g.rect(x - h, y + h * 0.6, s, h * 0.35).fill({ color: COLORS.mast, alpha });
      for (const [bx, by] of [[-1, -0.2], [0, -0.2], [-0.5, -1]] as const) {
        g.roundRect(x + bx * h, y + by * h, h, h * 0.8, objectRadius(theme, h, h * 0.8)).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 4, alpha });
      }
      break;
    }
    case 5: {
      // Shipping container with ridges.
      g.roundRect(x - h, y - h * 0.6, s, h * 1.25, objectRadius(theme, s, h * 1.25)).fill({ color: look.body, alpha }).stroke({ color: look.dark, width: 5, alpha });
      for (let i = 1; i < 7; i++) g.rect(x - h + (s * i) / 7 - 2, y - h * 0.5, 4, h * 1.05).fill({ color: look.dark, alpha: 0.6 * alpha });
      g.circle(x - h * 0.75, y - h * 0.4, 5).fill({ color: pale, alpha });
      break;
    }
  }
  // A soft highlight on the lit side of the body (depth, #234).
  g.ellipse(x - h * 0.4, y - h * 0.3, h * 0.3, h * 0.1).fill({ color: lightColour(theme), alpha: 0.3 * alpha });
  // Tea crates carry a leaf, so the two cargo lines read without colour.
  if (tea) {
    g.ellipse(x + h * 0.55, y - h * 0.62, h * 0.3, h * 0.14).fill({ color: theme.colors.onPrimary, alpha: 0.95 * alpha }).ellipse(x + h * 0.55, y - h * 0.62, h * 0.3, h * 0.14).stroke({ color: look.dark, width: 2, alpha });
  }
  // Tier pips along the bottom so tiers read without colour, on a dark pill so they show on any background.
  const pw = (tier - 1) * 18 + 34;
  g.roundRect(x - pw / 2, y + h * 0.95 + 4, pw, 22, 11).fill({ color: theme.colors.ink, alpha: 0.5 * alpha });
  for (let i = 0; i < tier; i++) g.circle(x - (tier - 1) * 9 + i * 18, y + h * 0.95 + 15, 7).fill({ color: pale, alpha: 0.95 * alpha });
}

function mergeWord(tier: number): string {
  return ["", "", "Pop!", "Nice!", "Great!", "Huge!"][tier] ?? "Pop!";
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
