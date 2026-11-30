/**
 * Screen layout (#286, #290). Merge Dock has two stages:
 *   landscape  1280x720, the harbour on the left and the dock on the right (the shipped layout; values unchanged)
 *   portrait   720 wide and 1280 to 1680 tall, the harbour on top and the dock under it, so the crates sit under the thumb.
 *              On a phone taller than 9:16 the stage grows in height (up to 9:21) instead of showing bars: the header stays at
 *              the top, the dock, chute bar, hint and panels stay at the bottom, and the sea absorbs the extra height.
 *
 * The layout is a function of the screen shape and can change while the game runs (`?layout=auto` follows rotation).
 * `computeLayout` and `resolveLayout` are pure; `L` is the current layout, one mutable object that `setLayout` overwrites,
 * so `render.ts` and `play.ts` read `L.DOCK_X` and so on every time and never hold a copy.
 *
 * Which layout a page uses: `?layout=landscape|portrait|auto` in the URL, else the build default `VITE_MERGE_DOCK_LAYOUT`,
 * else landscape (`parseLayoutMode`). Unset is landscape for every build, so no portal bundle changes until that is switched.
 * Nothing in here touches `location` or `import.meta.env`: `main.ts` reads them and passes the strings in, so this file loads in node.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type LayoutMode = "landscape" | "portrait" | "auto";

/** Crate slot size and gap (the dock is 4 columns by 3 rows, see `TUNING`). */
export const SLOT = 150;
export const SLOT_GAP = 14;
const DOCK_W = 4 * (SLOT + SLOT_GAP) - SLOT_GAP;

/** The portrait stage is always this wide; its height runs from MIN (9:16) to MAX (about 9:21) with the screen shape. */
export const PORTRAIT_W = 720;
export const PORTRAIT_H_MIN = 1280;
export const PORTRAIT_H_MAX = 1680;

export interface Layout {
  portrait: boolean;
  W: number;
  H: number;
  /** Where the sea ends and the dock planks begin (landscape: a vertical edge at x, portrait: a horizontal edge at y). */
  EDGE: number;
  DOCK_X: number;
  DOCK_Y: number;
  /** Where crates can be dropped to deliver them: the sea around the ship. */
  SHIP_ZONE: Rect;
  SHIP_X: number;
  SHIP_Y: number;
  SIGN_Y: number;
  /** Where the sun sets (a glow on the horizon, between the header text and the buttons). */
  SUN: { x: number; y: number };
  /** The teach demo's Skip pill. Portrait: in the free sea at the right (the top centre is the header row). Landscape: the default, top centre. */
  SKIP_AT: { x: number; y: number } | null;
  /**
   * A centred screen (pause menu) is designed on the 1280x720 stage. In portrait it is shifted so its centre stays the stage
   * centre: add `OX` to a landscape x and `OY` to a landscape y.
   */
  OX: number;
  OY: number;
  /** Day-end panel. Landscape: on the right, so the ship stays visible. Portrait: on the lower part, over the dock. */
  END_PANEL: Rect;
  /** Where the day-end title and result text sit, as offsets from the panel top (landscape: y 144 and 316.8 on the 720 stage). */
  END_TITLE_DY: number;
  END_BODY_DY: number;
  /** Title card (#235). Landscape: on the dock side. Portrait: over the dock, so the harbour and the demo ship stay in view. */
  TITLE_CARD: Rect;
  /** The plain full-width panel of a default overlay. */
  PANEL: Rect;
  /** Header: the coin counter's position and anchor (portrait puts it on the second line, clear of the Mute and Pause buttons). */
  COIN_TEXT: { x: number; y: number; anchorX: number };
  /** Word-wrap width of the overlay body text. Portrait panels are 680 wide, so long lines wrap; landscape never wraps (as before). */
  BODY_WRAP: number | null;
  /** The play hint at the bottom edge. */
  HINT: { y: number; wrap: number };
  /** Itch's Rate and More games links: a column on the free right side (landscape), or a row under the goal bar (portrait). */
  LINKS_AS_ROW: boolean;
  /** The dock upgrade shop. */
  SHOP: { titleY: number; coins: { x: number; y: number; anchorX: number }; rowX: number; rowY: number; rowStep: number; buyX: number; buyDy: number };
}

/**
 * Portrait stage height for a screen `w` by `h` (CSS px of the canvas): as tall as the screen is, between 9:16 and 9:21. A wider
 * screen (tablet, desktop window) gets 1280 and is letterboxed as before; a screen taller than 9:21 gets bars (as a fold cover would).
 */
export function portraitHeight(w: number, h: number): number {
  if (!(w > 0) || !(h > 0)) return PORTRAIT_H_MIN;
  // Rounded up, so the scale is set by the width and the stage covers the full height (a sub-pixel strip at most at the sides).
  const want = Math.ceil((PORTRAIT_W * h) / w - 1e-6);
  return Math.max(PORTRAIT_H_MIN, Math.min(PORTRAIT_H_MAX, want));
}

