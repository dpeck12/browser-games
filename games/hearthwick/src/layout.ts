/**
 * Screen layout (#318). Hearthwick has two stages, as Merge Dock does (#286, #290):
 *   landscape  1280x720 (wider on a wide screen, `fit: "expand"`): the board on the left, goal, score, village panel and boosters
 *              in a column on the right. The shipped layout; every value below is the one play.ts used before #318.
 *   portrait   720 wide and 1280 to 1680 tall: goal and score above the board, the board as large as the width allows,
 *              boosters under it (under the thumb) and the village panel at the bottom. On a phone taller than 9:16 the stage
 *              grows in height (up to 9:21) instead of showing bars; the extra height goes to the village panel.
 *
 * The layout is a function of the screen shape and can change while the game runs (`?layout=auto` follows rotation).
 * `computeLayout` and `resolveLayout` are pure; `L` is the current layout, one mutable object that `setLayout` overwrites, so the
 * scene reads `L.BY` and so on every time and never keeps a copy.
 *
 * Coordinates: x is measured from the left edge of the design area (the scene adds `ox`, which centres it on a wider view),
 * y from the top of the stage. Which layout a page uses: `?layout=landscape|portrait|auto`, else the build default
 * `VITE_HEARTHWICK_LAYOUT`, else landscape (`parseLayoutMode`). Unset is landscape for every build, so no portal bundle changes
 * until a build sets it. Nothing in here touches `location` or `import.meta.env`: `main.ts` reads them and passes the strings in.
 */

import { COLS, ROWS } from "./sim/board";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Pt {
  x: number;
  y: number;
}

export type LayoutMode = "landscape" | "portrait" | "auto";

export const LANDSCAPE_W = 1280;
export const LANDSCAPE_H = 720;
/** The portrait stage is always this wide; its height runs from MIN (9:16) to MAX (about 9:21) with the screen shape. */
export const PORTRAIT_W = 720;
export const PORTRAIT_H_MIN = 1280;
export const PORTRAIT_H_MAX = 1680;

/** Where the village panel sits in a level and how its buildings are gridded. */
export interface HudPanel extends Rect {
  cols: number;
  /** Height of one row of buildings (the header takes 42 above the first row). */
  rowH: number;
}

/** The title screen's village: the grid of buildings and the line above it. */
export interface TitleGrid {
  x: number;
  y: number;
  w: number;
  h: number;
  cols: number;
  headerX: number;
  headerY: number;
  headerCentre: boolean;
}

export interface EndButtons {
  /** Offset from the panel's centre x, and the y of the button's centre. */
  win: Array<{ dx: number; y: number }>;
  daily: Array<{ dx: number; y: number }>;
  lose: Array<{ dx: number; y: number }>;
}

export interface Layout {
  portrait: boolean;
  W: number;
  H: number;
  // --- board ---
  CELL: number;
  BOARD: number;
  BX: number;
  BY: number;
  /** Word-wrap width of the hint, tagline and streak lines. */
  WRAP: number;
  // --- play HUD ---
  /** The mute button: x from the design area's left (landscape: from the right edge of the view), y. */
  MUTE: { x: number; y: number; fromViewRight: boolean };
  LEVEL: Pt;
  MOVES: Pt;
  PAUSE: Pt;
  GOALS: Pt;
  /** Score text, and whether it is right-aligned at its x. */
  SCORE: Pt & { right: boolean };
  /** "Stars if won": right-aligned label, the first star's centre and the step between stars. */
  STARS: { label: Pt; x: number; y: number; step: number };
  NOTICE: Pt;
  /** The notice sits over the board in portrait, on a dark pill so tiles do not fight the words. */
  NOTICE_PILL: boolean;
  HINT: (goalCount: number) => Pt;
  BOOST_W: number;
  /** Centres of the three booster buttons (mallet, shuffle, +3 moves) and the y of their price lines. */
  BOOST: { xs: [number, number, number]; y: number; priceY: number };
  SKIP: Rect;
  HUD_PANEL: HudPanel;
  // --- title ---
  TITLE: Pt & { centre: boolean };
  TAGLINE: Pt;
  STREAK: Pt;
  SAVE_NOTE: Pt;
  KINDLING: Pt & { right: boolean };
  TITLE_BUTTONS: { x: number; play: number; levels: number; daily: number; reward: number };
  MOTION: Pt & { w: number };
  TITLE_GRID: TitleGrid;
  // --- level map ---
  MAP: { title: Pt; back: Pt; stars: Pt; x0: number; y0: number; cardW: number; cardH: number; gx: number; gy: number; cols: number; wide: boolean };
  // --- end screen ---
  END: {
    panel: Rect;
    titleY: number;
    starsY: number;
    starsStep: number;
    mended: Rect;
    next: Rect;
    toastY: number;
    bodyY: number;
    bodyPlainY: number;
    bodyWrap: number;
    goalY: number;
    linksY: number;
    /** Goal bar and links on a screen with no mended building (a lost level, the daily result): closer to the text. */
    goalPlainY: number;
    linksPlainY: number;
    buttons: EndButtons;
  };
}

