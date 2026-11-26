import { describe, expect, it } from "vitest";
import { EndPanel, ITCH_OWNER, goalFraction, itchLinks } from "./end-panel";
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

describe("goalFraction", () => {
  it("is have over need, clamped to 0..1", () => {
    expect(goalFraction(50, 200)).toBe(0.25);
    expect(goalFraction(500, 200)).toBe(1);
    expect(goalFraction(-5, 200)).toBe(0);
  });
  it("never returns NaN: a zero or missing need counts as done", () => {
    expect(goalFraction(0, 0)).toBe(1);
    expect(goalFraction(3, -1)).toBe(1);
    expect(goalFraction(Number.NaN, 10)).toBe(0);
    expect(goalFraction(5, Number.NaN)).toBe(1);
  });
});

describe("itchLinks", () => {
  it("points at the game's own page for rating and at the account for more games", () => {
    const [rate, more] = itchLinks("ring-keep");
    expect(rate!.url).toBe(`https://${ITCH_OWNER}.itch.io/ring-keep/rate?source=game`);
    expect(more!.url).toBe(`https://${ITCH_OWNER}.itch.io/`);
  });
});

describe("EndPanel", () => {
  it("is hidden until it has a goal or links", () => {
    const p = new EndPanel(theme);
    expect(p.visible).toBe(false);
    p.show(null);
    expect(p.visible).toBe(false);
    p.show({ label: "Next: Comet", fraction: 0.4 });
    expect(p.visible).toBe(true);
    p.hide();
    expect(p.visible).toBe(false);
  });

  it("lays out goal then links top to bottom and returns the bottom edge", () => {
    const p = new EndPanel(theme);
    p.show({ label: "Next: Comet", fraction: 0.4 }, itchLinks("ringhop"));
    const bottom = p.place(640, 300);
    expect(bottom).toBeGreaterThan(300 + 22 + 88);
    const goalOnly = new EndPanel(theme);
    goalOnly.show({ label: "x", fraction: 1 });
    expect(goalOnly.place(640, 300)).toBeLessThan(bottom);
  });

  it("finds the link under a point, with 88 px tap targets side by side", () => {
    const p = new EndPanel(theme);
    p.show(null, itchLinks("ringhop"));
    const bottom = p.place(640, 400);
    const y = bottom - 44;
    expect(p.linkAt({ x: 640 - 150, y })?.label).toBe("Rate this game");
    expect(p.linkAt({ x: 640 + 150, y })?.label).toBe("More games");
    expect(p.linkAt({ x: 640, y })).toBeNull();
    expect(p.linkAt({ x: 640 - 150, y: bottom + 10 })).toBeNull();
  });

  it("places the goal and the links separately, and stacks links in a column", () => {
    const p = new EndPanel(theme);
    p.show({ label: "x", fraction: 0.5 }, itchLinks("ringhop"));
    expect(p.placeGoal(300, 100)).toBeGreaterThan(100);
    const bottom = p.placeLinks(1000, 200, "column");
    expect(bottom).toBe(200 + 88 * 2 + 24);
    expect(p.linkAt({ x: 1000, y: 200 + 44 })?.label).toBe("Rate this game");
    expect(p.linkAt({ x: 1000, y: 200 + 88 + 24 + 44 })?.label).toBe("More games");
    const noGoal = new EndPanel(theme);
    noGoal.show(null);
    expect(noGoal.placeGoal(300, 100)).toBe(100);
    expect(noGoal.placeLinks(300, 100)).toBe(100);
  });

  it("no links means nothing to tap, and a hidden panel ignores taps", () => {
    const p = new EndPanel(theme);
    p.show({ label: "x", fraction: 0.5 });
    p.place(640, 300);
    expect(p.linkAt({ x: 640, y: 320 })).toBeNull();
    p.show(null, itchLinks("ringhop"));
    const bottom = p.place(640, 300);
    p.hide();
    expect(p.linkAt({ x: 640 - 150, y: bottom - 44 })).toBeNull();
  });

  it("clamps an out-of-range fraction", () => {
    const p = new EndPanel(theme);
    p.show({ label: "x", fraction: 7 });
    expect(() => p.place(640, 300)).not.toThrow();
  });
});
