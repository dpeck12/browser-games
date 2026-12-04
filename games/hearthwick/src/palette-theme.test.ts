import { describe, expect, it } from "vitest";
import { PALETTE, colourDistance, contrast, luminance, theme } from "./palette-theme";

/** Vienot, Brettel and Mollon (1999) matrices on linear RGB: how a protanope and a deuteranope see a colour. */
const SIM = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
} as const;
const toLinear = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
function simulate(hex: string, kind: keyof typeof SIM): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(toLinear);
  const out = SIM[kind].map((row) => fromLinear(row.reduce((sum, k, i) => sum + k * (lin[i] ?? 0), 0)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

describe("contrast helpers", () => {
  it("knows black on white is 21 and a colour on itself is 1", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#336699", "#336699")).toBeCloseTo(1, 5);
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
  });
  it("is symmetric", () => {
    expect(contrast("#ffc43d", "#1a1450")).toBeCloseTo(contrast("#1a1450", "#ffc43d"), 10);
  });
});

describe("Hearthwick palette", () => {
  const T = theme.colors;
  it("is a dark theme, not the generated pale one", () => {
    expect(theme.mode).toBe("dark");
    expect(luminance(T.bg)).toBeLessThan(0.05);
  });
  it("keeps text readable (4.5 to 1) on the backdrop, panels and board", () => {
    for (const bg of [T.bg, T.surface, PALETTE.plate, PALETTE.cellA, PALETTE.cellB]) {
      expect(contrast(T.text, bg), `text on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(T.accent, bg), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(T.textMuted, T.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(T.textMuted, T.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("keeps button labels readable", () => {
    // Primary labels are large (button scale 40, bold): 3 to 1 is the WCAG bar, we hold 4.5 anyway.
    expect(contrast(T.onPrimary, T.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(T.text, T.secondary)).toBeGreaterThanOrEqual(4.5);
  });
  it("shows every tile colour on both board cells at 3 to 1", () => {
    for (const c of PALETTE.tiles) for (const cell of [PALETTE.cellA, PALETTE.cellB]) expect(contrast(c, cell), `${c} on ${cell}`).toBeGreaterThanOrEqual(3);
  });
  it("keeps the six tile colours apart (shapes still carry the meaning for colour-blind players)", () => {
    for (let i = 0; i < PALETTE.tiles.length; i++) for (let j = i + 1; j < PALETTE.tiles.length; j++) expect(colourDistance(PALETTE.tiles[i]!, PALETTE.tiles[j]!), `${i} v ${j}`).toBeGreaterThanOrEqual(110);
  });
  it("keeps the tiles apart for a protanope and a deuteranope too (a rough check; the silhouettes are the real guarantee)", () => {
    for (const kind of ["protanopia", "deuteranopia"] as const) {
      const seen = PALETTE.tiles.map((c) => simulate(c, kind));
      for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) expect(colourDistance(seen[i] ?? "#000000", seen[j] ?? "#000000"), `${kind} ${i} v ${j}`).toBeGreaterThanOrEqual(45);
    }
  });
  it("has six tile colours, as many as tile kinds", () => {
    expect(PALETTE.tiles).toHaveLength(6);
  });
});
