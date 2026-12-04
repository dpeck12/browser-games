import { describe, expect, it } from "vitest";
import { CELLS, COLS, ROWS } from "./sim/board";
import { PORTRAIT_H_MAX, PORTRAIT_H_MIN, PORTRAIT_W, boardRect, cellAt, cellCentre, computeLayout, layoutKey, parseLayoutMode, portraitHeight, resolveLayout, type Layout, type Rect } from "./layout";

const HEIGHTS = [1280, 1400, 1558, 1600, 1680];
const portraits: Array<[number, Layout]> = HEIGHTS.map((h) => [h, computeLayout(true, h)]);
const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r: Rect, w: number, h: number): boolean => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;

describe("which layout a page asks for", () => {
  it("takes the URL option, then the build default, then landscape", () => {
    expect(parseLayoutMode(null, undefined)).toBe("landscape");
    expect(parseLayoutMode("portrait", undefined)).toBe("portrait");
    expect(parseLayoutMode("AUTO", "landscape")).toBe("auto");
    expect(parseLayoutMode(null, "auto")).toBe("auto");
    expect(parseLayoutMode("sideways", "portrait")).toBe("portrait");
    expect(parseLayoutMode("", " Auto ")).toBe("auto");
    expect(parseLayoutMode("nonsense", "nonsense")).toBe("landscape");
  });

  it("landscape stays landscape on any screen, portrait on any screen, auto follows the shape", () => {
    expect(resolveLayout("landscape", 390, 844).portrait).toBe(false);
    expect(resolveLayout("portrait", 1280, 720).portrait).toBe(true);
    expect(resolveLayout("auto", 390, 844).portrait).toBe(true);
    expect(resolveLayout("auto", 844, 390).portrait).toBe(false);
    expect(resolveLayout("auto", 800, 800).portrait).toBe(false);
  });

  it("the portrait stage is 720 wide and as tall as the screen, between 9:16 and 9:21", () => {
    expect(portraitHeight(390, 844)).toBe(1559);
    expect(portraitHeight(360, 800)).toBe(1600);
    expect(portraitHeight(820, 1180)).toBe(PORTRAIT_H_MIN);
    expect(portraitHeight(360, 1200)).toBe(PORTRAIT_H_MAX);
    expect(portraitHeight(0, 0)).toBe(PORTRAIT_H_MIN);
    const l = resolveLayout("auto", 390, 844);
    expect([l.W, l.H]).toEqual([PORTRAIT_W, 1559]);
    expect(layoutKey(l)).toBe("p1559");
    expect(layoutKey(resolveLayout("auto", 1280, 720))).toBe("l");
  });

  it("landscape keeps the numbers play.ts used before the portrait layout", () => {
    const l = computeLayout(false);
    expect([l.W, l.H, l.CELL, l.BX, l.BY, l.BOARD]).toEqual([1280, 720, 88, 40, 92, 616]);
    expect(l.HUD_PANEL).toEqual({ x: 690, y: 270, w: 560, h: 304, cols: 3, rowH: 85 });
    expect(l.BOOST.xs).toEqual([786, 970, 1154]);
    expect([l.BOOST.y, l.BOOST.priceY, l.BOOST_W]).toEqual([622, 670, 172]);
    expect(l.PAUSE).toEqual({ x: 1044, y: 4 });
    expect(l.MUTE.fromViewRight).toBe(true);
  });
});

