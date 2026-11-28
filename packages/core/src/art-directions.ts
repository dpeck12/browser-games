/**
 * Art directions (#253): six distinct looks a game can take, as data, and a draft assignment of one to each game.
 *
 * The design system already derives colour, type and shape from a game's brief (setting, mood, mode, energy), so
 * the 20 games share one set of tokens and tend to look alike. An art direction sits on top: it fixes the
 * *rendering style* (outline, texture, lighting, pixel grid, hand-drawn wobble) and the font pairing, so two
 * games with the same mood can still look different. See docs/art-directions.md.
 *
 * Pure data and pure helpers, no Pixi and no DOM. Nothing here is applied to a game yet: the assignment is a
 * proposal for Dan to approve (art taste is a person's call), and `docs/art-directions.md` says what is left.
 *
 * Fixed for every direction, from docs/design-system.md: buttons are at least 88 design units tall, nothing the
 * player must read is below 31 units, and body text must stay readable on the direction's background.
 */

export type ArtDirectionId = "paper" | "neon" | "sketch" | "pixel" | "toy" | "poster";

/** `classic` is the current derived look. A game on it is not restyled (Merge Dock, the focus game, keeps it). */
export type ArtChoice = ArtDirectionId | "classic";

export type ArtMode = "light" | "dark";
export type Tempo = "calm" | "steady" | "medium" | "tense" | "frantic";

export interface FontChoice {
  /** Name as the CSS `font-family` and the @fontsource package suffix. */
  family: string;
  /** `@fontsource/<package>` */
  package: string;
  weight: number;
  licence: "OFL-1.1";
  /**
   * True when the font is already in docs/design-system.md 3c with its size measured and licence file shipped.
   * False for a font new to the project: its licence file must be copied and its size measured at fetch time.
   */
  inProject: boolean;
}

export interface RenderTokens {
  /** Stroke width on titles, buttons, panels and objects, in design units. 0 for none. */
  outline: number;
  /** Darker band under a button, in design units. 0 for none. */
  lip: number;
  /** Offset of a hard (no blur) shadow, in design units. 0 for none. */
  hardShadow: number;
  /** Corner radius of buttons and panels, in design units. */
  buttonRadius: number;
  panelRadius: number;
  /** Object corner radius as a fraction of the shorter side (0 square, 0.5 pill). */
  objectRounding: number;
  texture: "none" | "grain" | "halftone" | "scanline" | "hatch";
  lighting: "flat" | "lit" | "glow";
  /** 0 for smooth edges, otherwise the pixel size in design units everything snaps to. Must divide 88. */
  pixelGrid: number;
  /** Hand-drawn jitter on outlines, in design units. 0 for none. */
  wobble: number;
}

export interface ArtDirection {
  id: ArtDirectionId;
  name: string;
  summary: string;
  /** What to draw and what not to, in one line each. */
  rules: readonly string[];
  /** Modes this direction works in. */
  modes: readonly ArtMode[];
  /** Tempos it suits (from docs/feel-profiles.md). */
  tempos: readonly Tempo[];
  display: FontChoice;
  /** Body font for short UI text. Long running text in a DOM game may use `longText` instead. */
  body: FontChoice;
  longText?: FontChoice;
  render: RenderTokens;
  /** A typical palette, used for contrast checks and previews. A game's real colours still come from its brief. */
  sample: { bg: string; ink: string; accent: string; accent2: string };
}

const NUNITO: FontChoice = { family: "Nunito", package: "nunito", weight: 600, licence: "OFL-1.1", inProject: true };

