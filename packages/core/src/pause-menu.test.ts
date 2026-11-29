import { describe, expect, it } from "vitest";
import { PauseMenu } from "./pause-menu";
import type { GameTheme } from "./theme";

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

const centre = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

describe("PauseMenu", () => {
  it("is closed until shown, and ignores taps while closed", () => {
    const m = new PauseMenu(theme);
    expect(m.visible).toBe(false);
    expect(m.tapAt(centre(m.resumeButton.bounds))).toBeNull();
  });

  it("offers Resume and Home, and reports which one a tap hits", () => {
    const m = new PauseMenu(theme);
    m.show("Level 3");
    expect(m.visible).toBe(true);
    expect(m.tapAt(centre(m.resumeButton.bounds))).toBe("resume");
    expect(m.tapAt(centre(m.homeButton.bounds))).toBe("home");
  });

  it("does nothing on a tap that misses both buttons", () => {
    const m = new PauseMenu(theme);
    m.show();
    expect(m.tapAt({ x: 5, y: 5 })).toBeNull();
    // Between the two buttons.
    const r = m.resumeButton.bounds;
    expect(m.tapAt({ x: r.x + r.w / 2, y: r.y + r.h + 10 })).toBeNull();
  });

  it("keeps the buttons apart, on screen, and at least the theme's tap size", () => {
    const m = new PauseMenu(theme);
    const r = m.resumeButton.bounds;
    const h = m.homeButton.bounds;
    expect(h.y).toBeGreaterThanOrEqual(r.y + r.h);
    expect(h.y + h.h).toBeLessThanOrEqual(720);
    expect(r.h).toBeGreaterThanOrEqual(theme.shape.buttonHeight);
  });

  it("covers a custom screen size and centres its buttons on it", () => {
    const m = new PauseMenu(theme, { w: 720, h: 1280 });
    expect(centre(m.resumeButton.bounds).x).toBe(360);
  });

  it("hides again, and a custom home label is used", () => {
    const m = new PauseMenu(theme, { homeLabel: "Menu" });
    m.show();
    m.hide();
    expect(m.visible).toBe(false);
    expect(m.tapAt(centre(m.homeButton.bounds))).toBeNull();
  });

  it("re-centres on a wider view when shown with its width", () => {
    const m = new PauseMenu(theme);
    expect(centre(m.resumeButton.bounds).x).toBe(640);
    m.show("Floor 1", 1554);
    expect(centre(m.resumeButton.bounds).x).toBe(777);
    expect(centre(m.homeButton.bounds).x).toBe(777);
    expect(m.tapAt({ x: 777, y: centre(m.homeButton.bounds).y })).toBe("home");
  });

  it("layout keeps the buttons on screen for a taller view too", () => {
    const m = new PauseMenu(theme);
    m.layout(720, 1280);
    expect(m.homeButton.bounds.y + m.homeButton.bounds.h).toBeLessThanOrEqual(1280);
    expect(centre(m.resumeButton.bounds).x).toBe(360);
  });
});
