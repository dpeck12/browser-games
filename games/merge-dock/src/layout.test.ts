import { describe, expect, it } from "vitest";
import { L, PORTRAIT_H_MAX, PORTRAIT_H_MIN, SLOT, SLOT_GAP, computeLayout, layoutKey, parseLayoutMode, portraitHeight, resolveLayout, setLayout } from "./layout";

/** The landscape numbers that are live on portals (before #286). Landscape must stay exactly these. */
const SHIPPED_LANDSCAPE = {
  W: 1280,
  H: 720,
  EDGE: 520,
  DOCK_X: 548,
  DOCK_Y: 168,
  SHIP_ZONE: { x: 30, y: 150, w: 470, h: 520 },
  SHIP_X: 265,
  SHIP_Y: 520,
  SIGN_Y: 200,
  SUN: { x: 430, y: 128 },
  SKIP_AT: null,
  OX: 0,
  OY: 0,
  END_PANEL: { x: 440, y: 24, w: 820, h: 680 },
  END_TITLE_DY: 120,
  END_BODY_DY: 292.8,
  TITLE_CARD: { x: 540, y: 88, w: 700, h: 608 },
  PANEL: { x: 120, y: 36, w: 1040, h: 650 },
  COIN_TEXT: { x: 1062, y: 24, anchorX: 1 },
  BODY_WRAP: null,
  HINT: { y: 676, wrap: 1000 },
  LINKS_AS_ROW: false,
  SHOP: { titleY: 66, coins: { x: 1040, y: 66, anchorX: 1 }, rowX: 120, rowY: 140, rowStep: 118, buyX: 1000, buyDy: 36 },
};

/** The 720x1280 stage as merged in #286 (before the stage could grow taller). */
const PORTRAIT_1280 = {
  W: 720,
  H: 1280,
  EDGE: 620,
  DOCK_X: 39,
  DOCK_Y: 690,
  SHIP_ZONE: { x: 20, y: 130, w: 680, h: 490 },
  SHIP_X: 350,
  SHIP_Y: 520,
  SIGN_Y: 200,
  SUN: { x: 480, y: 128 },
  SKIP_AT: { x: 560, y: 135 },
  OX: -280,
  OY: 280,
  END_PANEL: { x: 20, y: 400, w: 680, h: 856 },
  END_BODY_DY: 330,
  TITLE_CARD: { x: 20, y: 648, w: 680, h: 608 },
  PANEL: { x: 20, y: 200, w: 680, h: 880 },
  COIN_TEXT: { x: 320, y: 62, anchorX: 0 },
  BODY_WRAP: 620,
  HINT: { y: 1220, wrap: 640 },
  LINKS_AS_ROW: true,
  SHOP: { titleY: 150, coins: { x: 360, y: 205, anchorX: 0.5 }, rowX: 60, rowY: 255, rowStep: 215, buyX: 500, buyDy: 140 },
};

describe("layout: landscape is the shipped stage", () => {
  it("has exactly the values that are live on portals", () => {
    expect(computeLayout(false)).toMatchObject(SHIPPED_LANDSCAPE);
  });

  it("ignores any height and any screen shape", () => {
    expect(computeLayout(false, 1680)).toEqual(computeLayout(false));
    expect(resolveLayout("landscape", 393, 932)).toEqual(computeLayout(false));
    expect(resolveLayout("landscape", 1920, 1080)).toEqual(computeLayout(false));
  });
});