/**
 * Portrait stage height for a screen `w` by `h` (CSS px of the canvas): as tall as the screen is, between 9:16 and 9:21. A wider
 * screen (tablet, desktop window) gets 1280; a screen taller than 9:21 gets bars.
 */
export function portraitHeight(w: number, h: number): number {
  if (!(w > 0) || !(h > 0)) return PORTRAIT_H_MIN;
  const want = Math.ceil((PORTRAIT_W * h) / w - 1e-6);
  return Math.max(PORTRAIT_H_MIN, Math.min(PORTRAIT_H_MAX, want));
}

const HEADER = 42;

/** The landscape stage: the numbers play.ts held as constants before #318. */
function landscape(): Layout {
  const BX = 40;
  const CELL = 88;
  const BOARD = COLS * CELL;
  const COL = BX + BOARD + 44;
  const cx = LANDSCAPE_W / 2;
  return {
    portrait: false,
    W: LANDSCAPE_W,
    H: LANDSCAPE_H,
    CELL,
    BOARD,
    BX,
    BY: 92,
    WRAP: 540,
    MUTE: { x: 104, y: 12, fromViewRight: true },
    LEVEL: { x: BX, y: 28 },
    MOVES: { x: COL, y: 14 },
    PAUSE: { x: COL + 540 - 196, y: 4 },
    GOALS: { x: COL, y: 100 },
    SCORE: { x: COL, y: 226, right: false },
    STARS: { label: { x: COL + 540 - 160, y: 226 }, x: COL + 540 - 130, y: 246, step: 44 },
    NOTICE: { x: BX + BOARD / 2 + 70, y: 60 },
    NOTICE_PILL: false,
    HINT: (n) => ({ x: COL, y: 100 + n * 40 + 4 }),
    BOOST_W: 172,
    BOOST: { xs: [COL + 86, COL + 270, COL + 454], y: 622, priceY: 670 },
    SKIP: { x: BX + 470, y: 4, w: 150, h: 88 },
    HUD_PANEL: { x: COL - 10, y: 270, w: 560, h: 304, cols: 3, rowH: 85 },
    TITLE: { x: 700, y: 40, centre: false },
    TAGLINE: { x: 700, y: 140 },
    STREAK: { x: 700, y: 224 },
    SAVE_NOTE: { x: 330, y: 600 },
    KINDLING: { x: 60, y: 556, right: false },
    TITLE_BUTTONS: { x: 900, play: 354, levels: 454, daily: 554, reward: 654 },
    MOTION: { x: 250, y: 664, w: 380 },
    TITLE_GRID: { x: 60, y: 70, w: 190, h: 156, cols: 3, headerX: 60, headerY: 20, headerCentre: false },
    MAP: { title: { x: 280, y: 18 }, back: { x: 150, y: 58 }, stars: { x: 700, y: 34 }, x0: 41, y0: 118, cardW: 392, cardH: 152, gx: 14, gy: 10, cols: 3, wide: false },
    END: {
      panel: { x: cx - 420, y: 30, w: 840, h: 682 },
      titleY: 100,
      starsY: 180,
      starsStep: 90,
      mended: { x: cx - 410, y: 110, w: 230, h: 176 },
      next: { x: cx + 250, y: 150, w: 160, h: 122 },
      toastY: 250,
      bodyY: 292,
      bodyPlainY: 240,
      bodyWrap: 560,
      goalY: 410,
      linksY: 504,
      goalPlainY: 410,
      linksPlainY: 504,
      buttons: {
        win: [{ dx: -234, y: 654 }, { dx: 50, y: 654 }, { dx: 284, y: 654 }],
        daily: [{ dx: -234, y: 654 }, { dx: 50, y: 654 }, { dx: 284, y: 654 }],
        lose: [{ dx: -264, y: 654 }, { dx: 43, y: 654 }, { dx: 313, y: 654 }],
      },
    },
  };
}

