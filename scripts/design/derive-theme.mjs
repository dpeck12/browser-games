import { ART_DIRECTIONS } from "../../packages/core/src/art-directions.ts";

// Draft theme derivation for docs/design-system.md (section 3 and 4).
// Usage: node scripts/design/derive-theme.mjs            -> prints example themes and checks
//        import { deriveTheme, contrast } from "./derive-theme.mjs"
// Colours are computed in OKLCH and written out as sRGB hex. No dependencies.

// ---- Seed table (the part to tune) -------------------------------------------------
// Hue angles are OKLCH degrees: red 25, orange 55, yellow 95, green 145, teal 190, cyan 215, blue 255, violet 300, pink 350.
// Each setting has a background hue (seed) and an action hue (used for the main button and the player).
// The action hue is chosen by hand to sit well against the seed, not computed, because a computed one gave
// off-theme results (a purple button on a farm game).
export const SETTINGS = {
  space: { seed: 270, action: 70 }, // night sky, stars, orbits: indigo with amber
  sea: { seed: 225, action: 40 }, // sea, harbour, rivers: deep blue with coral
  sky: { seed: 240, action: 90 }, // daytime sky, air, kites: blue with sun yellow
  forest: { seed: 150, action: 55 }, // forest, farm, garden: green with terracotta
  desert: { seed: 75, action: 235 }, // sand, canyon, dust: sand with sky blue
  fire: { seed: 35, action: 200 }, // forge, volcano, lava: ember with cyan
  ice: { seed: 215, action: 30 }, // snow, ice, frost: pale blue with warm red
  candy: { seed: 345, action: 190 }, // toys, sweets, party: pink with teal
  ruins: { seed: 295, action: 95 }, // castles, dusk, ghosts: violet with gold
  neon: { seed: 325, action: 195 }, // city at night, arcade: magenta with cyan
  workshop: { seed: 60, action: 250 }, // machines, building sites, scrapyards: tan with blue
  cosy: { seed: 50, action: 160 }, // kitchens, shops, bakeries: warm with green
  swamp: { seed: 140, action: 80 }, // bog, spooky wood: murky green with yellow
  abstract: null, // puzzle with no setting: both hues come from the mood table
};

// Mood sets the background: lightness (dark mode, light mode), chroma, and a hue nudge.
export const MOODS = {
  calm: { dark: 0.2, light: 0.93, chroma: 0.03, nudge: 0, abstract: { seed: 200, action: 20 } },
  tense: { dark: 0.16, light: 0.88, chroma: 0.05, nudge: 0, abstract: { seed: 20, action: 100 } },
  playful: { dark: 0.27, light: 0.9, chroma: 0.07, nudge: 0, abstract: { seed: 300, action: 130 } },
  cosy: { dark: 0.22, light: 0.92, chroma: 0.05, nudge: -10, abstract: { seed: 55, action: 175 } },
  eerie: { dark: 0.17, light: 0.85, chroma: 0.06, nudge: 8, abstract: { seed: 285, action: 120 } },
  heroic: { dark: 0.24, light: 0.9, chroma: 0.07, nudge: 0, abstract: { seed: 255, action: 60 } },
  mechanical: { dark: 0.19, light: 0.9, chroma: 0.02, nudge: 5, abstract: { seed: 245, action: 30 } },
};

// Energy sets how strong the action colours are.
export const ENERGY = {
  low: { chroma: 0.1 },
  medium: { chroma: 0.15 },
  high: { chroma: 0.2 },
};