describe.each([["landscape", computeLayout(false), 1280, 720] as const, ...portraits.map(([h, l]) => [`portrait ${h}`, l, PORTRAIT_W, h] as const)])("%s board geometry", (_name, l, w, h) => {
  it("the board sits inside the stage and its cells are as big as the layout says", () => {
    const b = boardRect(l, 0);
    expect(inside(b, w, h)).toBe(true);
    expect(b.w).toBe(COLS * l.CELL);
    expect(b.h).toBe(ROWS * l.CELL);
  });

  it("every cell is inside the board and a tap at its centre or near any corner hits that cell", () => {
    for (const ox of [0, 37, 140]) {
      for (let i = 0; i < CELLS; i++) {
        const c = cellCentre(l, ox, i);
        expect(cellAt(l, ox, c)).toBe(i);
        const r = boardRect(l, ox);
        expect(c.x - l.CELL / 2).toBeGreaterThanOrEqual(r.x);
        expect(c.y + l.CELL / 2).toBeLessThanOrEqual(r.y + r.h);
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) expect(cellAt(l, ox, { x: c.x + (dx * (l.CELL - 2)) / 2, y: c.y + (dy * (l.CELL - 2)) / 2 })).toBe(i);
      }
    }
  });

  it("taps just outside the board hit nothing", () => {
    const b = boardRect(l, 0);
    for (const p of [{ x: b.x - 1, y: b.y + 10 }, { x: b.x + b.w + 1, y: b.y + 10 }, { x: b.x + 10, y: b.y - 1 }, { x: b.x + 10, y: b.y + b.h + 1 }]) expect(cellAt(l, 0, p)).toBe(-1);
  });
});