/**
 * The portrait stage, `height` tall (1280 to 1680). The board is as wide as the stage allows (7 cells of 98 in 720). At 1280 the
 * rows from the top are: the top bar (level, pause, mute), moves and score with the stars, the goals, the board, the boosters
 * (88 tall, 200 wide: the thumb zone), their prices, and the village panel at the bottom. Every extra unit of height `e` goes a
 * quarter to the gap above the board and three quarters to the village panel, which turns from a strip of nine into a 3x3 grid.
 */
function portrait(height: number): Layout {
  const W = PORTRAIT_W;
  const H = Math.max(PORTRAIT_H_MIN, Math.min(PORTRAIT_H_MAX, Math.round(height)));
  const e = H - PORTRAIT_H_MIN;
  const gap = Math.round(e * 0.25);
  const CELL = 98;
  const BOARD = COLS * CELL;
  const BX = Math.round((W - BOARD) / 2);
  const BY = 292 + gap;
  const boostTop = BY + BOARD + 22;
  const panelY = boostTop + 138;
  const panelH = H - 12 - panelY;
  const cols = panelH >= 330 ? 3 : 9;
  const cx = W / 2;
  // Title: the village grid sits in the space between the top block and the buttons, which hang from the bottom edge.
  const bonus = Math.round(Math.min(e, 300) / 6);
  const free = e - 3 * bonus;
  const s = Math.round(free / 4);
  const gridTop = 246 + 2 * s;
  // End screen: a panel 1100 tall, centred on the stage; its content hangs from the top and the buttons from the bottom.
  const P = Math.round((H - 1100) / 2);
  const rowBtn = [{ dx: -102, y: P + 1030 }, { dx: 132, y: P + 1030 }];
  return {
    portrait: true,
    W,
    H,
    CELL,
    BOARD,
    BX,
    BY,
    WRAP: 672,
    MUTE: { x: W - 104, y: 8, fromViewRight: false },
    LEVEL: { x: 24, y: 28 },
    MOVES: { x: 24, y: 100 },
    PAUSE: { x: W - 196, y: 8 },
    GOALS: { x: 24, y: 192 },
    SCORE: { x: W - 24, y: 104, right: true },
    STARS: { label: { x: W - 24 - 3 * 44 - 6, y: 146 }, x: W - 24 - 132 + 22, y: 166, step: 44 },
    NOTICE: { x: cx, y: BY + CELL / 2 },
    NOTICE_PILL: true,
    HINT: () => ({ x: 24, y: boostTop }),
    BOOST_W: 200,
    BOOST: { xs: [cx - 224, cx, cx + 224], y: boostTop + 44, priceY: boostTop + 92 },
    SKIP: { x: 270, y: 8, w: 150, h: 88 },
    HUD_PANEL: { x: 12, y: panelY, w: W - 24, h: panelH, cols, rowH: cols === 3 ? Math.floor((panelH - HEADER - 8) / 3) : panelH - HEADER - 8 },
    TITLE: { x: cx, y: 40 + s, centre: true },
    TAGLINE: { x: cx, y: 134 + s },
    STREAK: { x: cx, y: H - 578 },
    SAVE_NOTE: { x: cx, y: 172 + s },
    KINDLING: { x: W - 24, y: gridTop - 40, right: true },
    TITLE_BUTTONS: { x: cx, play: H - 454, levels: H - 354, daily: H - 254, reward: H - 154 },
    MOTION: { x: cx, y: H - 54, w: 380 },
    TITLE_GRID: { x: 36, y: gridTop, w: 216, h: 148 + bonus, cols: 3, headerX: 24, headerY: gridTop - 40, headerCentre: false },
    MAP: {
      title: { x: 270, y: 18 },
      back: { x: 130, y: 58 },
      stars: { x: 270, y: 80 },
      x0: 12,
      y0: 140,
      cardW: W - 24,
      cardH: 100,
      gx: 0,
      gy: Math.max(8, Math.min(24, Math.floor((H - 140 - 16 - 9 * 100) / 8))),
      cols: 1,
      wide: true,
    },
    END: {
      panel: { x: 20, y: P, w: W - 40, h: 1100 },
      titleY: P + 70,
      starsY: P + 170,
      starsStep: 90,
      mended: { x: cx - 330, y: P + 240, w: 230, h: 176 },
      next: { x: cx + 170, y: P + 265, w: 160, h: 122 },
      toastY: P + 450,
      bodyY: P + 500,
      bodyPlainY: P + 250,
      bodyWrap: 600,
      goalY: P + 700,
      linksY: P + 790,
      goalPlainY: P + 480,
      linksPlainY: P + 600,
      buttons: {
        win: [{ dx: 0, y: P + 930 }, rowBtn[0]!, rowBtn[1]!],
        daily: [{ dx: 0, y: P + 930 }, rowBtn[0]!, rowBtn[1]!],
        lose: [{ dx: -172, y: P + 930 }, { dx: 147, y: P + 930 }, { dx: 0, y: P + 1030 }],
      },
    },
  };
}

