import type { GameTheme } from "@bg/core";
import { theme as generated } from "./theme";

/**
 * Hearthwick's hand-written look (ticket #315): a deep dusk sky and a warm hearth glow. theme.ts is generated from a brief
 * (pale ice blue, flat paper) and says do not edit it by hand, so the game draws with this theme instead: the generated one
 * with every colour replaced, the paper art direction dropped (so panels and buttons draw plainly) and the button lip and
 * shadow raised for depth. Fonts, scale and shape sizes stay the generated ones.
 *
 * The file is named *theme.ts on purpose: scripts/design/check-source.mjs lets colours live in theme files and counts raw hex
 * in the rest of the game code. Contrast is held by palette-theme.test.ts: text on every surface at 4.5 to 1, tiles on the board at 3 to 1, tiles told apart.
 */
export const PALETTE = {
  /** Sky from the top of the screen down to the horizon glow. */
  sky: ["#0c1446", "#1d1a66", "#3a2380", "#7b2f86", "#d4584f", "#ff9a4d"] as const,
  /** Far to near ridges (dark indigo) and the cool rim light on their top edge. */
  ridgeFar: "#2a2070",
  ridgeMid: "#1d1658",
  ridgeNear: "#130e40",
  snowRim: "#bfe3ff",
  star: "#e8f0ff",
  /** The hearth and window light. */
  fire: "#ff8a1f",
  ember: "#ffb347",
  glow: "#ffd27a",
  /** Tile bodies, by kind: Log, Wool, Loaf, Slate, Pine, Berry. Bright and well apart in hue and lightness. */
  tiles: ["#cc6a1e", "#a35bff", "#ffd21a", "#2fb8ff", "#3be37f", "#ff2d6f"] as const,
  /** The board: plate, the two cell shades, the lit frame (outer, inner). */
  plate: "#120c3a",
  cellA: "#241c62",
  cellB: "#2d2475",
  rimOuter: "#a8420e",
  rimInner: "#ffb43a",
  /** Frost and drift, snow white with a blue shade. */
  white: "#ffffff",
  crumb: "#ffe6a0",
  neutral: "#9a9cb8",
  snow: "#eaf6ff",
  snowShade: "#9cc7ee",
  iceLine: "#7fb8e6",
} as const;

export const theme: GameTheme = {
  ...generated,
  mode: "dark",
  colors: {
    bg: "#1a1450",
    surface: "#2a2266",
    overlay: "#0a0622",
    text: "#fff3dc",
    textMuted: "#c3b9f0",
    primary: "#c93f08",
    onPrimary: "#ffffff",
    secondary: "#41389a",
    accent: "#ffc43d",
    positive: "#3ddc84",
    danger: "#ff5470",
    ink: "#07041a",
  },
  materials: {
    wood: "#c9873f",
    stone: "#9a9cb8",
    metal: "#8fa3c4",
    water: "#3f9bff",
    grass: "#4fcf6e",
    sand: "#e0b366",
    fire: "#ff5a3c",
    ice: "#9bdcff",
    gold: "#ffcb3d",
    brick: "#d9605a",
    slime: "#6bdc4a",
    crystal: "#a46bff",
    glow: "#4de8e0",
    rust: "#c8643c",
    bone: "#e6dcc0",
    cloud: "#c4cbe8",
  },
  entities: [PALETTE.tiles[0], PALETTE.tiles[1], PALETTE.tiles[2], PALETTE.tiles[3]],
  shape: { ...generated.shape, lip: 7, shadow: 6 },
  art: undefined,
};

const channel = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance of a #rrggbb colour, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio of two #rrggbb colours, 1 (same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Straight-line distance between two colours in RGB, 0 to about 441. A cheap "are these two tiles easy to tell apart". */
export function colourDistance(a: string, b: string): number {
  const x = parseInt(a.slice(1, 7), 16);
  const y = parseInt(b.slice(1, 7), 16);
  const d = (s: number): number => ((x >> s) & 255) - ((y >> s) & 255);
  return Math.hypot(d(16), d(8), d(0));
}
