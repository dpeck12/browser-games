import { Color } from "pixi.js";
import { theme } from "./theme";

const M = theme.materials as Record<string, string> as Record<"stone" | "glow" | "crystal" | "grass" | "water" | "fire" | "gold", string>;
const C = theme.colors;

/** Mixes two #rrggbb colours: 0 is all `a`, 1 is all `b`. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("");
}

/**
 * The ten piece colours, Pebble to Sun. Each comes from a theme material or role, ordered so that neighbours differ in
 * hue (grey, teal, orange, violet, green, red, sky, amber, periwinkle, then a pale gold sun). Size and the number on
 * the piece back the colour up.
 */
export const TIER_COLOURS: readonly string[] = [
  M.stone,
  M.glow,
  C.accent,
  M.crystal,
  M.grass,
  C.danger,
  M.water,
  M.fire,
  C.primary,
  mix(M.gold, C.text, 0.55),
];

/** The same colours as Pixi numbers, for the particle system. */
export const TIER_NUMBERS: readonly number[] = TIER_COLOURS.map((c) => new Color(c).toNumber());
export const TEXT_NUMBER = new Color(C.text).toNumber();
