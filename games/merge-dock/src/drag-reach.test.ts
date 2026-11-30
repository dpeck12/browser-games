import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { rushOf } from "./modes";
import { shiftDay, shiftOrders } from "./shift";
import { sensiblePolicy, simulateDay } from "./sim/bots";
import {
  DEFAULTS,
  LANDSCAPE,
  PORTRAIT,
  RANGE,
  deliveryDrag,
  deliverySecondsBySlot,
  fitts,
  makeCost,
  meanUsable,
  maxStageHeightInReach,
  mergeDrag,
  mmPerUnit,
  portraitAt,
  simulateDayCosts,
  slotCenter,
  type Aim,
  type Geometry,
  type Params,
} from "./drag-reach";

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/** layout.ts is read as text: it picks its stage from the URL at load, so it cannot be imported for portrait in node. */
const layoutSrc = readFileSync(new URL("./layout.ts", import.meta.url), "utf8");
const strip = (s: string) => s.replace(/\s+/g, " ");
const layout = strip(layoutSrc);

describe("drag-reach geometry is pinned to layout.ts", () => {
  const msg = "layout.ts changed: update the constants in drag-reach.ts (and re-run DRAG_REPORT=1 to refresh docs/merge-dock-portrait-reach.md)";
  it("stage and dock", () => {
    expect(layout, msg).toContain("W = PORTRAIT ? 720 : 1280");
    expect(layout, msg).toContain("H = PORTRAIT ? 1280 : 720");
    expect(layout, msg).toContain("SLOT = 150");
    expect(layout, msg).toContain("SLOT_GAP = 14");
    expect(layout, msg).toContain("DOCK_X = PORTRAIT ? Math.round((W - DOCK_W) / 2) : 548");
    expect(layout, msg).toContain("DOCK_Y = PORTRAIT ? 690 : 168");
    expect(PORTRAIT.dockX).toBe(Math.round((720 - (4 * (150 + 14) - 14)) / 2));
  });
  it("ship zone and berth", () => {
    expect(layout, msg).toContain("SHIP_ZONE: Rect = PORTRAIT ? { x: 20, y: 130, w: 680, h: 490 } : { x: 30, y: 150, w: 470, h: 520 }");
    expect(layout, msg).toContain("SHIP_X = PORTRAIT ? 350 : 265");
    expect(layout, msg).toContain("SHIP_Y = 520");
  });
  it("constants match the pinned numbers", () => {
    expect(LANDSCAPE).toMatchObject({ w: 1280, h: 720, dockX: 548, dockY: 168, zone: { x: 30, y: 150, w: 470, h: 520 }, shipX: 265, shipY: 520 });
    expect(PORTRAIT).toMatchObject({ w: 720, h: 1280, dockX: 39, dockY: 690, zone: { x: 20, y: 130, w: 680, h: 490 }, shipX: 350, shipY: 520 });
  });
});

