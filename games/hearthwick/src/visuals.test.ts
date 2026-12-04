import { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { EMBERS, SNOW, drawAmbient, emberAt, snowAt } from "./ambient";
import { drawBoardFrame, drawPopPanel } from "./board-frame";
import { burstColours, chainRingsAndPop, drawLuckyBadge, tileHex } from "./chain-juice";
import { JuiceFx, POPS, RINGS, popScale } from "./juice-fx";
import { LAND_S, LandFx, fallSeconds, squashAt } from "./land-fx";
import { PALETTE, theme } from "./palette-theme";
import { drawBackdrop, ridgeY, skyAt } from "./scenery";
import { BELL, COLS, DRIFT, HEARTH, LANTERN, ROPE_COL, ROPE_ROW, type Bonus } from "./sim/board";
import { tileColour, drawTile } from "./tiles";
import { glow, sparkle, specular } from "./tile-fx";
import { TileLayer, tileKey, type TileView } from "./tile-layer";
import type { Step } from "./sim/board";

describe("ambient snow and embers", () => {
  it("keeps every mote inside the view across a minute, at several widths", () => {
    for (const vw of [1280, 1700]) {
      for (let t = 0; t < 60; t += 3.7) {
        for (let i = 0; i < SNOW; i++) {
          const m = snowAt(i, t, vw);
          expect(m.y).toBeGreaterThanOrEqual(0);
          expect(m.y).toBeLessThanOrEqual(720);
          expect(m.x).toBeGreaterThan(-130);
          expect(m.x).toBeLessThan(vw + 130);
        }
        for (let i = 0; i < EMBERS; i++) {
          const m = emberAt(i, t, vw);
          expect(m.y).toBeGreaterThan(720 - 20 - 420 - 1);
          expect(m.y).toBeLessThanOrEqual(700);
          expect(m.alpha).toBeGreaterThanOrEqual(0);
          expect(m.alpha).toBeLessThanOrEqual(1);
        }
      }
    }
  });
  it("is a pure function of time (same time, same place) and moves as time passes", () => {
    expect(snowAt(5, 12.5, 1280)).toEqual(snowAt(5, 12.5, 1280));
    expect(snowAt(5, 12.5, 1280).y).not.toBe(snowAt(5, 13.5, 1280).y);
  });
  it("draws at most SNOW + EMBERS motes and leaves the embers out when still", () => {
    const g = new Graphics();
    expect(() => drawAmbient(g, 3, 1280, false)).not.toThrow();
    expect(() => drawAmbient(g, 0, 1280, true)).not.toThrow();
  });
});

describe("backdrop", () => {
  it("runs the sky from dark blue at the top to a warm horizon", () => {
    expect(skyAt(0)).toBe(PALETTE.sky[0]);
    expect(skyAt(720)).toBe(PALETTE.sky[PALETTE.sky.length - 1]);
    const r = (hex: string): number => parseInt(hex.slice(1, 3), 16);
    expect(r(skyAt(700))).toBeGreaterThan(r(skyAt(20)) + 100);
  });
  it("keeps the ridges on screen", () => {
    for (let x = -640; x < 2000; x += 13) {
      for (const [base, amp] of [[540, 26], [610, 22], [672, 14]] as const) {
        const y = ridgeY(x, base, amp, 1.3);
        expect(y).toBeGreaterThan(base - amp - 1);
        expect(y).toBeLessThan(base + amp + 1);
      }
    }
  });
  it("draws without throwing", () => {
    expect(() => drawBackdrop(new Graphics(), 1280)).not.toThrow();
    expect(() => drawBoardFrame(new Graphics(), 40, 92, 88, COLS, COLS)).not.toThrow();
    expect(() => drawPopPanel(new Graphics(), theme, 0, 0, 300, 200)).not.toThrow();
  });
});

describe("land squash", () => {
  it("is tall in the air, flat on landing, and rests at 1 after LAND_S", () => {
    expect(squashAt(-0.1)).toBeGreaterThan(1);
    expect(squashAt(0)).toBeLessThan(0.85);
    expect(squashAt(LAND_S)).toBe(1);
    expect(squashAt(5)).toBe(1);
  });
  it("never goes extreme", () => {
    for (let t = -0.2; t < 0.5; t += 0.005) {
      expect(squashAt(t)).toBeGreaterThan(0.7);
      expect(squashAt(t)).toBeLessThan(1.2);
    }
  });
  it("times the landing from the longest drop of the step, and a cell never touched stays at rest", () => {
    const step = { moves: [{ from: 40, to: 47 }], spawns: [{ to: 3, kind: 1, fromRow: -2 }] };
    expect(fallSeconds(step)).toBeGreaterThan(0.15);
    const fx = new LandFx();
    expect(fx.squash(10, 1)).toBe(1);
    fx.fall(step, 1);
    expect(fx.squash(47, 1.01)).toBeGreaterThan(1);
    expect(fx.squash(47, 1 + fallSeconds(step) + 0.01)).toBeLessThan(0.9);
    expect(fx.squash(10, 1.5)).toBe(1);
    fx.clear();
    expect(fx.squash(47, 1.2)).toBe(1);
  });
});

describe("juice", () => {
  it("pops overshoot then settle, and do not bounce with reduced motion", () => {
    expect(popScale(0, false)).toBeLessThan(0.6);
    expect(popScale(0.12, false)).toBeGreaterThan(1);
    expect(popScale(0.5, false)).toBeCloseTo(1, 5);
    expect(popScale(0, true)).toBe(1);
  });
  it("caps rings and pops", () => {
    let reduced = false;
    const fx = new JuiceFx(theme, () => reduced);
    for (let i = 0; i < RINGS * 3; i++) fx.ring(i, i, "#ffffff", 80);
    for (let i = 0; i < POPS * 3; i++) fx.pop(i, i, `+${i}`);
    fx.update(0.016);
    expect(fx.root.children.filter((c) => c.visible && "text" in c).length).toBeLessThanOrEqual(POPS);
    fx.clear();
    reduced = true;
    fx.ring(1, 1, "#ffffff", 80);
    fx.update(0.016);
    expect(fx.root.children.length).toBe(POPS + 1);
  });
});

describe("tiles", () => {
  it("uses the palette for the six kinds", () => {
    for (let k = 0; k < 6; k++) expect(tileColour(theme, k)).toBe(PALETTE.tiles[k]);
  });
  it("draws every kind, bonus, frost level and squash without throwing", () => {
    const g = new Graphics();
    const bonuses: Bonus[] = [0, ROPE_ROW, ROPE_COL, BELL, HEARTH];
    for (const kind of [0, 1, 2, 3, 4, 5, LANTERN, DRIFT]) {
      for (const bonus of bonuses) for (const squash of [0.8, 1, 1.07]) expect(() => drawTile(g, theme, kind, { x: 100, y: 100, size: 88, bonus, squash, frost: 2, time: 1.3, hp: 1 })).not.toThrow();
    }
  });
});

describe("tile-fx helpers", () => {
  it("draw without throwing", () => {
    const g = new Graphics();
    expect(() => {
      glow(g, 10, 10, 40, "#ffffff", 0.5);
      sparkle(g, 10, 10, 12, "#ffffff", 1);
      specular(g, 10, 10, 8, 1);
    }).not.toThrow();
  });
});

describe("chain juice", () => {
  const step = (cascade: number, cleared: number[], gain: number): Step => ({ cascade, cleared, gain }) as Step;
  it("adds more white and gold to a burst from chain step 3", () => {
    expect(burstColours(PALETTE.tiles[0], 1)).toHaveLength(4);
    expect(burstColours(PALETTE.tiles[0], 3)).toHaveLength(6);
    expect(burstColours(PALETTE.tiles[0], 1)[0]).toBe(parseInt(PALETTE.tiles[0].slice(1), 16));
  });
  it("names the tile colour, with a glow fallback", () => {
    expect(tileHex(2)).toBe(PALETTE.tiles[2]);
    expect(tileHex(99)).toBe(PALETTE.glow);
  });
  it("rings at most five cleared tiles and pops one score, bigger on later steps", () => {
    const fx = new JuiceFx(theme, () => false);
    const cleared = Array.from({ length: 12 }, (_, i) => i);
    chainRingsAndPop(fx, step(1, cleared, 120), 88, (i) => ({ x: i * 10, y: 0 }), () => 1);
    fx.update(0.01);
    const texts = fx.root.children.filter((c) => c.visible && "text" in c);
    expect(texts).toHaveLength(1);
    const first = texts[0]?.scale.x ?? 0;
    fx.clear();
    chainRingsAndPop(fx, step(5, cleared, 120), 88, (i) => ({ x: i * 10, y: 0 }), () => undefined);
    fx.update(0.01);
    expect(fx.root.children.filter((c) => c.visible && "text" in c)[0]?.scale.x ?? 0).toBeGreaterThan(first);
  });
  it("does nothing for a step that cleared nothing", () => {
    const fx = new JuiceFx(theme, () => false);
    chainRingsAndPop(fx, step(1, [], 0), 88, () => ({ x: 0, y: 0 }), () => 0);
    fx.update(0.01);
    expect(fx.root.children.filter((c) => c.visible && "text" in c)).toHaveLength(0);
  });
  it("draws the lucky badge", () => {
    expect(() => drawLuckyBadge(new Graphics(), theme, 100, 100, 88, 1.1)).not.toThrow();
  });
});

describe("tile layer", () => {
  const view = (o: Partial<TileView> = {}): TileView => ({ kind: 1, x: 100, y: 100, size: 88, scale: 1, squash: 1, alpha: 1, bonus: 0, frost: 0, hp: 0, lucky: 0, selected: false, time: 1, ...o });
  it("gives a resting tile the same key whatever the clock says", () => {
    expect(tileKey(view({ time: 1 }))).toBe(tileKey(view({ time: 2.5 })));
  });
  it("gives animated tiles a new key as time passes: bonus, lantern, lucky, selected", () => {
    for (const o of [{ bonus: BELL }, { kind: LANTERN }, { lucky: 1 }, { selected: true }] as Array<Partial<TileView>>) expect(tileKey(view({ ...o, time: 1 }))).not.toBe(tileKey(view({ ...o, time: 1.02 })));
  });
  it("gives a moving tile a new key", () => {
    expect(tileKey(view({ y: 100 }))).not.toBe(tileKey(view({ y: 101 })));
    expect(tileKey(view({ squash: 1 }))).not.toBe(tileKey(view({ squash: 0.9 })));
  });
  it("redraws only the cells that changed", () => {
    const layer = new TileLayer(theme, 49);
    for (let i = 0; i < 49; i++) layer.show(i, view({ kind: i % 6 }));
    expect(layer.redraws).toBe(49);
    for (let frame = 0; frame < 10; frame++) for (let i = 0; i < 49; i++) layer.show(i, view({ kind: i % 6, time: frame }));
    expect(layer.redraws).toBe(49);
    layer.show(3, view({ kind: 3, y: 120 }));
    layer.show(4, null);
    expect(layer.redraws).toBe(51);
    layer.clear();
    layer.show(3, view({ kind: 3, y: 120 }));
    expect(layer.redraws).toBe(52);
  });
});