/** The landscape stage (the shipped layout). */
function landscape(): Layout {
  return {
    portrait: false,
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
    COIN_TEXT: { x: 1280 - 218, y: 24, anchorX: 1 },
    BODY_WRAP: null,
    HINT: { y: 720 - 44, wrap: 1000 },
    LINKS_AS_ROW: false,
    SHOP: { titleY: 66, coins: { x: 1280 - 240, y: 66, anchorX: 1 }, rowX: 120, rowY: 140, rowStep: 118, buyX: 1280 - 120 - 160, buyDy: 36 },
  };
}

/**
 * The portrait stage, `height` tall (1280 to 1680). The 1280 values are the #286 design; every extra unit of height `extra`
 * goes to the sea: things anchored to the top (header, sun, Skip) keep their y, things anchored to the bottom (dock, chute bar, hint,
 * day-end panel, title card) move down by `extra`, and so do the ship, its sign and the drop zone, so they keep their distance
 * from the dock: the longest drag from the dock to the ship stays the same at every height (about 471 units, within one-handed thumb
 * reach, see docs/merge-dock-portrait-reach.md) and the extra height becomes sky and sea above the ship.
 */
function portrait(height: number): Layout {
  const W = PORTRAIT_W;
  const H = Math.max(PORTRAIT_H_MIN, Math.min(PORTRAIT_H_MAX, Math.round(height)));
  const extra = H - PORTRAIT_H_MIN;
  const ship = extra;
  return {
    portrait: true,
    W,
    H,
    EDGE: 620 + extra,
    DOCK_X: Math.round((W - DOCK_W) / 2),
    DOCK_Y: 690 + extra,
    SHIP_ZONE: { x: 20, y: 130 + extra, w: 680, h: 490 },
    SHIP_X: 350,
    SHIP_Y: 520 + ship,
    SIGN_Y: 200 + ship,
    SUN: { x: 480, y: 128 },
    SKIP_AT: { x: W - 160, y: 135 },
    OX: (W - 1280) / 2,
    OY: (H - 720) / 2,
    END_PANEL: { x: 20, y: 400 + extra, w: 680, h: 856 },
    END_TITLE_DY: 120,
    END_BODY_DY: 330,
    TITLE_CARD: { x: 20, y: 648 + extra, w: 680, h: 608 },
    PANEL: { x: 20, y: 200 + Math.round(extra / 2), w: 680, h: 880 },
    COIN_TEXT: { x: 320, y: 62, anchorX: 0 },
    BODY_WRAP: 620,
    HINT: { y: H - 60, wrap: 640 },
    LINKS_AS_ROW: true,
    SHOP: { titleY: 150, coins: { x: W / 2, y: 205, anchorX: 0.5 }, rowX: 60, rowY: 255, rowStep: 215 + Math.round(extra / 4), buyX: W - 60 - 160, buyDy: 140 },
  };
}

/** Pure: the landscape layout, or the portrait one at `height` (ignored for landscape). */
export function computeLayout(isPortrait: boolean, height: number = PORTRAIT_H_MIN): Layout {
  return isPortrait ? portrait(height) : landscape();
}

/**
 * Which mode a page asks for. The URL option wins when it is one of the three values; else the build default; else landscape.
 * Both arguments are raw strings (the `layout` query value and `VITE_MERGE_DOCK_LAYOUT`), `null` or `undefined` when absent.
 */
export function parseLayoutMode(urlValue: string | null | undefined, buildDefault: string | null | undefined): LayoutMode {
  const valid = (v: string | null | undefined): LayoutMode | null => {
    const s = (v ?? "").trim().toLowerCase();
    return s === "landscape" || s === "portrait" || s === "auto" ? s : null;
  };
  return valid(urlValue) ?? valid(buildDefault) ?? "landscape";
}

/** The layout for a mode on a screen `w` by `h` (CSS px of the canvas). `auto` is portrait when the screen is taller than wide. */
export function resolveLayout(mode: LayoutMode, w: number, h: number): Layout {
  const isPortrait = mode === "portrait" || (mode === "auto" && h > w);
  return computeLayout(isPortrait, isPortrait ? portraitHeight(w, h) : undefined);
}

/** Same stage shape: scenes compare this to know whether the geometry changed under them. */
export function layoutKey(l: Layout): string {
  return l.portrait ? `p${l.H}` : "l";
}

/** The current layout. Read it each time (`L.DOCK_X`); it is overwritten in place by `setLayout`. Starts as landscape. */
export const L: Layout = landscape();

/** Makes `next` the current layout. Returns true when the stage shape changed. */
export function setLayout(next: Layout): boolean {
  const changed = layoutKey(next) !== layoutKey(L);
  if (changed) Object.assign(L, next);
  return changed;
}
