/**
 * Shell variants (#252): the registry of shells a game can pick, and the one each planned game uses.
 *
 * Until now every game shared one flow: title, play, result panel, with the same HUD, goal bar and mute button.
 * A shell here is a choice of that outer flow. This file only describes the shells (pure data, no Pixi and no
 * DOM), so a game, a test and `docs/shell-variants.md` can all read the same facts.
 *
 * Every shell must keep the shared parts that portals check: pause (with Resume and a way home), mute, RunBreaks
 * for ads, the portal SDK and a save that survives blocked storage. `missingFeatures` is how a test proves it.
 */

export type ShellKind = "classic" | "hub" | "instant" | "session" | "text";

/** Parts every shell must keep, whatever its layout. */
export type ShellFeature = "pause" | "mute" | "runBreaks" | "portal" | "safeSave";

export type Orientation = "landscape" | "portrait" | "any";

export interface ShellSpec {
  kind: ShellKind;
  title: string;
  summary: string;
  /** What draws it: the Pixi stage, or a DOM page. DOM shells can reflow and take screen readers. */
  renderer: "pixi" | "dom";
  /** Orientations the shell lays out well in. */
  orientations: readonly Orientation[];
  /** Screens in the order a player meets them. */
  screens: readonly string[];
  features: readonly ShellFeature[];
  /** Kinds of game it suits. */
  bestFor: readonly string[];
}

export const REQUIRED_FEATURES: readonly ShellFeature[] = ["pause", "mute", "runBreaks", "portal", "safeSave"];

const ALL: readonly ShellFeature[] = REQUIRED_FEATURES;

export const SHELLS: Readonly<Record<ShellKind, ShellSpec>> = {
  classic: {
    kind: "classic",
    title: "Classic",
    summary: "The shared flow all 20 current games use: title with Play, play screen with HUD, result panel.",
    renderer: "pixi",
    orientations: ["landscape"],
    screens: ["title", "play", "pause", "result"],
    features: ALL,
    bestFor: ["arcade", "physics", "action"],
  },
  hub: {
    kind: "hub",
    title: "Hub or map",
    summary: "A map of levels or places with visible progress; the player picks the next node, plays it, returns to the map.",
    renderer: "pixi",
    orientations: ["landscape"],
    screens: ["title", "map", "play", "pause", "result"],
    features: ALL,
    bestFor: ["match-3", "puzzle levels", "restoration or collection meta"],
  },
  instant: {
    kind: "instant",
    title: "Instant start",
    summary: "No title menu: the game starts on load and restarts on loss. Pause and a small home control are the only chrome.",
    renderer: "pixi",
    orientations: ["landscape", "portrait"],
    screens: ["play", "pause", "result"],
    features: ALL,
    bestFor: ["endless", "one-button arcade"],
  },
  session: {
    kind: "session",
    title: "Session and daily",
    summary: "The title leads with today's challenge, the streak and the player's best; rounds are short and repeatable.",
    renderer: "pixi",
    orientations: ["landscape"],
    screens: ["title", "play", "pause", "result", "history"],
    features: ALL,
    bestFor: ["timed rounds", "daily puzzle", "score race"],
  },
  text: {
    kind: "text",
    title: "Text-first",
    summary: "A DOM page: scene text, choice buttons, a pinned choice area and optional timer. Reflows, scales text, works with a screen reader.",
    renderer: "dom",
    orientations: ["landscape", "portrait", "any"],
    screens: ["title", "scene", "pause", "result", "journal"],
    features: ALL,
    bestFor: ["narrative", "trivia", "card games", "word games with a keyboard"],
  },
};

export function shellSpec(kind: ShellKind): ShellSpec {
  return SHELLS[kind];
}

/** Features from the required list that a spec does not provide. Empty means the shell keeps every shared part. */
export function missingFeatures(spec: ShellSpec): ShellFeature[] {
  return REQUIRED_FEATURES.filter((f) => !spec.features.includes(f));
}

export interface GameShellChoice {
  /** Game folder name under `games/`. */
  game: string;
  shell: ShellKind;
  /** The orientation the game declares to the portal. Must be one the shell supports. */
  orientation: Orientation;
  reason: string;
}

/**
 * The shell chosen for each game that has a design doc and is not on the classic flow. Games not listed use
 * `classic`. The names are the working titles in `docs/design-docs/`; keep them in step when a title changes.
 */
export const GAME_SHELLS: readonly GameShellChoice[] = [
  { game: "hearthwick", shell: "hub", orientation: "landscape", reason: "The village map is the meta: the player returns to it after every level." },
  { game: "cinderdeck", shell: "classic", orientation: "landscape", reason: "A run is a straight path of fights; the classic flow fits, with a vault screen added by the game." },
  { game: "last-ferry", shell: "text", orientation: "any", reason: "Scene text and choice buttons; needs reflow, text scaling and a screen reader." },
  { game: "letterfall", shell: "session", orientation: "landscape", reason: "The daily board and the streak lead the title; rounds are 90 s and repeatable." },
  { game: "brass-oracle", shell: "text", orientation: "any", reason: "Question text, four answer buttons and a clock; the same DOM pieces as Last Ferry." },
];

/** Problems in a set of choices, as readable strings. Empty means the set is consistent. */
export function validateChoices(choices: readonly GameShellChoice[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const c of choices) {
    if (seen.has(c.game)) problems.push(`${c.game}: listed twice`);
    seen.add(c.game);
    const spec = SHELLS[c.shell];
    if (!spec) {
      problems.push(`${c.game}: unknown shell "${c.shell}"`);
      continue;
    }
    if (!spec.orientations.includes(c.orientation)) {
      problems.push(`${c.game}: orientation "${c.orientation}" is not supported by the ${c.shell} shell`);
    }
    const missing = missingFeatures(spec);
    if (missing.length > 0) problems.push(`${c.game}: the ${c.shell} shell lacks ${missing.join(", ")}`);
    if (c.reason.trim().length < 12) problems.push(`${c.game}: no reason given`);
  }
  return problems;
}