describe("layout: portrait", () => {
  it("at 1280 high is the #286 design", () => {
    expect(computeLayout(true, 1280)).toMatchObject(PORTRAIT_1280);
  });

  it("clamps the stage height to 9:16 .. about 9:21", () => {
    expect(computeLayout(true, 100).H).toBe(PORTRAIT_H_MIN);
    expect(computeLayout(true, 5000).H).toBe(PORTRAIT_H_MAX);
    expect(PORTRAIT_H_MAX / 720).toBeCloseTo(21 / 9, 2);
  });

  it.each([1280, 1400, 1520, 1680])("at %i high: header on top, dock and panels on the bottom, the sea takes the rest", (h) => {
    const l = computeLayout(true, h);
    const extra = h - 1280;
    // Top-anchored things do not move.
    expect(l.SUN).toEqual(PORTRAIT_1280.SUN);
    expect(l.SKIP_AT).toEqual(PORTRAIT_1280.SKIP_AT);
    expect(l.COIN_TEXT).toEqual(PORTRAIT_1280.COIN_TEXT);
    // Bottom-anchored things keep their distance from the bottom edge.
    expect(h - (l.DOCK_Y + 3 * (SLOT + SLOT_GAP) - SLOT_GAP)).toBe(1280 - (690 + 3 * 164 - 14));
    expect(l.H - l.HINT.y).toBe(60);
    expect(l.END_PANEL.y + l.END_PANEL.h).toBe(h - 24);
    expect(l.TITLE_CARD.y + l.TITLE_CARD.h).toBe(h - 24);
    expect(l.EDGE).toBe(620 + extra);
    // The sea (drop zone) ends where the planks begin, and it has grown by exactly the extra height.
    expect(l.SHIP_ZONE.y + l.SHIP_ZONE.h).toBe(l.EDGE);
    expect(l.SHIP_ZONE.h).toBe(490);
    expect(l.SHIP_ZONE.y).toBe(130 + extra);
    // The ship, with its sign, sits in the sea and moves together with its sign (a fixed 320 apart).
    expect(l.SHIP_Y - l.SIGN_Y).toBe(320);
    expect(l.SHIP_Y + 60).toBeLessThan(l.EDGE);
    // The ship's centre is in the drop zone, and the dock is under the sea.
    expect(l.SHIP_Y).toBeGreaterThan(l.SHIP_ZONE.y);
    expect(l.DOCK_Y).toBeGreaterThan(l.EDGE);
    // The pause menu is centred on the stage.
    expect(360 + l.OY).toBe(l.H / 2);
    expect(640 + l.OX).toBe(l.W / 2);
    // Nothing spills off the stage.
    expect(l.TITLE_CARD.y).toBeGreaterThan(l.EDGE - 10);
    expect(l.END_PANEL.y).toBeGreaterThan(l.SHIP_ZONE.y);
    expect(l.SHOP.rowY + 3 * l.SHOP.rowStep).toBeLessThan(l.H - 120);
  });

  it("keeps the longest drag (dock to ship) the same at every height (the ship berths with the dock)", () => {
    const base = computeLayout(true, 1280);
    const tall = computeLayout(true, 1680);
    const drag = (l: typeof base) => l.DOCK_Y + 75 + 164 - l.SHIP_Y;
    // The far row of the dock to the ship: the ship follows the dock down, so the drag grows by less than the extra height.
    expect(drag(tall)).toBe(drag(base));
  });
});

describe("portraitHeight: the stage grows with a taller screen, to 9:21", () => {
  it("is 1280 at 9:16 and wider (tablets and desktop windows letterbox as before)", () => {
    expect(portraitHeight(720, 1280)).toBe(1280);
    expect(portraitHeight(393, 690)).toBe(1280);
    expect(portraitHeight(768, 1024)).toBe(1280);
    expect(portraitHeight(1000, 1000)).toBe(1280);
  });

  it("fills tall phones: 412x915, 360x800, 393x852 get exactly the screen's shape", () => {
    expect(portraitHeight(412, 915)).toBe(Math.ceil((720 * 915) / 412));
    expect(portraitHeight(360, 800)).toBe(1600);
    expect(portraitHeight(393, 852)).toBe(Math.ceil((720 * 852) / 393));
    // Screen shape equals stage shape, so the fit scale is set by the width and the stage covers the full height.
    for (const [w, h] of [[412, 915], [360, 800], [393, 852], [393, 760]] as const) {
      const sh = portraitHeight(w, h);
      expect(sh * (w / 720)).toBeGreaterThanOrEqual(h - 1e-6);
      expect(sh * (w / 720) - h).toBeLessThan(w / 720 + 1e-6);
    }
  });

  it("stops at 9:21; a taller screen than that gets bars", () => {
    expect(portraitHeight(360, 900)).toBe(PORTRAIT_H_MAX);
    expect(portraitHeight(300, 900)).toBe(PORTRAIT_H_MAX);
  });

  it("copes with a zero-size screen", () => {
    expect(portraitHeight(0, 0)).toBe(PORTRAIT_H_MIN);
    expect(portraitHeight(Number.NaN, 800)).toBe(PORTRAIT_H_MIN);
  });
});