// ---- Typography ----------------------------------------------------------------------
// One display font per mood (titles, buttons, HUD numbers) and one shared body font. All are OFL-1.1 (free to bundle),
// latin subset only, woff2. kb = measured size of that weight from @fontsource v5.3.0, 25 Nov 2026.
// Text outside the latin subset falls back to the system font, so non-English text is not supported by this set.
export const BODY_FONT = { family: "Nunito", weight: 600, kb: 16, package: "nunito" };
export const FONTS = {
  calm: { family: "Quicksand", weight: 700, kb: 14, package: "quicksand", titleCase: "none", tracking: 0 },
  tense: { family: "Barlow Condensed", weight: 700, kb: 21, package: "barlow-condensed", titleCase: "upper", tracking: 0.04 },
  playful: { family: "Fredoka", weight: 700, kb: 15, package: "fredoka", titleCase: "none", tracking: 0 },
  cosy: { family: "Baloo 2", weight: 700, kb: 18, package: "baloo-2", titleCase: "none", tracking: 0 },
  eerie: { family: "Cinzel", weight: 700, kb: 14, package: "cinzel", titleCase: "none", tracking: 0.03 },
  heroic: { family: "Oswald", weight: 700, kb: 12, package: "oswald", titleCase: "upper", tracking: 0.03 },
  mechanical: { family: "Chakra Petch", weight: 700, kb: 9, package: "chakra-petch", titleCase: "upper", tracking: 0.06 },
};
// Fonts of the art directions (docs/art-directions.md, #253). kb is measured from the @fontsource latin file.
export const ART_FONT_KB = { "chakra-petch": 9, "patrick-hand": 23.4, lora: 21.4, "press-start-2p": 12.2, nunito: 16, "baloo-2": 18, fredoka: 15, oswald: 12 };
// Title case and letter spacing per direction's display font.
export const ART_FONT_STYLE = {
  paper: { titleCase: "none", tracking: 0 },
  neon: { titleCase: "upper", tracking: 0.06 },
  sketch: { titleCase: "none", tracking: 0.01 },
  pixel: { titleCase: "upper", tracking: 0 },
  toy: { titleCase: "none", tracking: 0 },
  poster: { titleCase: "upper", tracking: 0.03 },
};
export const FONT_BUDGET_KB = 60; // display + body per game; the whole build budget is 1536 KB gzip

// Type scale per art direction. Press Start 2P is 1 em wide per glyph, so its title, heading and button sizes are smaller
// than the 88 / 52 / 40 of the other fonts; body and caption (Nunito) are unchanged.
export const ART_SCALE = { pixel: { title: 64, heading: 40, button: 32 } };

// Type scale in design units (the game canvas is 1280 x 720). Nothing the player must read goes below 31: that is 14 px on a
// 852 x 393 phone (scale about 0.47), the smallest size the display test measures (#27). The legal line is on the page, not the canvas.
export const TYPE_SCALE = { title: 88, heading: 52, button: 40, body: 32, caption: 31, legal: 31 };
export const MIN_TAP_TARGET = 88; // design units, from the project's tap-target rule

// ---- Shape language ------------------------------------------------------------------
// radius: button corner radius. panel: panel corner radius. outline: stroke width on text and objects (0 = none).
// lip: darker band along the bottom of a button (a toy-like edge). shadow: hard drop shadow offset in design units.
// object: corner rounding of game objects as a fraction of their shorter side (0 = square, 0.5 = pill or circle).
export const SHAPES = {
  calm: { radius: 44, panel: 36, outline: 0, lip: 0, shadow: 0, object: 0.4 },
  tense: { radius: 8, panel: 10, outline: 3, lip: 0, shadow: 6, object: 0.1 },
  playful: { radius: 28, panel: 32, outline: 5, lip: 8, shadow: 0, object: 0.3 },
  cosy: { radius: 24, panel: 30, outline: 0, lip: 6, shadow: 0, object: 0.35 },
  eerie: { radius: 12, panel: 14, outline: 2, lip: 0, shadow: 0, object: 0.15 },
  heroic: { radius: 16, panel: 18, outline: 4, lip: 6, shadow: 4, object: 0.2 },
  mechanical: { radius: 4, panel: 4, outline: 2, lip: 0, shadow: 0, object: 0.05 },
};

// ---- Materials: colours for the game's own objects ------------------------------------
// Objects are coloured by what they are made of, not by position on the colour wheel. Each material has a
// canonical hue and chroma. At derive time the hue is pulled 15% toward the theme's seed hue (so materials
// harmonise with the background), chroma is scaled by energy, and lightness is moved until the material has at
// least 3:1 contrast against bg (WCAG minimum for graphics).
export const MATERIALS = {
  wood: { hue: 55, chroma: 0.09 },
  stone: { hue: 80, chroma: 0.02 },
  metal: { hue: 250, chroma: 0.03 },
  water: { hue: 235, chroma: 0.12 },
  grass: { hue: 140, chroma: 0.13 },
  sand: { hue: 85, chroma: 0.09 },
  fire: { hue: 40, chroma: 0.19 },
  ice: { hue: 215, chroma: 0.06 },
  gold: { hue: 90, chroma: 0.15 },
  brick: { hue: 35, chroma: 0.12 },
  slime: { hue: 125, chroma: 0.17 },
  crystal: { hue: 300, chroma: 0.15 },
  glow: { hue: 195, chroma: 0.15 },
  rust: { hue: 45, chroma: 0.1 },
  bone: { hue: 95, chroma: 0.03 },
  cloud: { hue: 235, chroma: 0.02 },
};