describe("drag-reach model", () => {
  it("fitts grows with distance and falls with target width", () => {
    expect(fitts(400, 160, DEFAULTS)).toBeGreaterThan(fitts(200, 160, DEFAULTS));
    expect(fitts(400, 320, DEFAULTS)).toBeLessThan(fitts(400, 160, DEFAULTS));
    expect(fitts(0, 160, DEFAULTS)).toBeCloseTo(DEFAULTS.a, 6);
  });

  it("scale: 390 css px at 0.16 mm is 62.4 mm over 720 units", () => {
    expect(mmPerUnit(DEFAULTS)).toBeCloseTo(0.0867, 3);
  });

  it("slot centres: aimed at the ship, portrait-1280 drags are SHORTER than landscape (the ship is near the dock); the tall stage is the long one", () => {
    const bottom = slotCenter(PORTRAIT, 9);
    expect(bottom.y).toBe(690 + 2 * 164 + 75);
    const usable = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11];
    const du = (g: Geometry) => usable.map((i) => deliveryDrag(g, i).du);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(Math.round(mean(du(LANDSCAPE)))).toBe(622);
    expect(Math.max(...du(LANDSCAPE))).toBeGreaterThan(850);
    expect(Math.round(mean(du(PORTRAIT)))).toBe(471);
    expect(Math.round(mean(du(portraitAt(1680))))).toBe(858);
    // Bottom row, straight up, to the ship: the number the ticket calls about 570 to 700.
    expect(deliveryDrag(PORTRAIT, 9).du).toBeGreaterThan(560);
    expect(deliveryDrag(PORTRAIT, 9).du).toBeLessThan(600);
  });

  it("released at the zone's edge, landscape and portrait-1280 are within 40 units of each other and a taller stage does not change it", () => {
    const usable = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11];
    const mean = (g: Geometry) => usable.reduce((a, i) => a + deliveryDrag(g, i, DEFAULTS, "zone-edge").du, 0) / usable.length;
    expect(Math.abs(mean(LANDSCAPE) - mean(PORTRAIT))).toBeLessThan(40);
    expect(mean(portraitAt(1680))).toBeCloseTo(mean(PORTRAIT), 6);
  });

  it("merges cost the same in both layouts (same 4 by 3 dock)", () => {
    expect(mergeDrag(PORTRAIT, 5, 6).total).toBeCloseTo(mergeDrag(LANDSCAPE, 5, 6).total, 9);
  });

  it("key numbers (defaults, aimed at the ship): seconds per drag, mean over usable slots", () => {
    const land = meanUsable(deliverySecondsBySlot(LANDSCAPE));
    const p1280 = meanUsable(deliverySecondsBySlot(PORTRAIT));
    const p1480 = meanUsable(deliverySecondsBySlot(portraitAt(1480)));
    const p1680 = meanUsable(deliverySecondsBySlot(portraitAt(1680)));
    expect(land).toBeCloseTo(1.051, 2);
    expect(p1280).toBeCloseTo(0.989, 2);
    expect(p1480).toBeCloseTo(1.069, 2);
    // At 1680 the ship is out of one-handed reach (about 106 mm from the corner against a 100 mm reach): a regrip on every delivery.
    expect(p1680).toBeCloseTo(1.732, 2);
    expect(deliveryDrag(portraitAt(1680), 9).regrip).toBe(DEFAULTS.regripSec);
    expect(deliveryDrag(portraitAt(1480), 9).regrip).toBe(0);
  });

  it("taller portrait stages never shorten the drag, and a berth that follows the dock keeps it constant", () => {
    let prev = 0;
    for (const h of [1280, 1380, 1480, 1580, 1680]) {
      const t = meanUsable(deliverySecondsBySlot(portraitAt(h)));
      expect(t).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = t;
      expect(meanUsable(deliverySecondsBySlot(portraitAt(h, true)))).toBeCloseTo(meanUsable(deliverySecondsBySlot(PORTRAIT)), 9);
    }
  });

  it("a top-anchored ship stays in one-handed reach up to about 1365 (reach 80 mm), 1612 (100 mm) or 1854 (120 mm) stage height", () => {
    expect(maxStageHeightInReach({ ...DEFAULTS, reachMm: 80 })).toBeCloseTo(1365, -1);
    expect(maxStageHeightInReach(DEFAULTS)).toBeCloseTo(1612, -1);
    expect(maxStageHeightInReach({ ...DEFAULTS, reachMm: 120 })).toBeCloseTo(1854, -1);
  });

  it("the slow ends of the range cost more than the fast ends", () => {
    const f = meanUsable(deliverySecondsBySlot(PORTRAIT, RANGE.fast));
    const s = meanUsable(deliverySecondsBySlot(PORTRAIT, RANGE.slow));
    expect(s).toBeGreaterThan(f * 1.5);
  });

  it("with a constant cost the per-action sim equals simulateDay", () => {
    const flat = () => 1.4;
    for (const day of [DAYS[0]!, DAYS[4]!, DAYS[9]!]) {
      const a = simulateDay(day, sensiblePolicy, 1.4);
      const b = simulateDayCosts(day, sensiblePolicy, flat, 1, undefined, 900, 1.4);
      expect(b).toMatchObject({ won: a.won, shipsDone: a.shipsDone, coins: a.coins, maxFill: a.maxFill });
      expect(b.time).toBeCloseTo(a.time, 6);
    }
  });

  it("the sensible bot at the model's landscape and portrait-1280 times wins day 1 (fixed day, no noise)", () => {
    const quiet: Params = { ...DEFAULTS, noise: 0 };
    for (const g of [LANDSCAPE, PORTRAIT]) {
      const r = simulateDayCosts(DAYS[0]!, sensiblePolicy, makeCost(g, quiet), 1, undefined, 900, quiet.overhead);
      expect(r.won, g.name).toBe(true);
      expect(r.merges + r.deliveries).toBeGreaterThan(10);
    }
  });
});