describe.each(portraits)("portrait %i: nothing overlaps", (h, l) => {
  const board: Rect = boardRect(l, 0);
  const btn = (cx: number, cy: number, w: number): Rect => ({ x: cx - w / 2, y: cy - 44, w, h: 88 });

  it("the board is the biggest the width allows (7 cells of 98 in 720)", () => {
    expect(l.CELL).toBe(98);
    expect(board.x).toBeGreaterThanOrEqual(10);
    expect(board.x + board.w).toBeLessThanOrEqual(PORTRAIT_W - 10);
  });

  it("the HUD above the board ends before the board frame starts", () => {
    const goalsBottom = l.GOALS.y + 2 * 40;
    expect(goalsBottom).toBeLessThanOrEqual(board.y - 10);
    expect(l.MOVES.y + 52 * 1.25).toBeLessThanOrEqual(l.GOALS.y);
    expect(l.STARS.y + 18).toBeLessThanOrEqual(l.GOALS.y + 4);
  });

  it("top bar: pause, mute and Skip are 88 and clear of each other and the level name", () => {
    const pause: Rect = { x: l.PAUSE.x, y: l.PAUSE.y, w: 88, h: 88 };
    const mute: Rect = { x: l.MUTE.x, y: l.MUTE.y, w: 88, h: 88 };
    expect(overlaps(pause, mute)).toBe(false);
    expect(inside(mute, PORTRAIT_W, h)).toBe(true);
    expect(overlaps(l.SKIP, pause)).toBe(false);
    expect(l.SKIP.x).toBeGreaterThan(l.LEVEL.x + 200);
    expect(l.SKIP.h).toBeGreaterThanOrEqual(88);
  });

  it("boosters: three buttons at least 88 tall and wide, under the board, clear of each other and of the village panel", () => {
    const rects = l.BOOST.xs.map((x) => btn(x, l.BOOST.y, l.BOOST_W));
    expect(l.BOOST_W).toBeGreaterThanOrEqual(88);
    for (const r of rects) {
      expect(r.y).toBeGreaterThanOrEqual(board.y + board.h);
      expect(inside(r, PORTRAIT_W, h)).toBe(true);
      expect(overlaps(r, l.HUD_PANEL)).toBe(false);
    }
    expect(overlaps(rects[0]!, rects[1]!) || overlaps(rects[1]!, rects[2]!)).toBe(false);
    // Price lines (31 high text) sit under the buttons and end above the panel.
    expect(l.BOOST.priceY).toBeGreaterThanOrEqual(l.BOOST.y + 44);
    expect(l.BOOST.priceY + 40).toBeLessThanOrEqual(l.HUD_PANEL.y);
  });

  it("the first-levels hint takes the booster row (boosters are shut then) and stays above the village panel", () => {
    expect(l.HINT(1).y).toBeGreaterThanOrEqual(board.y + board.h);
    expect(l.HINT(1).y + 3 * 40).toBeLessThanOrEqual(l.HUD_PANEL.y);
  });

  it("the village panel is inside the stage, below the boosters, with room for its header and rows", () => {
    const p = l.HUD_PANEL;
    expect(inside(p, PORTRAIT_W, h)).toBe(true);
    expect(p.y).toBeGreaterThan(board.y + board.h);
    expect(p.h).toBeGreaterThanOrEqual(42 + Math.ceil(9 / p.cols) * p.rowH);
    expect(p.rowH).toBeGreaterThanOrEqual(80);
    expect(p.cols).toBe(h >= 1558 ? 3 : 9);
  });

  it("title: the grid and the buttons fit the stage in order, buttons 88 tall", () => {
    const g = l.TITLE_GRID;
    const gridBottom = g.y + 3 * g.h;
    const tb = l.TITLE_BUTTONS;
    expect(g.x + g.cols * g.w).toBeLessThanOrEqual(PORTRAIT_W);
    expect(g.headerY).toBeGreaterThan(l.TAGLINE.y + 40);
    expect(gridBottom).toBeLessThanOrEqual(l.STREAK.y + 4);
    expect(l.STREAK.y + 2 * 40).toBeLessThanOrEqual(tb.play - 44 + 4);
    expect(tb.levels - tb.play).toBeGreaterThanOrEqual(88);
    expect(tb.daily - tb.levels).toBeGreaterThanOrEqual(88);
    expect(tb.reward - tb.daily).toBeGreaterThanOrEqual(88);
    expect(l.MOTION.y - tb.reward).toBeGreaterThanOrEqual(88);
    expect(l.MOTION.y + 44).toBeLessThanOrEqual(h);
  });

  it("map: nine rows of 100 inside the stage, one card per row, clear of the Back button", () => {
    const m = l.MAP;
    expect(m.cols).toBe(1);
    const last = m.y0 + 8 * (m.cardH + m.gy) + m.cardH;
    expect(last).toBeLessThanOrEqual(h - 8);
    expect(m.cardH).toBeGreaterThanOrEqual(88);
    expect(m.x0 + m.cardW).toBeLessThanOrEqual(PORTRAIT_W);
    expect(m.y0).toBeGreaterThanOrEqual(m.back.y + 44);
  });

  it("end screen: panel inside the stage, every button 88 tall inside it, none overlapping another or the links", () => {
    const e = l.END;
    expect(inside(e.panel, PORTRAIT_W, h)).toBe(true);
    const cx = PORTRAIT_W / 2;
    const widths = { win: [300, 240, 180], daily: [270, 240, 180], lose: [270, 320, 180] } as const;
    for (const kind of ["win", "daily", "lose"] as const) {
      const rects = e.buttons[kind].map((b, i) => ({ x: cx + b.dx - widths[kind][i]! / 2, y: b.y - 44, w: widths[kind][i]!, h: 88 }));
      for (const r of rects) {
        expect(r.x).toBeGreaterThanOrEqual(e.panel.x);
        expect(r.x + r.w).toBeLessThanOrEqual(e.panel.x + e.panel.w);
        expect(r.y + r.h).toBeLessThanOrEqual(e.panel.y + e.panel.h);
      }
      rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
      // Links (itch): a row of two 270 wide buttons starting at linksY.
      const links: Rect = { x: cx - 282, y: kind === "win" ? e.linksY : e.linksPlainY, w: 564, h: 88 };
      for (const r of rects) expect(overlaps(r, links)).toBe(false);
    }
    expect(e.goalY + 70).toBeLessThanOrEqual(e.linksY);
    expect(e.bodyPlainY + 4 * 40).toBeLessThanOrEqual(e.goalPlainY);
    expect(e.goalPlainY + 70).toBeLessThanOrEqual(e.linksPlainY);
    expect(e.linksPlainY + 88).toBeLessThanOrEqual(e.buttons.lose[0]!.y - 44);
    expect(e.bodyY + 3 * 40).toBeLessThanOrEqual(e.goalY);
        expect(e.mended.x).toBeGreaterThanOrEqual(e.panel.x);
    expect(e.next.x + e.next.w).toBeLessThanOrEqual(e.panel.x + e.panel.w);
    expect(e.mended.y).toBeGreaterThanOrEqual(e.starsY + 38);
    expect(e.mended.y + e.mended.h).toBeLessThanOrEqual(e.toastY - 20);
  });
});