export const ART_DIRECTIONS: Readonly<Record<ArtDirectionId, ArtDirection>> = {
  paper: {
    id: "paper",
    name: "Paper cut-out",
    summary: "Flat shapes in layers like cut card, a soft offset shadow between layers, a fine paper grain.",
    rules: ["Layered flat fills, no outlines", "Shadow is an offset, never a blur or a gradient", "Edges are slightly irregular, never perfect circles"],
    modes: ["light"],
    tempos: ["calm", "steady", "medium"],
    display: { family: "Baloo 2", package: "baloo-2", weight: 700, licence: "OFL-1.1", inProject: true },
    body: NUNITO,
    render: { outline: 0, lip: 0, hardShadow: 6, buttonRadius: 24, panelRadius: 30, objectRounding: 0.3, texture: "grain", lighting: "flat", pixelGrid: 0, wobble: 1 },
    sample: { bg: "#f2e8d5", ink: "#3a2e2a", accent: "#2f7d79", accent2: "#d9822b" },
  },
  neon: {
    id: "neon",
    name: "Dark neon",
    summary: "Thin bright lines and glow on a near-black ground; shapes are outlines more than fills.",
    rules: ["Lines 2 to 3 units, no fills larger than a button", "Glow is a wider, fainter copy of the line (no blur filter)", "At most two accent hues on screen"],
    modes: ["dark"],
    tempos: ["calm", "steady", "frantic"],
    display: { family: "Chakra Petch", package: "chakra-petch", weight: 700, licence: "OFL-1.1", inProject: true },
    body: NUNITO,
    render: { outline: 3, lip: 0, hardShadow: 0, buttonRadius: 6, panelRadius: 8, objectRounding: 0.1, texture: "scanline", lighting: "glow", pixelGrid: 0, wobble: 0 },
    sample: { bg: "#081822", ink: "#e8f6ff", accent: "#ec92e5", accent2: "#5ee6ff" },
  },
  sketch: {
    id: "sketch",
    name: "Ink sketch",
    summary: "Hand-drawn outlines with a slight wobble, hatched shading and a handwriting display font, on paper.",
    rules: ["Every shape has a wobbling ink outline", "Shade with hatching, not gradients", "Colour is a wash inside the line, kept pale"],
    modes: ["light", "dark"],
    tempos: ["calm", "steady", "tense"],
    display: { family: "Patrick Hand", package: "patrick-hand", weight: 400, licence: "OFL-1.1", inProject: false },
    body: NUNITO,
    longText: { family: "Lora", package: "lora", weight: 500, licence: "OFL-1.1", inProject: false },
    render: { outline: 4, lip: 0, hardShadow: 0, buttonRadius: 14, panelRadius: 16, objectRounding: 0.2, texture: "hatch", lighting: "flat", pixelGrid: 0, wobble: 3 },
    sample: { bg: "#e9eef0", ink: "#1d2b2e", accent: "#b8402f", accent2: "#4f7f86" },
  },
  pixel: {
    id: "pixel",
    name: "Pixel",
    summary: "Everything snaps to a 4-unit grid: hard edges, a small palette, no smooth curves or blur.",
    rules: ["Every position and size is a multiple of 4 units", "No anti-aliased curves: draw circles as stepped shapes", "At most 12 colours on screen"],
    modes: ["dark", "light"],
    tempos: ["medium", "tense", "frantic"],
    display: { family: "Press Start 2P", package: "press-start-2p", weight: 400, licence: "OFL-1.1", inProject: false },
    body: NUNITO,
    render: { outline: 4, lip: 4, hardShadow: 4, buttonRadius: 0, panelRadius: 0, objectRounding: 0, texture: "none", lighting: "flat", pixelGrid: 4, wobble: 0 },
    sample: { bg: "#1b1b2f", ink: "#f1f1e6", accent: "#f2a65a", accent2: "#5fcde4" },
  },
  toy: {
    id: "toy",
    name: "Soft toy",
    summary: "Chunky rounded shapes, saturated fills, a bottom lip and a glossy highlight, like painted blocks.",
    rules: ["Everything is rounded and fat", "One light highlight and one darker lip per object", "Saturated colour on a warm bright ground"],
    modes: ["light"],
    tempos: ["calm", "steady", "medium", "frantic"],
    display: { family: "Fredoka", package: "fredoka", weight: 700, licence: "OFL-1.1", inProject: true },
    body: NUNITO,
    render: { outline: 5, lip: 8, hardShadow: 0, buttonRadius: 28, panelRadius: 32, objectRounding: 0.4, texture: "none", lighting: "lit", pixelGrid: 0, wobble: 0 },
    sample: { bg: "#ffe9a8", ink: "#2a2438", accent: "#d63f4c", accent2: "#2f8f83" },
  },
  poster: {
    id: "poster",
    name: "Poster",
    summary: "Big flat shapes in two or three colours plus black, hard shadows and tall condensed type, like a screen print.",
    rules: ["Two accent colours at most, plus ink and ground", "Shapes are large and few; no small decoration", "Hard offset shadow, no gradients, halftone for tone"],
    modes: ["dark", "light"],
    tempos: ["steady", "medium", "tense", "frantic"],
    display: { family: "Oswald", package: "oswald", weight: 700, licence: "OFL-1.1", inProject: true },
    body: NUNITO,
    render: { outline: 4, lip: 0, hardShadow: 8, buttonRadius: 4, panelRadius: 6, objectRounding: 0.05, texture: "halftone", lighting: "flat", pixelGrid: 0, wobble: 0 },
    sample: { bg: "#16130f", ink: "#efe6da", accent: "#e5533d", accent2: "#39b5a8" },
  },
};