// The four materials a setting uses by default, most prominent first. A brief can override with materials: [...].
export const SETTING_MATERIALS = {
  space: ["metal", "glow", "crystal", "gold"],
  sea: ["wood", "water", "metal", "gold"],
  sky: ["cloud", "wood", "grass", "gold"],
  forest: ["grass", "wood", "water", "gold"],
  desert: ["sand", "brick", "water", "grass"],
  fire: ["stone", "fire", "rust", "gold"],
  ice: ["ice", "stone", "fire", "water"],
  candy: ["crystal", "gold", "glow", "fire"],
  ruins: ["stone", "crystal", "gold", "glow"],
  neon: ["metal", "glow", "crystal", "fire"],
  workshop: ["wood", "metal", "gold", "water"],
  cosy: ["wood", "grass", "gold", "fire"],
  swamp: ["slime", "wood", "stone", "gold"],
  abstract: ["glow", "gold", "crystal", "grass"],
};

// ---- Colour maths (OKLCH <-> sRGB) --------------------------------------------------
const toRad = (d) => (d * Math.PI) / 180;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function oklchToLinear(L, C, Hdeg) {
  const a = C * Math.cos(toRad(Hdeg));
  const b = C * Math.sin(toRad(Hdeg));
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const inGamut = (rgb) => rgb.every((v) => v >= -0.0001 && v <= 1.0001);
const encode = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** OKLCH to hex. If the colour is outside sRGB, chroma is reduced until it fits. */
export function oklch(L, C, H) {
  let c = C;
  let rgb = oklchToLinear(L, c, H);
  while (!inGamut(rgb) && c > 0) {
    c = Math.max(0, c - 0.002);
    rgb = oklchToLinear(L, c, H);
  }
  return "#" + rgb.map((v) => Math.round(clamp01(encode(clamp01(v))) * 255).toString(16).padStart(2, "0")).join("");
}

function hexToLinear(hex) {
  return [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
}
export function hexToOklab(hex) {
  const [r, g, b] = hexToLinear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
/** Distance between two colours in OKLab (about 0.02 is a just-noticeable difference). */
export function distance(hexA, hexB) {
  const a = hexToOklab(hexA), b = hexToOklab(hexB);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
/** WCAG contrast ratio. */
export function contrast(fg, bg) {
  const lum = (h) => { const [r, g, b] = hexToLinear(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const x = lum(fg), y = lum(bg);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// ---- Derivation ---------------------------------------------------------------------
const wrap = (h) => ((h % 360) + 360) % 360;

const ENERGY_SCALE = { low: 0.75, medium: 1, high: 1.2 };

/** Colour for one material in a theme: harmonised hue, scaled chroma, lightness fitted to 3:1 against bg. */
function materialColour(name, seed, energy, dark, bg, artId) {
  const m = MATERIALS[name];
  if (!m) throw new Error("Unknown material " + name);
  const diff = ((m.hue - seed + 540) % 360) - 180; // shortest signed angle from seed to material hue
  const hue = wrap(m.hue - diff * 0.15);
  const chroma = Math.min(0.22, m.chroma * ENERGY_SCALE[energy] * (artId === "neon" ? 1.15 : 1));
  let L = dark ? (artId === "neon" ? 0.8 : 0.72) : 0.58;
  const dir = dark ? 0.02 : -0.02; // move away from the background until contrast is enough
  let hex = oklch(L, chroma, hue);
  for (let i = 0; i < 40 && contrast(hex, bg) < 3; i++) { L += dir; hex = oklch(L, chroma, hue); }
  return hex;
}

/**
 * The four object colours of a game. Each is its material colour, but if it is too close to an earlier one
 * its lightness is moved (smallest move first, either direction) until it is at least 0.07 away from all of them
 * and still has 3:1 contrast against bg.
 */
function entityColours(names, seed, energy, dark, bg, artId) {
  const out = [];
  for (const name of names) {
    const base = materialColour(name, seed, energy, dark, bg, artId);
    const m = MATERIALS[name];
    const diff = ((m.hue - seed + 540) % 360) - 180;
    const hue = wrap(m.hue - diff * 0.15);
    const chroma = Math.min(0.22, m.chroma * ENERGY_SCALE[energy] * (artId === "neon" ? 1.15 : 1));
    const L0 = hexToOklab(base)[0];
    let pick = base;
    for (const off of [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2]) {
      const c = off === 0 ? base : oklch(Math.min(0.97, Math.max(0.1, L0 + off)), chroma, hue);
      if (contrast(c, bg) >= 3 && out.every((o) => distance(o, c) >= 0.07)) { pick = c; break; }
    }
    out.push(pick);
  }
  return out;
}

/** brief: { setting, mood, mode: "dark" | "light", energy: "low" | "medium" | "high" } */
export function deriveTheme(brief) {
  const mood = MOODS[brief.mood];
  const energy = ENERGY[brief.energy];
  if (!mood || !energy) throw new Error(`Unknown mood or energy in ${JSON.stringify(brief)}`);
  const dark = brief.mode === "dark";
  const hues = SETTINGS[brief.setting] ?? mood.abstract;
  const seed = wrap(hues.seed + mood.nudge + (brief.hueShift ?? 0)); // hueShift: optional tuning knob, degrees, rotates the background hue

  const artId = brief.art ?? null;
  // Art-direction palette: neon sits on near-black with bright lines; sketch is a pale wash with ink (light) or chalk (dark).
  const bgL = artId === "neon" ? 0.15 : artId === "sketch" && dark ? 0.27 : dark ? mood.dark : mood.light;
  const bgChroma = artId === "neon" ? 0.055 : artId === "sketch" && dark ? 0.035 : mood.chroma;
  const step = dark ? 0.07 : -0.06; // surface sits a step toward the text colour
  const text = dark ? oklch(0.96, artId === "sketch" ? 0.01 : 0.015, seed) : oklch(0.2, 0.03, seed);
  const bg = oklch(bgL, bgChroma, seed);

  // Action colours: primary uses the setting's action hue; accent sits 160 degrees from it. Secondary is a neutral tint of the seed hue (not a new hue), label in `text`.
  // Light mode uses darker action colours so a white label reaches 4.5:1.
  const primaryHue = wrap(hues.action + (brief.actionShift ?? 0)); // actionShift: optional tuning knob, degrees, rotates the action hue
  const accentHue = wrap(primaryHue + 160);
  const pale = artId === "sketch" && !dark; // a pale wash fill with an ink label
  const actionL = pale ? 0.84 : artId === "neon" ? 0.82 : dark ? 0.78 : 0.5;
  const actionC = artId === "neon" ? Math.max(energy.chroma, 0.16) + 0.03 : pale ? 0.07 : artId === "sketch" ? 0.08 : energy.chroma;
  const primary = oklch(actionL, actionC, primaryHue);
  const accent = oklch(dark ? 0.86 : pale ? 0.42 : 0.45, Math.min(0.2, actionC + 0.02), accentHue);
  const secondary = oklch(dark ? (artId === "neon" ? 0.3 : 0.4) : 0.8, bgChroma + 0.03, seed);

  // Label colour on action buttons: whichever of dark bg or white-ish text contrasts more.
  const pickOn = (fill) => (pale ? text : contrast(bg, fill) >= contrast("#ffffff", fill) ? bg : "#ffffff");
  // A brief can swap the body font for Lora (The Last Ferry: long reading text, and it drops Nunito to stay under the font budget).
  const bodyFont = brief.bodyFont === "lora" ? { family: "Lora", weight: 500, kb: ART_FONT_KB.lora, package: "lora" } : BODY_FONT;

  // Art direction: its display font, shape language and rendering tokens replace the mood's. Colour still comes from the brief.
  let font = { display: FONTS[brief.mood], body: BODY_FONT, scale: TYPE_SCALE, kb: FONTS[brief.mood].kb + BODY_FONT.kb };
  let shape = { ...SHAPES[brief.mood], buttonHeight: MIN_TAP_TARGET };
  let art;
  if (brief.art) {
    const ad = ART_DIRECTIONS[brief.art];
    if (!ad) throw new Error(`Unknown art direction ${brief.art}`);
    if (!ad.modes.includes(brief.mode)) throw new Error(`Art direction ${brief.art} does not support ${brief.mode} mode`);
    const kb = ART_FONT_KB[ad.display.package];
    if (kb === undefined) throw new Error(`No font size for ${ad.display.package}`);
    const display = { family: ad.display.family, weight: ad.display.weight, kb, package: ad.display.package, ...ART_FONT_STYLE[ad.id] };
    font = { display, body: bodyFont, scale: { ...TYPE_SCALE, ...(ART_SCALE[brief.art] ?? {}) }, kb: kb + bodyFont.kb };
    const r = ad.render;
    shape = { radius: r.buttonRadius, panel: r.panelRadius, outline: r.outline, lip: r.lip, shadow: r.hardShadow, object: r.objectRounding, buttonHeight: MIN_TAP_TARGET };
    art = { id: ad.id, pixelGrid: r.pixelGrid, texture: r.texture, lighting: r.lighting, wobble: r.wobble };
  }

  return {
    mood: brief.mood,
    art,
    brief,
    seedHue: Math.round(seed),
    bg,
    surface: oklch(bgL + (artId === "neon" ? 0.05 : step), bgChroma, seed),
    overlay: oklch(dark ? Math.max(0.05, bgL * 0.45) : 0.18, bgChroma, seed), // use at alpha 0.75
    text,
    textMuted: oklch(dark ? 0.78 : 0.42, 0.03, seed),
    primary,
    onPrimary: pickOn(primary),
    secondary,
    accent,
    // Type and shape come from the mood alone (colour comes from setting, mood, mode and energy).
    font,
    shape,
    // Object colours by material. materials has every material; entities is the four this game uses.
    // The four this game uses are kept at least 0.07 apart (see entityColours), in `materials` too, so code that reads
    // theme.materials.wood and theme.materials.brick cannot end up with two near-identical reds (#136).
    materials: (() => {
      const names = brief.materials ?? SETTING_MATERIALS[brief.setting];
      const entities = entityColours(names, seed, brief.energy, dark, bg, artId);
      const all = Object.fromEntries(Object.keys(MATERIALS).map((n) => [n, materialColour(n, seed, brief.energy, dark, bg, artId)]));
      names.forEach((n, i) => { all[n] = entities[i]; });
      return all;
    })(),
    entityNames: brief.materials ?? SETTING_MATERIALS[brief.setting],
    entities: entityColours(brief.materials ?? SETTING_MATERIALS[brief.setting], seed, brief.energy, dark, bg, artId),
    positive: oklch(actionL, 0.16, 145),
    danger: oklch(dark ? 0.7 : 0.58, 0.19, 25),
  };
}

// ---- Example run --------------------------------------------------------------------
const EXAMPLES = [
  ["Moonlit Fang", { setting: "ruins", mood: "eerie", mode: "dark", energy: "medium" }],
  ["Abyss Serpent", { setting: "sea", mood: "tense", mode: "dark", energy: "high" }],
  ["Perfect Drop", { setting: "abstract", mood: "playful", mode: "dark", energy: "high" }],
  ["Sprout Empire", { setting: "forest", mood: "cosy", mode: "light", energy: "low" }],
  ["Wet Paint", { setting: "candy", mood: "playful", mode: "light", energy: "medium" }],
  ["Ringhop", { setting: "space", mood: "heroic", mode: "dark", energy: "medium" }],
  ["Topple Crew", { setting: "workshop", mood: "playful", mode: "light", energy: "medium" }],
  ["Beam Blend", { setting: "abstract", mood: "mechanical", mode: "dark", energy: "low" }],
];

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const themes = EXAMPLES.map(([name, brief]) => ({ name, ...deriveTheme(brief) }));
  const roles = ["bg", "surface", "text", "textMuted", "primary", "onPrimary", "secondary", "accent", "positive", "danger"];
  console.log("name".padEnd(14), "hue", roles.map((r) => r.padEnd(9)).join(" "));
  for (const t of themes) console.log(t.name.padEnd(14), String(t.seedHue).padEnd(3), roles.map((r) => t[r].padEnd(9)).join(" "));

  console.log("\nContrast (minimum 4.5; * = large title text, minimum 3):");
  for (const t of themes) {
    const pairs = [["text/bg", t.text, t.bg], ["text/surface", t.text, t.surface], ["muted/bg", t.textMuted, t.bg], ["muted/surface", t.textMuted, t.surface], ["onPrimary/primary", t.onPrimary, t.primary], ["text/secondary", t.text, t.secondary], ["accent/bg*", t.accent, t.bg]];
    const res = pairs.map(([n, f, b]) => { const c = contrast(f, b); const min = n.startsWith("accent") ? 3 : 4.5; return `${n} ${c.toFixed(1)}${c < min ? " FAIL" : ""}`; });
    console.log(t.name.padEnd(14), res.join(" | "));
  }

  console.log("\nPortfolio distinctness (bg and primary distance, OKLab; want > 0.08 on bg or > 0.12 on primary):");
  let worst = Infinity;
  for (let i = 0; i < themes.length; i++) for (let j = i + 1; j < themes.length; j++) {
    const db = distance(themes[i].bg, themes[j].bg), dp = distance(themes[i].primary, themes[j].primary);
    const flag = db <= 0.08 && dp <= 0.12 ? "  TOO SIMILAR" : "";
    worst = Math.min(worst, Math.max(db / 0.08, dp / 0.12));
    if (flag) console.log(`${themes[i].name} vs ${themes[j].name}: bg ${db.toFixed(3)}, primary ${dp.toFixed(3)}${flag}`);
  }
  console.log("\nObject colours (materials): need 3:1 against bg, pairwise distance > 0.07:");
  for (const t of themes) {
    const worst = Math.min(...t.entities.map((e) => contrast(e, t.bg)));
    let minD = Infinity, pair = "";
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = distance(t.entities[i], t.entities[j]); if (d < minD) { minD = d; pair = t.entityNames[i] + "/" + t.entityNames[j]; } }
    console.log(t.name.padEnd(14), t.entityNames.map((n, i) => n + " " + t.entities[i]).join(", "), "| min contrast " + worst.toFixed(1) + (worst < 3 ? " FAIL" : "") + " | closest pair " + pair + " " + minD.toFixed(3) + (minD < 0.07 ? " TOO CLOSE" : ""));
  }
  console.log("\nAll settings, dark and light, medium energy: closest material pair and weakest contrast against bg");
  let bad = 0;
  for (const setting of Object.keys(SETTING_MATERIALS)) for (const mode of ["dark", "light"]) {
    const t = deriveTheme({ setting, mood: "calm", mode, energy: "medium" });
    let minD = Infinity, pair = "";
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = distance(t.entities[i], t.entities[j]); if (d < minD) { minD = d; pair = t.entityNames[i] + "/" + t.entityNames[j]; } }
    const worst = Math.min(...t.entities.map((e) => contrast(e, t.bg)));
    if (minD < 0.07 || worst < 3) { bad++; console.log(setting.padEnd(9), mode.padEnd(5), "closest " + pair + " " + minD.toFixed(3) + (minD < 0.07 ? " TOO CLOSE" : "") + " | contrast " + worst.toFixed(1) + (worst < 3 ? " FAIL" : "")); }
  }
  console.log(bad === 0 ? "all 28 combinations pass" : bad + " of 28 combinations have a problem");
  console.log("");
  console.log("Type and shape per mood (font budget " + FONT_BUDGET_KB + " KB per game, tap target at least " + MIN_TAP_TARGET + ", text at least " + TYPE_SCALE.caption + "):");
  let typeBad = 0;
  for (const mood of Object.keys(MOODS)) {
    const f = FONTS[mood], sh = SHAPES[mood], kb = f.kb + BODY_FONT.kb;
    const problems = [];
    if (kb > FONT_BUDGET_KB) problems.push("fonts " + kb + " KB over budget");
    if (!f || !sh) problems.push("missing font or shape");
    if (Math.min(TYPE_SCALE.title, TYPE_SCALE.heading, TYPE_SCALE.button, TYPE_SCALE.body, TYPE_SCALE.caption) < 24) problems.push("text under 24");
    if (sh.radius * 2 > MIN_TAP_TARGET + 0.001) problems.push("radius larger than half the button height");
    if (problems.length) typeBad++;
    console.log(mood.padEnd(11), (f.family + " " + f.weight).padEnd(22), (kb + " KB").padEnd(7), "radius " + String(sh.radius).padEnd(3), "outline " + sh.outline, "lip " + sh.lip, "shadow " + sh.shadow, problems.join("; "));
  }
  console.log(typeBad === 0 ? "all 7 moods pass" : typeBad + " moods have a problem");
  console.log("done");
}