/**
 * Report (DRAG_REPORT=1): the tables in docs/merge-dock-portrait-reach.md. Prints one JSON line per row.
 *   DRAG_SEEDS (default 120) seeds per day: seed 0 is the real day, others vary the day id so crate arrivals and orders differ.
 *   DRAG_SHIFT_SEEDS (default 12) seeds for the harbour shift.
 */
interface Scenario {
  label: string;
  g: Geometry;
  p: Params;
  aim: Aim;
  shipTarget?: number;
}

function runDay(day: DayConfig, sc: Scenario, seeds: number) {
  const cost = makeCost(sc.g, sc.p, sc.aim, sc.shipTarget);
  const runs = Array.from({ length: seeds }, (_, k) => {
    const d = k === 0 ? day : { ...day, id: `${day.id}~${k}` };
    return simulateDayCosts(d, sensiblePolicy, cost, k + 1, undefined, 900, sc.p.overhead + 0.5);
  });
  return summarise(runs);
}

import type { DayConfig } from "./sim/types";
import type { CostRun } from "./drag-reach";

function summarise(runs: CostRun[]) {
  const n = runs.length;
  const tides = runs.map((r) => (Number.isFinite(r.minTideLeft) ? r.minTideLeft : 0)).sort((a, b) => a - b);
  const mean = (f: (r: CostRun) => number) => runs.reduce((a, r) => a + f(r), 0) / n;
  return {
    winPct: Math.round((100 * runs.filter((r) => r.won).length) / n),
    dockFullPct: Math.round((100 * runs.filter((r) => r.reason === "dock-full").length) / n),
    tidePct: Math.round((100 * runs.filter((r) => !r.won && r.reason !== "dock-full").length) / n),
    realDayWon: runs[0]!.won,
    realMinTide: Math.round(runs[0]!.minTideLeft * 10) / 10,
    p10Tide: Math.round(tides[Math.floor(n * 0.1)]! * 10) / 10,
    meanMaxFill: Math.round(mean((r) => r.maxFill) * 10) / 10,
    meanShips: Math.round(mean((r) => r.shipsDone) * 10) / 10,
    secs: Math.round(mean((r) => r.time)),
    merges: Math.round(mean((r) => r.merges)),
    deliveries: Math.round(mean((r) => r.deliveries)),
    meanDrag: Math.round(mean((r) => r.meanDrag) * 100) / 100,
  };
}

describe("drag-reach slot table", () => {
  it("prints distances and seconds per slot with DRAG_SLOTS=1", () => {
    if (!env.DRAG_SLOTS) return;
    for (const [pname, p] of [["mid", DEFAULTS], ["slow", RANGE.slow], ["fast", RANGE.fast]] as const) {
      for (const aim of ["ship", "zone-edge"] as Aim[]) {
        for (const g of [LANDSCAPE, portraitAt(1280), portraitAt(1480), portraitAt(1680), portraitAt(1680, true), { ...PORTRAIT, name: "portrait-1280 ship y 580", shipY: 580 }, { ...PORTRAIT, name: "portrait-1280 ship y 460", shipY: 460 }]) {
          const rows = Array.from({ length: 12 }, (_, i) => deliveryDrag(g, i, p, aim));
          const usable = rows.filter((_, i) => i !== 0 && i !== 3);
          const rowMean = (r: number) => usable.filter((_, k) => Math.floor(([1, 2, 4, 5, 6, 7, 8, 9, 10, 11][k]!) / 4) === r).reduce((a, d, _i, arr) => a + d.total / arr.length, 0);
          console.log(
            `SLOTTAB ${pname} ${aim} ${g.name}: du min/mean/max ${Math.round(Math.min(...usable.map((d) => d.du)))}/${Math.round(usable.reduce((a, d) => a + d.du, 0) / usable.length)}/${Math.round(Math.max(...usable.map((d) => d.du)))}` +
              ` mm mean ${(usable.reduce((a, d) => a + d.mm, 0) / usable.length).toFixed(0)} secs mean ${meanUsable(rows.map((d) => d.total)).toFixed(3)} rows ${[0, 1, 2].map((r) => rowMean(r).toFixed(2)).join("/")} regrip slots ${rows.filter((d) => d.regrip > 0).length}`,
          );
        }
      }
    }
  });
});