export interface GameArt {
  /** Game folder under `games/`, or the working folder of a game that has a design doc but no code yet. */
  game: string;
  art: ArtChoice;
  /** Tempo from docs/feel-profiles.md (the feel brief), which is what the assignment follows. */
  tempo: Tempo;
  mode: ArtMode;
  reason: string;
  /** Set when this game and another are alternatives for one slot, so only one ships (trivia, #245). */
  alternativeTo?: string;
}

/**
 * Draft assignment for the 20 games that remain after #246 retires the five replaced ones. It follows each game's
 * feel profile (tempo and mode), not its genre, as #253 asks. **A proposal: Dan approves before any game is
 * restyled.** Merge Dock keeps its current look as the focus game.
 */
export const GAME_ART: readonly GameArt[] = [
  { game: "merge-dock", art: "classic", tempo: "medium", mode: "light", reason: "The focus game keeps its current look until Dan says otherwise." },
  { game: "hearthwick", art: "paper", tempo: "calm", mode: "light", reason: "Calm, light and cosy; a village of cut-card buildings that gain colour." },
  { game: "demolition", art: "paper", tempo: "calm", mode: "light", reason: "Calm planning then payoff, light sky; paper towers read well as flat blocks." },
  { game: "territory", art: "paper", tempo: "medium", mode: "light", reason: "A light map game; paper islands also fix the pale-blue clash with Merge Dock (feel-profiles.md)." },
  { game: "one-touch", art: "neon", tempo: "steady", mode: "dark", reason: "One input, fixed speed, dark navy; thin glowing lines suit flow." },
  { game: "blast-chain", art: "neon", tempo: "calm", mode: "dark", reason: "Its brief setting is neon; a chain reaction of lines and glow is the payoff." },
  { game: "light-puzzle", art: "neon", tempo: "calm", mode: "dark", reason: "Beams of light are the game; neon lines are the natural look." },
  { game: "perfect-drop", art: "neon", tempo: "steady", mode: "dark", reason: "Pure timing and rhythm; glowing blocks stacked on a dark ground. Gives it a non-purple look." },
  { game: "last-ferry", art: "sketch", tempo: "calm", mode: "light", reason: "Ink on fog-white paper: hand-drawn figures and a serif reading face." },
  { game: "idle-colony", art: "sketch", tempo: "calm", mode: "dark", reason: "A long-form idle game you leave running; a chalk-on-slate sketchbook look is quiet." },
  { game: "block-spin", art: "sketch", tempo: "steady", mode: "dark", reason: "Calm block puzzle; a chalk-on-slate look breaks it from the dark-purple cluster." },
  { game: "abyss-serpent", art: "pixel", tempo: "tense", mode: "dark", reason: "A roguelike snake on a grid; pixel is the genre's native look." },
  { game: "ring-defense", art: "pixel", tempo: "medium", mode: "dark", reason: "Tower defence on rings; pixel sprites, and a change from its dark-green clash with Hold Still." },
  { game: "ragdoll-duel", art: "pixel", tempo: "frantic", mode: "dark", reason: "Physics comedy; chunky pixel knights wobble funnier against a hard grid." },
  { game: "stunt-builder", art: "toy", tempo: "medium", mode: "light", reason: "Playful, high energy, light; chunky painted parts like toy vehicles." },
  { game: "wet-paint", art: "toy", tempo: "calm", mode: "light", reason: "Whimsical, light, candy setting; glossy painted tiles." },
  { game: "letterfall", art: "toy", tempo: "frantic", mode: "light", reason: "Wooden-block letters on a sunny table (its design doc's own brief)." },
  { game: "hold-still", art: "poster", tempo: "frantic", mode: "dark", reason: "Tense, high-contrast; standing still is the weapon, so few big shapes." },
  { game: "cinderdeck", art: "poster", tempo: "tense", mode: "dark", reason: "Ash, ember and a hard shadow; cut-metal cards as screen-print shapes." },
  { game: "dead-air", art: "poster", tempo: "steady", mode: "dark", reason: "A radio studio at night; gig-poster type and flat lamp shapes." },
  { game: "brass-oracle", art: "poster", tempo: "steady", mode: "dark", reason: "Alternative to Dead Air for the same slot; brass plates read as flat poster shapes.", alternativeTo: "dead-air" },
];

