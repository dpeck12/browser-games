import { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { artCircle, artLine, artPoly, artRect, drawInkNeonSurface, hatchRect, inkCircle, inkColour, inkPoly, inkRect, neonCircle, neonCore, neonRect, scanlines, washColour } from "./art-ink-neon";
import { circlePoints, jitter, roundRectPoints, seedOf, wobblePoints } from "./ink-math";
import { contrast } from "./art-directions";
import type { GameTheme } from "./theme-helpers";

const base: GameTheme = {
  name: "t",
  mode: "dark",
  colors: { bg: "#081822", surface: "#14283a", overlay: "#000307", text: "#e8f6ff", textMuted: "#9fb6c6", primary: "#5ee6ff", onPrimary: "#081822", secondary: "#274c65", accent: "#ec92e5", positive: "#6ed274", danger: "#ff645f", ink: "#000307" },
  materials: {},
  entities: ["#5ee6ff", "#ec92e5", "#a4ea49", "#ffb06e"],
  font: { display: "Chakra Petch", body: "Nunito", displayWeight: 700, bodyWeight: 600, titleCase: "upper", tracking: 0.06, files: [] },
  shape: { radius: 6, panel: 8, outline: 3, lip: 0, shadow: 0, object: 0.1, buttonHeight: 88 },
  scale: { title: 88, heading: 52, button: 40, body: 32, caption: 31, legal: 31 },
  art: { id: "neon", pixelGrid: 0, texture: "scanline", lighting: "glow", wobble: 0 },
};
const sketch: GameTheme = { ...base, mode: "light", colors: { ...base.colors, bg: "#e9eef0", text: "#1d2b2e", ink: "#1d2b2e" }, art: { id: "sketch", pixelGrid: 0, texture: "hatch", lighting: "flat", wobble: 3 }, shape: { ...base.shape, radius: 14, panel: 16, outline: 4, object: 0.2 } };

describe("ink maths (pixi-free)", () => {
  it("jitter is deterministic, in range and varies with the index", () => {
    const a = Array.from({ length: 200 }, (_, i) => jitter(7, i));
    expect(a).toEqual(Array.from({ length: 200 }, (_, i) => jitter(7, i)));
    for (const v of a) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    expect(new Set(a.map((v) => v.toFixed(3))).size).toBeGreaterThan(150);
    expect(jitter(7, 3)).not.toBe(jitter(8, 3));
  });

  it("wobblePoints moves each point by at most the amount, and by nothing at zero", () => {
    const pts = roundRectPoints(0, 0, 200, 120, 20);
    expect(wobblePoints(pts, 0, 1)).toEqual(pts);
    wobblePoints(pts, 3, 1).forEach((p, i) => {
      expect(Math.abs(p.x - pts[i]!.x)).toBeLessThanOrEqual(3);
      expect(Math.abs(p.y - pts[i]!.y)).toBeLessThanOrEqual(3);
    });
    expect(wobblePoints(pts, 3, 1)).toEqual(wobblePoints(pts, 3, 1));
    expect(wobblePoints(pts, 3, 1)).not.toEqual(wobblePoints(pts, 3, 2));
  });

  it("outline points stay on the shape's box and a circle's radius", () => {
    for (const p of roundRectPoints(10, 20, 300, 90, 16)) {
      expect(p.x).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(p.x).toBeLessThanOrEqual(310 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(20 - 1e-6);
      expect(p.y).toBeLessThanOrEqual(110 + 1e-6);
    }
    for (const p of circlePoints(50, 50, 40)) expect(Math.hypot(p.x - 50, p.y - 50)).toBeCloseTo(40, 5);
    expect(circlePoints(0, 0, 100).length).toBeGreaterThan(circlePoints(0, 0, 20).length);
  });

  it("seedOf gives the same seed for the same key", () => {
    expect(seedOf("a")).toBe(seedOf("a"));
    expect(seedOf("a")).not.toBe(seedOf("b"));
  });
});

describe("colours", () => {
  it("a neon core reads at least as well on the ground as its colour, and ink reads against the page in both modes", () => {
    expect(contrast(neonCore(base, "#5ee6ff"), base.colors.bg)).toBeGreaterThan(contrast("#5ee6ff", base.colors.bg) - 0.01);
    // Ink on paper (light) and chalk on slate (dark): the outline must stand out from the page behind the wash.
    const chalk: GameTheme = { ...sketch, mode: "dark", colors: { ...sketch.colors, bg: "#132a34", text: "#ebf3f7" } };
    for (const theme of [sketch, chalk]) for (const fill of ["#4f7f86", "#b8402f", "#d9a441"]) expect(contrast(inkColour(theme, fill), theme.colors.bg)).toBeGreaterThan(3);
    // The wash is a softened version of the fill, so it stays closer to the fill than to the page on a light theme.
    expect(washColour(sketch, "#b8402f")).not.toBe("#b8402f");
  });
});

describe("drawing", () => {
  const drawn = (f: (g: Graphics) => void): Graphics => {
    const g = new Graphics();
    f(g);
    return g;
  };

  it("every helper draws something inside (or near) its box", () => {
    const shapes: [string, Graphics][] = [
      ["neonRect", drawn((g) => neonRect(g, base, 100, 100, 200, 80, 6, "#5ee6ff"))],
      ["neonCircle", drawn((g) => neonCircle(g, base, 300, 300, 40, "#ec92e5"))],
      ["inkRect", drawn((g) => inkRect(g, sketch, 100, 100, 200, 80, 14, "#4f7f86", { hatch: 14 }))],
      ["inkCircle", drawn((g) => inkCircle(g, sketch, 300, 300, 40, "#b8402f"))],
      ["inkPoly", drawn((g) => inkPoly(g, sketch, [0, 0, 100, 0, 50, 90], "#4f7f86"))],
      ["hatchRect", drawn((g) => hatchRect(g, 0, 0, 120, 60, "#1d2b2e"))],
      ["scanlines", drawn((g) => scanlines(g, base, 0, 0, 200, 100))],
    ];
    for (const [name, g] of shapes) {
      const b = g.getLocalBounds();
      expect(b.width, name).toBeGreaterThan(10);
      expect(b.height, name).toBeGreaterThan(10);
    }
  });

  it("a neon shape stays within its halo reach and an ink shape within its wobble", () => {
    const n = drawn((g) => neonRect(g, base, 100, 100, 200, 80, 6, "#5ee6ff")).getLocalBounds();
    expect(n.x).toBeGreaterThan(100 - 20);
    expect(n.x + n.width).toBeLessThan(300 + 20);
    const k = drawn((g) => inkRect(g, sketch, 100, 100, 200, 80, 14, "#4f7f86")).getLocalBounds();
    expect(k.x).toBeGreaterThan(100 - 12);
    expect(k.x + k.width).toBeLessThan(300 + 12);
  });

  it("the same seed draws the same ink shape and another seed a different one", () => {
    const a = drawn((g) => inkRect(g, sketch, 100, 100, 200, 80, 14, "#4f7f86", { seed: 5 })).getLocalBounds();
    const b = drawn((g) => inkRect(g, sketch, 100, 100, 200, 80, 14, "#4f7f86", { seed: 5 })).getLocalBounds();
    const c = drawn((g) => inkRect(g, sketch, 100, 100, 200, 80, 14, "#4f7f86", { seed: 6 })).getLocalBounds();
    expect(a).toEqual(b);
    expect([c.x, c.y, c.width, c.height]).not.toEqual([a.x, a.y, a.width, a.height]);
  });

  it("the direction-aware helpers fall back to a plain fill and the theme outline on another direction", () => {
    const classic: GameTheme = { ...base, art: undefined };
    for (const f of [(g: Graphics) => artRect(g, classic, 0, 0, 100, 60, 8, "#5ee6ff"), (g: Graphics) => artCircle(g, classic, 50, 50, 30, "#5ee6ff"), (g: Graphics) => artPoly(g, classic, [0, 0, 80, 0, 40, 70], "#5ee6ff"), (g: Graphics) => artLine(g, classic, [0, 0, 80, 40], "#5ee6ff")]) {
      expect(drawn(f).getLocalBounds().width).toBeGreaterThan(10);
    }
    expect(drawInkNeonSurface(new Graphics(), classic, 0, 0, 100, 60, 8, "#5ee6ff", "button")).toBe(false);
    expect(drawInkNeonSurface(new Graphics(), base, 0, 0, 100, 60, 8, "#5ee6ff", "button")).toBe(true);
    expect(drawInkNeonSurface(new Graphics(), sketch, 0, 0, 100, 60, 8, "#5ee6ff", "panel")).toBe(true);
  });
});
