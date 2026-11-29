import { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { drawPixelScenery, drawToyScenery, snapRect, steppedDiamondRows, steppedDiscRows } from "./art-draw";
import { snapTo, type GameTheme } from "./theme-helpers";

const base = {
  name: "t",
  mode: "dark",
  colors: {},
  materials: {},
  entities: ["#000000", "#000000", "#000000", "#000000"],
  font: { display: "x", body: "y", displayWeight: 400, bodyWeight: 400, titleCase: "none", tracking: 0, files: [] },
  shape: { radius: 0, panel: 0, outline: 4, lip: 4, shadow: 4, object: 0, buttonHeight: 88 },
  scale: { title: 64, heading: 40, button: 32, body: 32, caption: 31, legal: 31 },
} as unknown as GameTheme;
const pixel: GameTheme = { ...base, art: { id: "pixel", pixelGrid: 4, texture: "none", lighting: "flat", wobble: 0 } };

describe("snapTo", () => {
  it("rounds to the 4-unit grid on a pixel theme and leaves other themes alone", () => {
    expect(snapTo(pixel, 13)).toBe(12);
    expect(snapTo(pixel, 14)).toBe(16);
    expect(snapTo(base, 13.3)).toBe(13.3);
  });
});

describe("snapRect", () => {
  it("covers the requested rect with every edge on the grid", () => {
    const r = snapRect(pixel, 5, 7, 30, 21);
    for (const v of [r.x, r.y, r.w, r.h]) expect(v % 4).toBe(0);
    expect(r.x).toBeLessThanOrEqual(5);
    expect(r.y).toBeLessThanOrEqual(7);
    expect(r.x + r.w).toBeGreaterThanOrEqual(35);
    expect(r.y + r.h).toBeGreaterThanOrEqual(28);
  });
});

describe("stepped shapes", () => {
  it("a disc is made of grid-aligned rows, widest in the middle and symmetric top to bottom", () => {
    const rows = steppedDiscRows(100, 100, 32, 4);
    expect(rows.length).toBeGreaterThan(8);
    for (const [x, y, w, h] of rows) for (const v of [x, y, w, h]) expect(v % 4).toBe(0);
    const widths = rows.map((r) => r[2]);
    expect(Math.max(...widths)).toBe(widths[Math.floor(widths.length / 2)] ?? widths[0]);
    expect(widths).toEqual([...widths].reverse());
  });
  it("a diamond narrows to the top and bottom", () => {
    const rows = steppedDiamondRows(100, 100, 24, 4);
    for (const [x, y, w, h] of rows) for (const v of [x, y, w, h]) expect(v % 4).toBe(0);
    expect((rows[0] as number[])[2]).toBeLessThan((rows[Math.floor(rows.length / 2)] as number[])[2] as number);
  });
});

describe("scenery", () => {
  const toy: GameTheme = { ...base, mode: "light", colors: { bg: "#ffe9a8", surface: "#f0d890", text: "#2a2438" } as GameTheme["colors"], entities: ["#d63f4c", "#2f8f83", "#d63f4c", "#2f8f83"] };
  const lit = { ...pixel, colors: { bg: "#001017", surface: "#01212c", text: "#e8f4f9" } as GameTheme["colors"] };

  it("pixel and toy scenery are mirrored about the design centre, so both screen edges match at any view width", () => {
    for (const draw of [() => drawPixelScenery(new Graphics(), lit, -640, 1920, 720, 420, 7), () => drawToyScenery(new Graphics(), toy, -300, 1580, 720, 420, 7)]) {
      const b = draw().getLocalBounds();
      expect(b.minX + b.maxX).toBeCloseTo(1280, 3);
    }
  });
});
