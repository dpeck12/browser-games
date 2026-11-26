import type { BurstOptions } from "@bg/core";

/** Pixi particles take 0xRRGGBB numbers; theme colours are "#rrggbb". */
export function hexToNum(hex: string): number {
  return parseInt(hex.replace("#", ""), 16);
}

/** Small splash in the painted tile's colour, thrown outwards and falling a little. */
export function stepSplash(colour: string): BurstOptions {
  return { count: 8, colors: [hexToNum(colour)], speed: [80, 240], size: [3, 7], life: [0.25, 0.55], gravity: 500 };
}

/** Bigger burst on a win, in the paint colour plus the given accents. */
export function winSplash(colour: string, accents: string[]): BurstOptions {
  return { count: 40, colors: [hexToNum(colour), ...accents.map(hexToNum)], speed: [160, 520], size: [4, 10], life: [0.5, 1.1], gravity: 400 };
}

/** Tiny pop when a step is undone. */
export function undoPop(colour: string): BurstOptions {
  return { count: 5, colors: [hexToNum(colour)], speed: [40, 140], size: [2, 5], life: [0.15, 0.35], gravity: 0 };
}

/** Trauma added when the player gets stuck, and the largest burst size the particle pool needs. */
export const STUCK_TRAUMA = 0.45;
export const POOL = 160;
