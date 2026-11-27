import { Container, Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { Backdrop, BACKDROP_SETTINGS, backdropLayers, backdropShapeCount } from "./backdrop";
import { drawGlow, drawHighlight, drawLitCircle, drawLitRect, drawShadow, drawVignette, moodGradient } from "./depth";
import { Lives, ProgressBar, ScorePill, Toast, drawIcon, ICON_NAMES } from "./hud";
import { Particles, Tweens } from "./juice";
import { ScreenTransition, materialBurst, pressTween, scorePop, squashScale } from "./motion";
import { Rng } from "./rng";
import type { GameTheme } from "./theme";
import { MATERIAL_BURSTS, MOODS, SAFE, SPACE, depthOf, depthShapeCost, endLayout, motionOf, moodOf, playLayout, rectsOverlap, titleLayout, type Mood } from "./tokens";

const FONT_OF: Record<Mood, string> = { calm: "Quicksand", tense: "Barlow Condensed", playful: "Fredoka", cosy: "Baloo 2", eerie: "Cinzel", heroic: "Oswald", mechanical: "Chakra Petch" };

function themeFor(mood: Mood, mode: "dark" | "light" = "dark"): GameTheme {
  return {
    name: mood,
    mode,
    colors: { bg: mode === "dark" ? "#14101c" : "#f2efe6", surface: mode === "dark" ? "#241c34" : "#fffdf6", overlay: "#050505", text: mode === "dark" ? "#f4eefa" : "#1d1a24", textMuted: "#a8a0b4", primary: "#f4a437", onPrimary: "#101010", secondary: "#334477", accent: "#95dcff", positive: "#6ed274", danger: "#ff645f", ink: "#050505" },
    materials: { wood: "#a36c43", stone: "#8a8f99", metal: "#9ba5b8", water: "#4f8fd0", grass: "#6fa04a", sand: "#c99b64", fire: "#e8674a", ice: "#80abc5", gold: "#d99a1c", brick: "#b5614f", slime: "#8fa11d", crystal: "#a07fd0", glow: "#2cc4d8", rust: "#b8664a", bone: "#c4b9a0", cloud: "#cfd6df" },
    entities: ["#a36c43", "#8a8f99", "#4f8fd0", "#d99a1c"],
    font: { display: FONT_OF[mood], body: "Nunito", displayWeight: 700, bodyWeight: 600, titleCase: "none", tracking: 0, files: [] },
    shape: { radius: 16, panel: 18, outline: 4, lip: 6, shadow: 4, object: 0.2, buttonHeight: 88 },
    scale: { title: 88, heading: 52, button: 40, body: 32, caption: 31, legal: 31 },
  };
}

describe("mood tokens (#216, #220)", () => {
  it("works out each mood from its display font, and falls back to calm", () => {
    for (const m of MOODS) expect(moodOf(themeFor(m))).toBe(m);
    expect(moodOf({ ...themeFor("calm"), font: { ...themeFor("calm").font, display: "Comic Sans" } })).toBe("calm");
  });

  it("gives every mood depth and motion inside the budget", () => {
    for (const m of MOODS) {
      const t = themeFor(m);
      expect(depthShapeCost(depthOf(t)), m).toBeLessThanOrEqual(8);
      const mo = motionOf(t);
      expect(mo.fast).toBeLessThan(mo.base);
      expect(mo.base).toBeLessThan(mo.slow);
      expect(mo.press).toBeLessThan(1);
    }
  });

  it("makes moods feel different: eerie glows with no shadow, playful has hard shadow and the biggest squash", () => {
    expect(depthOf(themeFor("eerie")).glow.rings).toBeGreaterThan(0);
    expect(depthOf(themeFor("eerie")).shadow.kind).toBe("none");
    expect(depthOf(themeFor("playful")).shadow.kind).toBe("hard");
    const squashes = MOODS.map((m) => motionOf(themeFor(m)).squash);
    expect(motionOf(themeFor("playful")).squash).toBe(Math.max(...squashes));
    expect(motionOf(themeFor("mechanical")).squash).toBe(0);
  });
});

describe("depth helpers (#216)", () => {
  it("draw shapes for the mood", () => {
    const eerie = themeFor("eerie");
    const calm = themeFor("calm");
    expect(() => {
      const g = new Graphics();
      drawGlow(g, eerie, 100, 100, 30, "#ffcc00");
      drawHighlight(g, calm, 0, 0, 100, 60, 12);
      drawShadow(g, calm, 0, 0, 100, 60, 12);
      drawVignette(g, eerie, 1280, 720);
      drawLitRect(g, eerie, 10, 10, 120, 80, "#a07fd0");
      drawLitCircle(g, calm, 200, 200, 40, "#a07fd0");
      moodGradient(eerie, eerie.colors.bg);
    }).not.toThrow();
  });

  it("draw nothing where the mood has no such effect", () => {
    const g = new Graphics();
    drawHighlight(g, themeFor("tense"), 0, 0, 100, 60, 12);
    drawGlow(g, themeFor("tense"), 0, 0, 10, "#ffffff");
    drawVignette(g, themeFor("calm"), 1280, 720);
    drawShadow(g, themeFor("eerie"), 0, 0, 100, 60, 12);
    expect(g.context.instructions.length).toBe(0);
  });
});

describe("shared backdrops (#218)", () => {
  it("generates the same picture for the same seed and a different one for another", () => {
    const t = themeFor("eerie");
    const a = backdropLayers(t, "ruins", new Rng(7));
    const b = backdropLayers(t, "ruins", new Rng(7));
    const c = backdropLayers(t, "ruins", new Rng(8));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it("builds every setting in both modes inside a shape budget, and keeps scenery inside the layer period", () => {
    for (const setting of BACKDROP_SETTINGS) {
      for (const mode of ["dark", "light"] as const) {
        const layers = backdropLayers(themeFor("calm", mode), setting, new Rng(3));
        expect(layers.length, setting).toBeGreaterThanOrEqual(2);
        expect(backdropShapeCount(layers), `${setting} ${mode}`).toBeLessThan(600);
        for (const l of layers) {
          expect(l.depth).toBeGreaterThan(0);
          expect(l.depth).toBeLessThan(1);
          for (const s of l.shapes) {
            if (s.kind === "rect") {
              expect(s.x).toBeGreaterThanOrEqual(-0.001);
              expect(s.x + s.w).toBeLessThanOrEqual(l.period + 0.001);
            }
          }
        }
      }
    }
  });

  it("follows the roof rule: gable height 0.45 to 0.6 of the width, overhanging 8% each side", () => {
    const layers = backdropLayers(themeFor("eerie"), "ruins", new Rng(11));
    const town = layers.find((l) => l.name === "mid")!;
    const roofs = town.shapes.filter((s) => s.kind === "poly" && s.points.length === 6);
    expect(roofs.length).toBeGreaterThan(2);
    for (const r of roofs) {
      if (r.kind !== "poly") continue;
      const [x0, y0, xm, ym, x1] = r.points as [number, number, number, number, number];
      const wall = (x1 - x0) / 1.16;
      expect(((x1 - x0) - wall) / 2 / wall).toBeCloseTo(0.08, 2);
      expect((y0 - ym) / wall).toBeGreaterThanOrEqual(0.449);
      expect((y0 - ym) / wall).toBeLessThanOrEqual(0.601);
      expect(xm).toBeCloseTo((x0 + x1) / 2, 3);
    }
  });

  it("keeps scenery low-contrast: no layer colour is as far from the background as the text colour is", () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    };
    for (const mode of ["dark", "light"] as const) {
      const t = themeFor("eerie", mode);
      for (const setting of BACKDROP_SETTINGS) {
        for (const l of backdropLayers(t, setting, new Rng(5))) {
          for (const s of l.shapes) {
            if (s.alpha !== undefined) continue; // stars and the moon are meant to be light points
            expect(Math.abs(lum(s.color) - lum(t.colors.bg)), `${setting} ${mode} ${l.name}`).toBeLessThan(Math.abs(lum(t.colors.text) - lum(t.colors.bg)) * 0.75);
          }
        }
      }
    }
  });

  it("renders into a container and scrolls with parallax, far slower than near", () => {
    const b = new Backdrop(themeFor("eerie"), "ruins", 1);
    expect(b.root.children.length).toBeGreaterThanOrEqual(5);
    b.scroll(1000);
    const nodes = b.root.children.slice(1, 1 + b.layers.length);
    expect(Math.abs(nodes[0]!.x)).toBeLessThan(Math.abs(nodes[nodes.length - 1]!.x));
    b.scroll(-50);
    for (const c of nodes) expect(c.x).toBeLessThanOrEqual(0);
  });
});

describe("motion language (#220)", () => {
  it("squashes by the mood amount and not at all when rigid", () => {
    expect(squashScale(themeFor("mechanical"), 1)).toEqual({ sx: 1, sy: 1 });
    const p = squashScale(themeFor("playful"), 1);
    expect(p.sy).toBeLessThan(1);
    expect(p.sx).toBeGreaterThan(1);
  });

  it("presses a button down and back, and pops a score back to 1", () => {
    const tweens = new Tweens();
    const c = new Container();
    pressTween(tweens, themeFor("playful"), c);
    tweens.update(0.07);
    expect(c.scale.x).toBeLessThan(1);
    tweens.update(1);
    expect(c.scale.x).toBe(1);
    scorePop(tweens, themeFor("playful"), c);
    tweens.update(0.05);
    expect(c.scale.x).toBeGreaterThan(1);
    tweens.update(1);
    expect(c.scale.x).toBe(1);
  });

  it("bursts by material in the theme's colour, and fails loudly on a missing material", () => {
    const p = new Particles(100);
    materialBurst(p, themeFor("playful"), "wood", 100, 100);
    expect(p.count).toBe(MATERIAL_BURSTS.wood.count);
    materialBurst(p, themeFor("playful"), "water", 100, 100, -Math.PI / 2, 0.5);
    expect(p.count).toBe(MATERIAL_BURSTS.wood.count + Math.round(MATERIAL_BURSTS.water.count * 0.5));
    const t = themeFor("playful");
    delete (t.materials as Record<string, string>).slime;
    expect(() => materialBurst(p, t, "slime", 0, 0)).toThrow(/no material "slime"/);
  });

  it("transitions in every style: covers, calls back once at the midpoint, then clears", () => {
    for (const kind of ["fade", "slide", "wipe", "iris"] as const) {
      const tr = new ScreenTransition(themeFor("calm"));
      let calls = 0;
      tr.start(() => calls++, kind);
      expect(tr.active).toBe(true);
      for (let i = 0; i < 200 && tr.active; i++) tr.update(0.02);
      expect(calls, kind).toBe(1);
      expect(tr.active).toBe(false);
      expect(tr.root.visible).toBe(false);
    }
  });
});

describe("HUD and icon kit (#222)", () => {
  it("draws every icon", () => {
    for (const name of ICON_NAMES) {
      const g = new Graphics();
      drawIcon(g, name, 50, 50, 48, "#ffffff");
      expect(g.context.instructions.length, name).toBeGreaterThan(0);
    }
  });

  it("score pill shows the number and pops when it rises", () => {
    const pill = new ScorePill(themeFor("playful"), "star", 240, "Score");
    pill.setValue(10);
    expect(pill.text).toBe("10");
    pill.update(0.05);
    pill.setValue(25);
    pill.update(0.05);
    expect(pill.text).toBe("25");
  });

  it("lives clamp, progress clamps and ignores NaN, toast shows then hides", () => {
    const lives = new Lives(themeFor("cosy"), 3);
    lives.set(9);
    expect(lives.value).toBe(3);
    lives.set(-1);
    expect(lives.value).toBe(0);
    const bar = new ProgressBar(themeFor("cosy"));
    bar.set(2);
    expect(bar.value).toBe(1);
    bar.set(Number.NaN);
    expect(bar.value).toBe(0);
    const toast = new Toast(themeFor("cosy"));
    toast.place(640, 120);
    toast.show("New best!", 1);
    expect(toast.visible).toBe(true);
    toast.update(0.5);
    expect(toast.visible).toBe(true);
    toast.update(0.6);
    expect(toast.visible).toBe(false);
  });
});

describe("layout tokens (#223)", () => {
  it("uses only the spacing scale", () => {
    expect(Object.values(SPACE)).toEqual([8, 16, 24, 32, 48, 64, 96]);
  });

  it("keeps the title screen inside the field with full-size buttons that do not overlap", () => {
    for (const m of MOODS) {
      const l = titleLayout(themeFor(m));
      for (const r of Object.values(l)) {
        expect(r.x).toBeGreaterThanOrEqual(SAFE.edge - 1);
        expect(r.x + r.w).toBeLessThanOrEqual(1280 - SAFE.edge + 1);
        expect(r.y + r.h).toBeLessThanOrEqual(720 - SAFE.edge + 1);
      }
      expect(l.play.h).toBeGreaterThanOrEqual(88);
      expect(rectsOverlap(l.play, l.secondary)).toBe(false);
      expect(rectsOverlap(l.title, l.play)).toBe(false);
    }
  });

  it("keeps HUD slots clear of the pause button and of each other, and the field under the band", () => {
    const l = playLayout();
    expect(rectsOverlap(l.hudLeft, l.hudCentre)).toBe(false);
    expect(rectsOverlap(l.hudCentre, l.hudRight)).toBe(false);
    expect(rectsOverlap(l.hudRight, l.pause)).toBe(false);
    expect(l.hudCentre.w).toBeGreaterThan(300);
    expect(l.field.y).toBeGreaterThanOrEqual(SAFE.hudTop.y + SAFE.hudTop.h);
    expect(l.pause.w).toBe(88);
  });

  it("fits an end panel with one to three buttons inside the field", () => {
    for (const n of [1, 2, 3]) {
      const l = endLayout(themeFor("heroic"), n);
      expect(l.buttons.length).toBe(n);
      expect(l.panel.y).toBeGreaterThanOrEqual(SAFE.edge);
      expect(l.panel.y + l.panel.h).toBeLessThanOrEqual(720 - SAFE.edge + 1);
      for (const b of l.buttons) {
        expect(b.y + b.h).toBeLessThanOrEqual(l.panel.y + l.panel.h);
        expect(b.h).toBeGreaterThanOrEqual(88);
      }
    }
  });
});
