import { describe, expect, it } from "vitest";
import { Button, materialOf, mix, outlineColour, withAlpha, type GameTheme } from "./theme";

const theme: GameTheme = {
  name: "Test",
  mode: "dark",
  colors: { bg: "#101010", surface: "#202020", overlay: "#050505", text: "#f0f0f0", textMuted: "#b0b0b0", primary: "#f4a437", onPrimary: "#101010", secondary: "#334477", accent: "#95dcff", positive: "#6ed274", danger: "#ff645f", ink: "#050505" },
  materials: { wood: "#a36c43" },
  entities: ["#111111", "#222222", "#333333", "#444444"],
  font: { display: "Oswald", body: "Nunito", displayWeight: 700, bodyWeight: 600, titleCase: "none", tracking: 0, files: [] },
  shape: { radius: 16, panel: 18, outline: 4, lip: 6, shadow: 4, object: 0.2, buttonHeight: 88 },
  scale: { title: 88, heading: 52, button: 40, body: 32, caption: 31, legal: 31 },
};

describe("pixi-free theme helpers (#138)", () => {
  it("theme-helpers.ts does not import pixi", () => {
    const files = import.meta.glob("./theme-helpers.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const text = Object.values(files)[0]!;
    expect(text).not.toMatch(/from\s+["']pixi/);
  });

  it("mixes two colours", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#102030", "#ffffff", 0)).toBe("#102030");
    expect(mix("#102030", "#ffffff", 9)).toBe("#ffffff");
  });

  it("makes a css rgba string", () => {
    expect(withAlpha("#ff8000", 0.5)).toBe("rgba(255, 128, 0, 0.5)");
  });

  it("looks a material up by name and fails loudly on a typo", () => {
    expect(materialOf(theme, "wood")).toBe("#a36c43");
    expect(() => materialOf(theme, "woood")).toThrow(/no material "woood"/);
  });
});

describe("Button extras (#138)", () => {
  it("exposes its tap target as a read-only copy", () => {
    const b = new Button(theme, "Play", "primary", 300);
    b.place(500, 300);
    expect(b.bounds).toEqual({ x: 350, y: 256, w: 300, h: 88 });
    b.bounds.x = 0;
    expect(b.bounds.x).toBe(350);
  });

  it("switches kind and redraws without changing its place", () => {
    const b = new Button(theme, "Rush", "secondary", 300);
    b.place(500, 300);
    b.setKind("primary");
    expect(b.bounds.x).toBe(350);
    expect(b.contains({ x: 500, y: 300 })).toBe(true);
  });

  it("sets the label size but never below the readable minimum", () => {
    const b = new Button(theme, "Go");
    b.setFontSize(20);
    expect((b.root.children.at(-1) as unknown as { style: { fontSize: number } }).style.fontSize).toBe(31);
    b.setFontSize(36);
    expect((b.root.children.at(-1) as unknown as { style: { fontSize: number } }).style.fontSize).toBe(36);
  });

  it("changes width and keeps the centre; the icon moves the label right so they cannot collide", () => {
    const b = new Button(theme, "Double it", "primary", 300);
    b.place(500, 300);
    b.setWidth(400);
    expect(b.bounds).toEqual({ x: 300, y: 256, w: 400, h: 88 });
    const label = b.root.children.at(-1)!;
    expect(label.x).toBe(500);
    b.setVideoIcon(true);
    expect(label.x).toBe(522);
    b.setVideoIcon(false);
    expect(label.x).toBe(500);
  });
});

describe("outlineColour (#137)", () => {
  it("is a dark outline on a light theme and a rim light on a dark one", () => {
    expect(outlineColour({ ...theme, mode: "light" }, "#c04040")).toBe("#602020");
    const rim = outlineColour(theme, "#404040");
    expect(parseInt(rim.slice(1, 3), 16)).toBeGreaterThan(0x40);
    expect(rim).toBe(mix("#404040", theme.colors.text, 0.4));
  });
});

