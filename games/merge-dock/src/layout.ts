/**
 * Screen layout (#286). Merge Dock has two stages, chosen once when the page loads:
 *   landscape  1280x720, the harbour on the left and the dock on the right (the shipped layout; values below are unchanged)
 *   portrait   720x1280, the harbour on top and the dock under it, so the crates sit under the thumb
 *
 * Portrait is a prototype and opt-in: it is used only with `?layout=portrait` for now. Phones held upright still get the
 * "turn your device sideways" screen until that default is flipped (see `PORTRAIT` below and `main.ts`).
 *
 * Everything that depends on the stage shape lives here, so `render.ts` and `play.ts` read numbers and do not hold any.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function wantsPortrait(): boolean {
  try {
    return new URLSearchParams(location.search).get("layout") === "portrait";
  } catch {
    // No `location` (unit tests in node): landscape.
    return false;
  }
}

/** True when this page uses the portrait stage. Decided once, at load. */
export const PORTRAIT = wantsPortrait();

export const W = PORTRAIT ? 720 : 1280;
export const H = PORTRAIT ? 1280 : 720;

/** Crate slot size and gap (the dock is 4 columns by 3 rows, see `TUNING`). */
export const SLOT = 150;
export const SLOT_GAP = 14;
const DOCK_W = 4 * (SLOT + SLOT_GAP) - SLOT_GAP;

/** Where the sea ends and the dock planks begin (landscape: a vertical edge at x, portrait: a horizontal edge at y). */
export const EDGE = PORTRAIT ? 620 : 520;

export const DOCK_X = PORTRAIT ? Math.round((W - DOCK_W) / 2) : 548;
export const DOCK_Y = PORTRAIT ? 690 : 168;

/** Where crates can be dropped to deliver them: the sea around the ship. */
export const SHIP_ZONE: Rect = PORTRAIT ? { x: 20, y: 130, w: 680, h: 490 } : { x: 30, y: 150, w: 470, h: 520 };
export const SHIP_X = PORTRAIT ? 350 : 265;
export const SHIP_Y = 520;
export const SIGN_Y = 200;

/** Where the sun sets (a glow on the horizon, between the header text and the buttons). */
export const SUN = PORTRAIT ? { x: 480, y: 128 } : { x: 430, y: 128 };

/** The teach demo's Skip pill. Portrait: in the free sea at the right (the top centre is the header row). Landscape: the default, top centre. */
export const SKIP_AT: { x: number; y: number } | null = PORTRAIT ? { x: W - 160, y: 135 } : null;

/**
 * A centred screen (pause menu, default panel) is designed on the 1280x720 stage. In portrait it is shifted so its centre
 * stays the stage centre: add `OX` to a landscape x and `OY` to a landscape y.
 */
export const OX = (W - 1280) / 2;
export const OY = (H - 720) / 2;

/** Day-end panel. Landscape: on the right, so the ship stays visible. Portrait: on the lower part, over the dock. */
export const END_PANEL: Rect = PORTRAIT ? { x: 20, y: 400, w: 680, h: 856 } : { x: 440, y: 24, w: 820, h: 680 };

/** Where the day-end title and result text sit, as offsets from the panel top (landscape: y 144 and 316.8 on the 720 stage). */
export const END_TITLE_DY = 120;
export const END_BODY_DY = PORTRAIT ? 330 : 292.8;

/** Title card (#235). Landscape: on the dock side. Portrait: over the dock, so the harbour and the demo ship stay in view. */
export const TITLE_CARD: Rect = PORTRAIT ? { x: 20, y: 648, w: 680, h: 608 } : { x: 540, y: 88, w: 700, h: 608 };

/** Header: the coin counter's position and anchor (portrait puts it on the second line, clear of the Mute and Pause buttons). */
export const COIN_TEXT = PORTRAIT ? { x: 320, y: 62, anchorX: 0 } : { x: W - 218, y: 24, anchorX: 1 };

/** Word-wrap width of the overlay body text. Portrait panels are 680 wide, so long lines wrap; landscape never wraps (as before). */
export const BODY_WRAP: number | null = PORTRAIT ? 620 : null;

/** The play hint at the bottom edge. */
export const HINT = PORTRAIT ? { y: H - 60, wrap: 640 } : { y: H - 44, wrap: 1000 };

/** Itch's Rate and More games links: a column on the free right side (landscape), or a row under the goal bar (portrait). */
export const LINKS_AS_ROW = PORTRAIT;

/** The dock upgrade shop. */
export const SHOP = PORTRAIT
  ? { titleY: 150, coins: { x: W / 2, y: 205, anchorX: 0.5 }, rowX: 60, rowY: 255, rowStep: 215, buyX: W - 60 - 160, buyDy: 140 }
  : { titleY: 66, coins: { x: W - 240, y: 66, anchorX: 1 }, rowX: 120, rowY: 140, rowStep: 118, buyX: W - 120 - 160, buyDy: 36 };
