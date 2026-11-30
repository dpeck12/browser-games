import { FixedStep, Rng } from "@bg/core";
import { initialState, merge, deliver, stepDay, filledCount, type DayState } from "./sim/dock";
import type { Policy, Action, DayResult } from "./sim/bots";
import { NO_UPGRADES, type DayConfig, type Order } from "./sim/types";

/**
 * Drag-time model for Merge Dock (#292). Pure and node-importable: no layout.ts import (it picks landscape or
 * portrait from the URL at load), so the geometry is copied here as named constants and pinned to layout.ts by
 * `drag-reach.test.ts`.
 *
 * What it is: a Fitts-law style estimate of how long one drag takes a player with one thumb, plus a fixed
 * "think" overhead per drag, so it can replace the bots' flat seconds-per-drag. What it is not: a measurement of a
 * real thumb. Every parameter below is an assumption chosen inside the range the touch Fitts literature reports
 * (see docs/merge-dock-portrait-reach.md for the sources and the ranges).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Everything the model needs from layout.ts, in design units. */
export interface Geometry {
  name: string;
  /** Stage size. */
  w: number;
  h: number;
  dockX: number;
  dockY: number;
  slot: number;
  gap: number;
  cols: number;
  zone: Rect;
  shipX: number;
  shipY: number;
  /** Portrait: held in one hand, the thumb pivots at the bottom corner. Landscape: held in two hands, no reach limit. */
  oneHanded: boolean;
}

/** Numbers copied from `src/layout.ts` (landscape, and portrait at 1280). `drag-reach.test.ts` fails if layout.ts drifts: it compares them with `computeLayout`. */
export const LANDSCAPE: Geometry = {
  name: "landscape",
  w: 1280,
  h: 720,
  dockX: 548,
  dockY: 168,
  slot: 150,
  gap: 14,
  cols: 4,
  zone: { x: 30, y: 150, w: 470, h: 520 },
  shipX: 265,
  shipY: 520,
  oneHanded: false,
};

/** Portrait stage at 1280 high. */
export const PORTRAIT: Geometry = {
  name: "portrait-1280",
  w: 720,
  h: 1280,
  dockX: 39,
  dockY: 690,
  slot: 150,
  gap: 14,
  cols: 4,
  zone: { x: 20, y: 130, w: 680, h: 490 },
  shipX: 350,
  shipY: 520,
  oneHanded: true,
};

/**
 * Portrait on a taller stage (#290): the dock stays bottom-anchored (so it moves down by the extra height) and the sea
 * absorbs the extra height. `shipFollowsDock` false: the ship and its sign stay where they are (top-anchored harbour),
 * so the dock-to-ship drag grows. true: the berth moves down with the dock, so it does not.
 */
export function portraitAt(stageH: number, shipFollowsDock = false): Geometry {
  const extra = stageH - PORTRAIT.h;
  return {
    ...PORTRAIT,
    name: `portrait-${stageH}${shipFollowsDock ? "-berth-follows" : ""}`,
    h: stageH,
    dockY: PORTRAIT.dockY + extra,
    // Berth follows the dock (what layout.ts does since #290): the zone keeps its size and moves down; otherwise the sea grows under it.
    zone: shipFollowsDock ? { ...PORTRAIT.zone, y: PORTRAIT.zone.y + extra } : { ...PORTRAIT.zone, h: PORTRAIT.zone.h + extra },
    shipY: PORTRAIT.shipY + (shipFollowsDock ? extra : 0),
  };
}

/** Model parameters. Defaults sit mid-range; `RANGE` gives the low (fast thumb) and high (slow thumb) ends. */
export interface Params {
  /** Fitts intercept, seconds: touch-down, lift-off and start-up of the movement. Literature: about 0.1 to 0.3. */
  a: number;
  /** Fitts slope, seconds per bit (1 / throughput). Touch throughput is about 3 to 7 bits/s, so b is 0.14 to 0.33. */
  b: number;
  /** Seconds per drag that are not hand movement: find the crate, decide, plan. Assumption; the bots' 1.0 s "fast" player is about this plus a short drag. */
  overhead: number;
  /** Width, along the drag, of a dock slot target (merge), design units. */
  slotTarget: number;
  /** Width, along the drag, the player treats the ship as when delivering (the visible hull), design units. */
  shipTarget: number;
  /** Phone screen width in CSS px (360 to 430) and mm per CSS px (about 0.16 on phones): sets mm per design unit. */
  phoneCssWidth: number;
  mmPerCss: number;
  /** One-handed comfortable thumb reach from the bottom corner, mm. Assumption: about 80 to 120. */
  reachMm: number;
  /** Seconds lost to shifting the grip when the release point is beyond reach. Assumption: 0.4 to 1.0. */
  regripSec: number;
  /** Per-drag spread of the movement time (lognormal sigma), for the sim only. */
  noise: number;
}