/** Pure: the landscape layout, or the portrait one at `height` (ignored for landscape). */
export function computeLayout(isPortrait: boolean, height: number = PORTRAIT_H_MIN): Layout {
  return isPortrait ? portrait(height) : landscape();
}

/**
 * Which mode a page asks for. The URL option wins when it is one of the three values; else the build default; else landscape.
 * Both arguments are raw strings (the `layout` query value and `VITE_HEARTHWICK_LAYOUT`), `null` or `undefined` when absent.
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

/** Same stage shape: the scene compares this to know whether the geometry changed under it. */
export function layoutKey(l: Layout): string {
  return l.portrait ? `p${l.H}` : "l";
}

/** The current layout. Read it each time (`L.BY`); it is overwritten in place by `setLayout`. Starts as landscape. */
export const L: Layout = landscape();

/** Makes `next` the current layout. Returns true when the stage shape changed. */
export function setLayout(next: Layout): boolean {
  const changed = layoutKey(next) !== layoutKey(L);
  if (changed) Object.assign(L, next);
  return changed;
}

/** Board geometry for a layout: the rectangle, a cell's centre and which cell a point is in (-1 outside). `ox` is the design area's left. */
export function boardRect(l: Layout, ox: number): Rect {
  return { x: ox + l.BX, y: l.BY, w: l.BOARD, h: l.BOARD };
}
export function cellCentre(l: Layout, ox: number, i: number): Pt {
  return { x: ox + l.BX + (i % COLS) * l.CELL + l.CELL / 2, y: l.BY + Math.floor(i / COLS) * l.CELL + l.CELL / 2 };
}
export function cellAt(l: Layout, ox: number, p: Pt): number {
  const x = Math.floor((p.x - ox - l.BX) / l.CELL);
  const y = Math.floor((p.y - l.BY) / l.CELL);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? y * COLS + x : -1;
}