describe("drag-reach flat-mix check", () => {
  it("prints win rates for flat seconds-per-drag with DRAG_FLAT=1 (the mix average fed to the plain bot)", () => {
    if (!env.DRAG_FLAT) return;
    const seeds = Number(env.DRAG_SEEDS ?? 120);
    for (const r of (env.DRAG_FLAT_R ?? "0.84,0.95,1.16,1.4").split(",").map(Number)) {
      const cells = [...DAYS, ...DAYS.map((d) => rushOf(d)!)].map((day) => {
        const runs = Array.from({ length: seeds }, (_, k) => simulateDay(k === 0 ? day : { ...day, id: `${day.id}~${k}` }, sensiblePolicy, r, k + 1));
        return `${day.id.slice(1)}:${Math.round((100 * runs.filter((x) => x.won).length) / seeds)}%`;
      });
      console.log(`FLAT ${r}: ${cells.join(" ")}`);
    }
  }, 600_000);
});

describe("drag-reach report", () => {
  it("prints the tables with DRAG_REPORT=1", () => {
    if (!env.DRAG_REPORT) return;
    const seeds = Number(env.DRAG_SEEDS ?? 120);
    const shiftSeeds = Number(env.DRAG_SHIFT_SEEDS ?? 12);
    const only = env.DRAG_SCEN?.split(",");
    const scenarios: Scenario[] = [];
    const add = (label: string, g: Geometry, p: Params, aim: Aim = "ship", shipTarget?: number) => scenarios.push({ label, g, p, aim, shipTarget });
    for (const [pname, p] of [["mid", DEFAULTS], ["slow", RANGE.slow], ["fast", RANGE.fast]] as const) {
      add(`${pname}|landscape`, LANDSCAPE, p);
      for (const h of [1280, 1480, 1680]) add(`${pname}|portrait-${h}`, portraitAt(h), p);
      add(`${pname}|portrait-1680 berth follows`, portraitAt(1680, true), p);
      add(`${pname}|portrait-1680 zone-edge release`, portraitAt(1680), p, "zone-edge");
      add(`${pname}|portrait-1680 ship target 260`, portraitAt(1680), p, "ship", 260);
    }
    for (const sc of scenarios) {
      if (only && !only.includes(sc.label)) continue;
      const slots = deliverySecondsBySlot(sc.g, sc.p, sc.aim, sc.shipTarget);
      const dist = Array.from({ length: 12 }, (_, i) => Math.round(deliveryDrag(sc.g, i, sc.p, sc.aim, sc.shipTarget).du));
      console.log("SLOTS " + JSON.stringify({ label: sc.label, secs: slots.map((x) => Math.round(x * 100) / 100), du: dist, mean: Math.round(meanUsable(slots) * 1000) / 1000 }));
      const modes: [string, DayConfig, number][] = [
        ...DAYS.map((d) => [d.id, d, seeds] as [string, DayConfig, number]),
        ...DAYS.map((d) => [`${d.id}-rush`, rushOf(d)!, seeds] as [string, DayConfig, number]),
      ];
      for (const [id, day, n] of modes) console.log("DAY " + JSON.stringify({ label: sc.label, id, ...runDay(day, sc, n) }));
      const cost = makeCost(sc.g, sc.p, sc.aim, sc.shipTarget);
      const shifts = Array.from({ length: shiftSeeds }, (_, k) => simulateDayCosts({ ...shiftDay(), id: `shift~${k}` }, sensiblePolicy, cost, k + 1, shiftOrders(k + 1), 3600, sc.p.overhead + 0.5));
      console.log("SHIFT " + JSON.stringify({ label: sc.label, ...summarise(shifts) }));
    }
  }, 3_600_000);
});