export const DEFAULTS: Params = {
  a: 0.15,
  b: 0.2,
  overhead: 0.45,
  slotTarget: 150,
  shipTarget: 160,
  phoneCssWidth: 390,
  mmPerCss: 0.16,
  reachMm: 100,
  regripSec: 0.6,
  noise: 0.2,
};

/** Plausible ends: fast (a practised thumb, big phone steady) and slow (casual, small phone, tired). */
export const RANGE = {
  fast: { ...DEFAULTS, a: 0.1, b: 0.14, overhead: 0.3, reachMm: 120, regripSec: 0.4 } as Params,
  slow: { ...DEFAULTS, a: 0.25, b: 0.33, overhead: 0.9, reachMm: 80, regripSec: 1.0 } as Params,
};

/** Millimetres per design unit: the stage is as wide as the phone's short side (portrait) or as tall (landscape): 720 units. */
export function mmPerUnit(p: Params): number {
  return (p.phoneCssWidth * p.mmPerCss) / 720;
}

/**
 * Tallest portrait stage at which a top-anchored ship (x 350, y 520) is still inside one-handed reach from the bottom-right
 * corner, for a given reach. Past it every delivery needs a regrip (the model's cliff). mid reach 100 mm gives about 1612.
 */
export function maxStageHeightInReach(p: Params = DEFAULTS): number {
  const r = p.reachMm / mmPerUnit(p);
  const dx = PORTRAIT.w - PORTRAIT.shipX;
  return Math.round(PORTRAIT.shipY + Math.sqrt(Math.max(0, r * r - dx * dx)));
}

/** Fitts movement time for distance `d` onto a target `w` wide (same units). */
export function fitts(d: number, w: number, p: Params): number {
  return p.a + p.b * Math.log2(d / w + 1);
}

export function slotCenter(g: Geometry, i: number): { x: number; y: number } {
  const col = i % g.cols;
  const row = Math.floor(i / g.cols);
  return { x: g.dockX + col * (g.slot + g.gap) + g.slot / 2, y: g.dockY + row * (g.slot + g.gap) + g.slot / 2 };
}

/** Where the player lets go when delivering. */
export type Aim =
  /** On the ship itself (its hull): the player aims at the thing the order sign belongs to. */
  | "ship"
  /** The first spot inside the drop zone along the way, plus a 40 unit margin: the player stops as soon as the zone accepts. */
  | "zone-edge";

const EDGE_MARGIN = 40;

/** Release point of a delivery from `slot`. */
export function releasePoint(g: Geometry, slot: number, aim: Aim): { x: number; y: number } {
  if (aim === "ship") return { x: g.shipX, y: g.shipY };
  const s = slotCenter(g, slot);
  const z = g.zone;
  const x = Math.min(Math.max(s.x, z.x + EDGE_MARGIN), z.x + z.w - EDGE_MARGIN);
  const y = Math.min(Math.max(s.y, z.y + EDGE_MARGIN), z.y + z.h - EDGE_MARGIN);
  return { x, y };
}

export interface Drag {
  /** Drag length, design units and mm. */
  du: number;
  mm: number;
  /** Fitts movement time, seconds. */
  move: number;
  /** Regrip seconds when the release is beyond one-handed reach. */
  regrip: number;
  /** move + regrip + overhead. */
  total: number;
}

/** Distance from the thumb pivot (bottom-right corner of the stage) to a point, mm. */
function reachDistanceMm(g: Geometry, pt: { x: number; y: number }, p: Params): number {
  return Math.hypot(g.w - pt.x, g.h - pt.y) * mmPerUnit(p);
}

/** Delivery drag from dock slot `slot`. */
export function deliveryDrag(g: Geometry, slot: number, p: Params = DEFAULTS, aim: Aim = "ship", shipTarget = p.shipTarget): Drag {
  const s = slotCenter(g, slot);
  const r = releasePoint(g, slot, aim);
  const du = Math.hypot(r.x - s.x, r.y - s.y);
  // Width along the drag: the ship's hull when aiming at it; the zone's depth along the drag when stopping at its edge.
  const wid = aim === "ship" ? shipTarget : Math.max(60, Math.abs(r.y - s.y) > Math.abs(r.x - s.x) ? g.zone.h : g.zone.w);
  const move = fitts(du, wid, p);
  const regrip = g.oneHanded && reachDistanceMm(g, r, p) > p.reachMm ? p.regripSec : 0;
  return { du, mm: du * mmPerUnit(p), move, regrip, total: p.overhead + move + regrip };
}