describe("resolveLayout", () => {
  it("auto: portrait when the screen is taller than wide, landscape otherwise", () => {
    expect(resolveLayout("auto", 393, 852).portrait).toBe(true);
    expect(resolveLayout("auto", 852, 393).portrait).toBe(false);
    expect(resolveLayout("auto", 1280, 720).portrait).toBe(false);
    expect(resolveLayout("auto", 768, 1024).portrait).toBe(true);
    expect(resolveLayout("auto", 800, 800).portrait).toBe(false);
  });

  it("auto in landscape is the shipped stage whatever the shape", () => {
    expect(resolveLayout("auto", 2560, 1080)).toEqual(computeLayout(false));
  });

  it("portrait forces portrait on a landscape screen (letterboxed)", () => {
    const l = resolveLayout("portrait", 1280, 720);
    expect(l.portrait).toBe(true);
    expect(l.H).toBe(1280);
  });

  it("rotating a phone flips the layout and back", () => {
    expect(layoutKey(resolveLayout("auto", 393, 760))).toBe("p1393");
    expect(layoutKey(resolveLayout("auto", 760, 393))).toBe("l");
  });
});

describe("parseLayoutMode: URL option, then the build default, then landscape", () => {
  it("unset everywhere is landscape", () => {
    expect(parseLayoutMode(null, undefined)).toBe("landscape");
    expect(parseLayoutMode(undefined, undefined)).toBe("landscape");
    expect(parseLayoutMode("", "")).toBe("landscape");
  });

  it("the build default applies without a URL option", () => {
    expect(parseLayoutMode(null, "auto")).toBe("auto");
    expect(parseLayoutMode(null, "portrait")).toBe("portrait");
    expect(parseLayoutMode(null, "landscape")).toBe("landscape");
  });

  it("the URL option wins over the build default", () => {
    expect(parseLayoutMode("landscape", "auto")).toBe("landscape");
    expect(parseLayoutMode("portrait", "landscape")).toBe("portrait");
    expect(parseLayoutMode("auto", undefined)).toBe("auto");
  });

  it("ignores case and spaces, and anything it does not know", () => {
    expect(parseLayoutMode(" AUTO ", undefined)).toBe("auto");
    expect(parseLayoutMode("sideways", "auto")).toBe("auto");
    expect(parseLayoutMode("sideways", "upright")).toBe("landscape");
  });
});

describe("setLayout and L", () => {
  it("L starts as the landscape stage", () => {
    expect(L).toMatchObject(SHIPPED_LANDSCAPE);
  });

  it("overwrites the one shared object in place, and says whether the stage shape changed", () => {
    const same = L;
    expect(setLayout(computeLayout(false))).toBe(false);
    expect(setLayout(computeLayout(true, 1500))).toBe(true);
    expect(same).toBe(L);
    expect(L.H).toBe(1500);
    expect(L.DOCK_Y).toBe(690 + 220);
    expect(setLayout(computeLayout(true, 1500))).toBe(false);
    expect(setLayout(computeLayout(true, 1501))).toBe(true);
    expect(setLayout(computeLayout(false))).toBe(true);
    expect(L).toMatchObject(SHIPPED_LANDSCAPE);
  });
});
