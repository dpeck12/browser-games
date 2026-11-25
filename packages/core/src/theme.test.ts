import { describe, expect, it } from "vitest";
import { Button, bodyFamily, darken, displayFamily, displayStyle, loadThemeFonts, objectRadius, themeCase, type GameTheme } from "./theme";

const theme: GameTheme = {
  name: "Test",
  mode: "dark",
  colors: {
    bg: "#101010", surface: "#202020", overlay: "#050505", text: "#f0f0f0", textMuted: "#b0b0b0", primary: "#f4a437", onPrimary: "#101010",
    secondary: "#334477", accent: "#95dcff", positive: "#6ed274", danger: "#ff645f", ink: "#050505",
  },
  materials: { wood: "#a36c43" },
  entities: ["#111111", "#222222", "#333333", "#444444"],
  font: { display: "Oswald", body: "Nunito", displayWeight: 700, bodyWeight: 600, titleCase: "upper", tracking: 0.03, files: [] },
  shape: { radius: 16, panel: 18, outline: 4, lip: 6, shadow: 4, object: 0.2, buttonHeight: 88 },
  scale: { title: 88, heading: 52, button: 40, body: 30, caption: 24, legal: 20 },
};

describe("theme helpers", () => {
  it("applies the title case rule", () => {
    expect(themeCase(theme, "Play now")).toBe("PLAY NOW");
    expect(themeCase({ ...theme, font: { ...theme.font, titleCase: "none" } }, "Play now")).toBe("Play now");
  });

  it("puts the system font after the themed font", () => {
    expect(displayFamily(theme)).toMatch(/^Oswald, system-ui/);
    expect(bodyFamily(theme)).toMatch(/^Nunito, system-ui/);
  });

  it("builds a display style with letter spacing from the size", () => {
    const s = displayStyle(theme, 100);
    expect(s.fontSize).toBe(100);
    expect(s.letterSpacing).toBe(3);
    expect(s.fontWeight).toBe("700");
    expect(s.fill).toBe("#f0f0f0");
  });

  it("darkens a colour toward black", () => {
    expect(darken("#ffffff", 0.5)).toBe("#808080");
    expect(darken("#102030", 0)).toBe("#102030");
    expect(darken("#102030", 1)).toBe("#000000");
  });

  it("rounds objects by their shorter side", () => {
    expect(objectRadius(theme, 100, 50)).toBe(10);
    expect(objectRadius({ ...theme, shape: { ...theme.shape, object: 0 } }, 100, 50)).toBe(0);
  });

  it("loading fonts with no files, or without a browser, resolves at once", async () => {
    await expect(loadThemeFonts(theme)).resolves.toBeUndefined();
  });
});

describe("Button", () => {
  it("is never shorter than the tap-target minimum", () => {
    const b = new Button(theme, "Play", "primary", 300, 60);
    b.place(500, 300);
    // 88 tall, centred on y = 300: edges at 256 and 344.
    expect(b.contains({ x: 500, y: 258 })).toBe(true);
    expect(b.contains({ x: 500, y: 346 })).toBe(false);
  });

  it("hit-tests in design coordinates and ignores taps when disabled", () => {
    const b = new Button(theme, "Play");
    b.place(640, 360);
    expect(b.contains({ x: 640, y: 360 })).toBe(true);
    expect(b.contains({ x: 100, y: 100 })).toBe(false);
    b.setEnabled(false);
    expect(b.contains({ x: 640, y: 360 })).toBe(false);
    b.setEnabled(true);
    expect(b.contains({ x: 640, y: 360 })).toBe(true);
  });

  it("is labelled so display tests can find it", () => {
    expect(new Button(theme, "Play").root.label).toBe("button");
  });
});
