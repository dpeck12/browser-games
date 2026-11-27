import { FillGradient, type Graphics } from "pixi.js";
import { darken, lightColour, mix, objectRadius, outlineColour, type GameTheme } from "./theme-helpers";
import { depthOf } from "./tokens";

/**
 * Depth and lighting helpers (#216): top highlight, glow, soft or hard shadow, vignette and gradient, chosen per mood
 * from the theme (`depthOf`). Every helper draws plain shapes with alpha. There are no filters and no blur, so the
 * cost is a few extra draw calls per object (see `depthShapeCost`; the budget is at most 8 per object).
 */

/** A vertical gradient from `top` to `bottom`, sized to the shape it fills (local texture space). */
export function verticalGradient(top: string, bottom: string): FillGradient {
  return new FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: 0, color: top },
      { offset: 1, color: bottom },
    ],
    textureSpace: "local",
  });
}

/**
 * A sky or panel gradient: `colour` lightened toward the text colour at the top by the mood's gradient strength.
 * Pixi draws gradients through a canvas, so with no DOM (unit tests, workers) this returns the flat colour instead.
 */
export function moodGradient(theme: GameTheme, colour: string): FillGradient | string {
  if (typeof document === "undefined") return colour;
  const k = depthOf(theme).gradient;
  return verticalGradient(mix(colour, lightColour(theme), k * 0.25), colour);
}

/** Light strip along the top of a rounded rect. Does nothing in moods with no highlight. */
export function drawHighlight(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number): Graphics {
  const d = depthOf(theme).highlight;
  if (d.alpha <= 0 || d.height <= 0) return g;
  const hh = Math.max(2, h * d.height);
  const inset = Math.min(radius * 0.5, w / 4);
  g.roundRect(x + inset, y + 2, w - inset * 2, hh, Math.min(radius, hh / 2)).fill({ color: lightColour(theme), alpha: d.alpha });
  return g;
}

/** Rim glow around a circle: stacked rings that fade outward. Does nothing in moods with no glow. */
export function drawGlow(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, colour: string): Graphics {
  const d = depthOf(theme).glow;
  for (let i = d.rings; i >= 1; i--) {
    const reach = (d.reach * i) / d.rings;
    g.circle(cx, cy, radius + reach).fill({ color: colour, alpha: d.alpha * (1 - (i - 1) / d.rings) * 0.6 });
  }
  return g;
}

/** Rim glow around a rounded rect, same idea as `drawGlow`. */
export function drawRectGlow(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number, colour: string): Graphics {
  const d = depthOf(theme).glow;
  for (let i = d.rings; i >= 1; i--) {
    const reach = (d.reach * i) / d.rings;
    g.roundRect(x - reach, y - reach, w + reach * 2, h + reach * 2, radius + reach).fill({ color: colour, alpha: d.alpha * (1 - (i - 1) / d.rings) * 0.6 });
  }
  return g;
}

/**
 * Shadow under a rounded rect, in the mood's style: a hard offset copy, soft stacked copies that grow and fade, or
 * nothing. Draw it before the object.
 */
export function drawShadow(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, radius: number): Graphics {
  const s = depthOf(theme).shadow;
  if (s.kind === "none" || s.layers <= 0) return g;
  if (s.kind === "hard") {
    g.roundRect(x + s.offset, y + s.offset, w, h, radius).fill({ color: "#000000", alpha: s.alpha });
    return g;
  }
  for (let i = s.layers; i >= 1; i--) {
    const grow = (i * s.offset) / s.layers;
    g.roundRect(x - grow / 2, y + s.offset - grow / 2, w + grow, h + grow, radius + grow / 2).fill({ color: "#000000", alpha: (s.alpha / s.layers) * 1.2 });
  }
  return g;
}

/** Darkens the edge of the screen: stacked frames that get fainter toward the centre. No-op for moods with no vignette. */
export function drawVignette(g: Graphics, theme: GameTheme, w: number, h: number, steps = 6): Graphics {
  const v = depthOf(theme).vignette;
  if (v <= 0) return g;
  const depth = Math.min(w, h) * 0.22;
  for (let i = 0; i < steps; i++) {
    const inset = (depth * i) / steps;
    const band = depth / steps;
    const alpha = v * (1 - i / steps) ** 2 * 0.5;
    g.rect(inset, inset, w - inset * 2, h - inset * 2).stroke({ color: theme.colors.overlay, width: band, alpha, alignment: 1 });
  }
  return g;
}

/**
 * A lit game object: shadow, glow (if the mood has one), fill, top highlight and the theme's outline, in one call.
 * Rounded by the theme's object rounding. The glow takes its colour from the fill.
 */
export function drawLitRect(g: Graphics, theme: GameTheme, x: number, y: number, w: number, h: number, fill: string): Graphics {
  const r = objectRadius(theme, w, h);
  drawShadow(g, theme, x, y, w, h, r);
  drawRectGlow(g, theme, x, y, w, h, r, fill);
  g.roundRect(x, y, w, h, r).fill(fill);
  drawHighlight(g, theme, x, y, w, h, r);
  const width = theme.shape.outline * (Math.min(w, h) > 60 ? 1 : 0.6);
  if (width > 0) g.roundRect(x, y, w, h, r).stroke({ color: outlineColour(theme, fill), width });
  return g;
}

/** A lit circle: same stack as `drawLitRect`, for balls, heads and wheels. */
export function drawLitCircle(g: Graphics, theme: GameTheme, cx: number, cy: number, radius: number, fill: string): Graphics {
  const s = depthOf(theme).shadow;
  if (s.kind === "hard") g.circle(cx + s.offset, cy + s.offset, radius).fill({ color: "#000000", alpha: s.alpha });
  else if (s.kind === "soft") {
    for (let i = s.layers; i >= 1; i--) g.circle(cx, cy + s.offset, radius + (i * s.offset) / s.layers / 2).fill({ color: "#000000", alpha: (s.alpha / s.layers) * 1.2 });
  }
  drawGlow(g, theme, cx, cy, radius, fill);
  g.circle(cx, cy, radius).fill(fill);
  const hl = depthOf(theme).highlight;
  if (hl.alpha > 0) g.circle(cx - radius * 0.3, cy - radius * 0.35, radius * 0.35).fill({ color: lightColour(theme), alpha: hl.alpha * 1.5 });
  const width = theme.shape.outline * (radius * 2 > 60 ? 1 : 0.6);
  if (width > 0) g.circle(cx, cy, radius).stroke({ color: outlineColour(theme, fill), width });
  return g;
}

/** The darker tone for the shaded side of an object (used by backdrops and bevels). */
export function shadeOf(fill: string): string {
  return darken(fill, 0.25);
}