// ---- Helpers ----------------------------------------------------------------------------------------------------

const HEX = /^#([0-9a-f]{6})$/i;

export function parseHex(hex: string): [number, number, number] {
  const m = HEX.exec(hex);
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`);
  const n = Number.parseInt(m[1] as string, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function linear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** CIE76 colour difference. About 2.3 is just noticeable; 15 or more is clearly a different colour. */
export function deltaE(a: string, b: string): number {
  const lab = (hex: string): [number, number, number] => {
    const [r, g, bl] = parseHex(hex).map(linear) as [number, number, number];
    const x = (0.4124 * r + 0.3576 * g + 0.1805 * bl) / 0.95047;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    const z = (0.0193 * r + 0.1192 * g + 0.9505 * bl) / 1.08883;
    const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
  };
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export function artDirection(id: ArtDirectionId): ArtDirection {
  return ART_DIRECTIONS[id];
}

/** Games per direction, not counting alternatives (only one of a pair ships) or games left on `classic`. */
export function countsByDirection(assignment: readonly GameArt[] = GAME_ART): Record<ArtDirectionId, number> {
  const counts: Record<ArtDirectionId, number> = { paper: 0, neon: 0, sketch: 0, pixel: 0, toy: 0, poster: 0 };
  for (const g of assignment) {
    if (g.art !== "classic" && !g.alternativeTo) counts[g.art] += 1;
  }
  return counts;
}

/** Problems in the assignment, as readable strings. Empty means it is consistent. */
export function validateAssignment(assignment: readonly GameArt[] = GAME_ART): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const g of assignment) {
    if (seen.has(g.game)) problems.push(`${g.game}: listed twice`);
    seen.add(g.game);
    if (g.reason.trim().length < 12) problems.push(`${g.game}: no reason given`);
    if (g.alternativeTo && !assignment.some((o) => o.game === g.alternativeTo)) problems.push(`${g.game}: alternative to unknown game ${g.alternativeTo}`);
    if (g.art === "classic") continue;
    const d = ART_DIRECTIONS[g.art];
    if (!d) {
      problems.push(`${g.game}: unknown direction ${g.art}`);
      continue;
    }
    if (!d.modes.includes(g.mode)) problems.push(`${g.game}: ${g.mode} mode is not supported by ${d.id}`);
    if (!d.tempos.includes(g.tempo)) problems.push(`${g.game}: tempo ${g.tempo} does not suit ${d.id}`);
  }
  return problems;
}