/** Merge drag from slot `from` onto slot `to`. Same in both layouts (the dock is the same shape). */
export function mergeDrag(g: Geometry, from: number, to: number, p: Params = DEFAULTS): Drag {
  const a = slotCenter(g, from);
  const b = slotCenter(g, to);
  const du = Math.hypot(b.x - a.x, b.y - a.y);
  const move = fitts(du, p.slotTarget, p);
  return { du, mm: du * mmPerUnit(p), move, regrip: 0, total: p.overhead + move };
}

/** Seconds per delivery drag for each of the 12 dock slots (row-major). */
export function deliverySecondsBySlot(g: Geometry, p: Params = DEFAULTS, aim: Aim = "ship", shipTarget = p.shipTarget): number[] {
  return Array.from({ length: g.cols * 3 }, (_, i) => deliveryDrag(g, i, p, aim, shipTarget).total);
}

/** Mean over the dock slots that are usable on the base dock (corners 0 and 3 are blocked). */
export function meanUsable(values: readonly number[]): number {
  const keep = values.filter((_, i) => i !== 0 && i !== 3);
  return keep.reduce((a, b) => a + b, 0) / keep.length;
}

/** A function giving the seconds one action takes, used by `simulateDayCosts`. */
export type CostFn = (action: Action, rng: Rng) => number;

export function makeCost(g: Geometry, p: Params = DEFAULTS, aim: Aim = "ship", shipTarget = p.shipTarget): CostFn {
  return (action, rng) => {
    const d = action.kind === "merge" ? mergeDrag(g, action.from, action.to, p) : deliveryDrag(g, action.slot, p, aim, shipTarget);
    // Lognormal noise on the hand part only (mean-preserving), so the spread is a person's, not the model's.
    const z = Math.sqrt(-2 * Math.log(1 - rng.next() * 0.999999)) * Math.cos(2 * Math.PI * rng.next());
    const k = Math.exp(p.noise * z - (p.noise * p.noise) / 2);
    return p.overhead + (d.move * k + d.regrip);
  };
}

export interface CostRun extends DayResult {
  merges: number;
  deliveries: number;
  /** Mean seconds per drag actually spent. */
  meanDrag: number;
}

/**
 * Like `simulateDay` in sim/bots.ts, but each action costs `cost(action)` seconds instead of one flat reaction.
 * With a constant cost it gives the same result as `simulateDay` (checked in the test). `orders` overrides the
 * day's generated orders (harbour shift); `noiseSeed` seeds the per-drag spread.
 */
export function simulateDayCosts(day: DayConfig, policy: Policy, cost: CostFn, noiseSeed = 1, orders?: Order[], maxSeconds = 900, firstCost = 1): CostRun {
  const s: DayState = initialState(day, orders, NO_UPGRADES);
  const rng = new Rng(noiseSeed);
  const costRng = new Rng(noiseSeed * 104729 + 17);
  const fixed = new FixedStep();
  let cooldown = firstCost;
  let maxFill = filledCount(s);
  let minTideLeft = Infinity;
  let merges = 0;
  let deliveries = 0;
  let spent = 0;
  while (s.status === "playing" && s.time < maxSeconds) {
    fixed.advance(fixed.dt, (dt) => {
      stepDay(s, dt);
      cooldown -= dt;
      if (cooldown <= 0 && s.status === "playing") {
        const action = policy(s, rng);
        if (action) {
          const tide = s.ship?.tide ?? Infinity;
          const done = s.shipsDone;
          if (action.kind === "merge") {
            merge(s, action.from, action.to);
            merges++;
          } else {
            deliver(s, action.slot);
            deliveries++;
          }
          if (s.shipsDone > done) minTideLeft = Math.min(minTideLeft, tide);
          const c = cost(action, costRng);
          spent += c;
          cooldown = c;
        }
      }
      maxFill = Math.max(maxFill, filledCount(s));
    });
  }
  return {
    won: s.status === "won",
    reason: s.lossReason,
    time: s.time,
    coins: s.coins,
    shipsDone: s.shipsDone,
    maxFill,
    minTideLeft,
    merges,
    deliveries,
    meanDrag: merges + deliveries > 0 ? spent / (merges + deliveries) : 0,
  };
}
