/**
 * The story engine: pure logic. Given a state and a choice it returns the next state and what happened. No DOM,
 * no clock, no randomness (the daily crossing's seed is used only to pick who boards, in `dailySetup`). Animation
 * and text reveal never change an outcome.
 */
import { Rng } from "@bg/core/rng";
import { ENDINGS, NOTES } from "../data/endings";
import { SCENES } from "../data/scenes";
import {
  OIL_START,
  PASSENGERS,
  TRUST_MAX,
  TRUST_MIN,
  TRUST_START,
  type Choice,
  type Cond,
  type Effects,
  type Next,
  type PassengerId,
  type Scene,
  type Story,
} from "../data/types";

export const STORY: Story = { start: "dock", scenes: SCENES, endings: ENDINGS, notes: NOTES };

export const END_PREFIX = "end:";
export const END_SCENE = "end";
/** Oil can never go above this, however many crates are opened or days banked. */
export const OIL_CAP = 9;
/** Version of the saved crossing. A save from another version is dropped. */
export const CROSSING_VERSION = 1;

export interface CrossingState {
  v: typeof CROSSING_VERSION;
  /** The scene on screen, or END_SCENE when the crossing is over. */
  scene: string;
  ending: string | null;
  trust: Record<PassengerId, number>;
  oil: number;
  drifts: number;
  flags: string[];
  /** Looked closer in the scene on screen. */
  looked: boolean;
  aboard: PassengerId[];
  /** "sceneId:choiceId", one per choice taken. */
  history: string[];
  /** Scenes shown so far (1 on the first scene). */
  step: number;
  oilSpent: number;
  rushChoices: number;
  seed: number;
  daily: boolean;
}

export type StoryEvent =
  | { kind: "trust"; who: PassengerId; delta: number; value: number }
  | { kind: "note"; id: string }
  | { kind: "oil"; delta: number; value: number }
  | { kind: "drift" }
  | { kind: "ending"; id: string };

export interface ChoiceView {
  id: string;
  label: string;
  destructive: boolean;
  disabled: boolean;
  /** Why it is greyed out, for the label. */
  reason?: "oil" | "needs";
  oil: number;
}

export interface Outcome {
  state: CrossingState;
  events: StoryEvent[];
  reaction: string;
}

// ---- Conditions -----------------------------------------------------------------------------------------

export const isAboard = (s: CrossingState, who: PassengerId): boolean => s.aboard.includes(who);

/** Passengers aboard with trust of 3 or more, and how many are needed: `n`, or everyone aboard if fewer. */
export function trustedCount(s: CrossingState): number {
  return s.aboard.filter((p) => s.trust[p] >= 3).length;
}

export function evalCond(c: Cond, s: CrossingState): boolean {
  switch (c.t) {
    case "flag":
      return s.flags.includes(c.id);
    case "not":
      return !evalCond(c.c, s);
    case "and":
      return c.cs.every((x) => evalCond(x, s));
    case "or":
      return c.cs.some((x) => evalCond(x, s));
    case "trust":
      return isAboard(s, c.who) && s.trust[c.who] >= c.min;
    case "trusted":
      return trustedCount(s) >= Math.min(c.n, s.aboard.length);
    case "drifts":
      return s.drifts >= c.min;
    case "oil":
      return s.oil >= c.min;
    case "aboard":
      return isAboard(s, c.who);
  }
}

export function resolveNext(next: Next, s: CrossingState): string {
  if (typeof next === "string") return next;
  for (const b of next) if (!b.if || evalCond(b.if, s)) return b.to;
  throw new Error("a branch list has no fallback");
}

// ---- Setup ----------------------------------------------------------------------------------------------

export interface CrossingOptions {
  /** Starting oil. Default 4, plus any banked oil the game passes in. */
  oil?: number;
  /** Who is aboard. Default: all five. */
  aboard?: readonly PassengerId[];
  seed?: number;
  daily?: boolean;
}

export function newCrossing(story: Story, opts: CrossingOptions = {}): CrossingState {
  const aboard = (opts.aboard ?? PASSENGERS).filter((p, i, a) => a.indexOf(p) === i);
  const trust = Object.fromEntries(PASSENGERS.map((p) => [p, TRUST_START])) as Record<PassengerId, number>;
  const state: CrossingState = {
    v: CROSSING_VERSION,
    scene: story.start,
    ending: null,
    trust,
    oil: Math.min(OIL_CAP, Math.max(0, opts.oil ?? OIL_START)),
    drifts: 0,
    flags: [],
    looked: false,
    aboard: [...aboard],
    history: [],
    step: 1,
    oilSpent: 0,
    rushChoices: 0,
    seed: opts.seed ?? 0,
    daily: !!opts.daily,
  };
  return settle(story, state);
}

/** The daily crossing: three of the five board, and the weather sets the oil at 3 or 5. Same seed, same crossing. */
export function dailySetup(seed: number): { aboard: PassengerId[]; oil: number } {
  const rng = new Rng(seed);
  const pool = [...PASSENGERS];
  const aboard: PassengerId[] = [];
  while (aboard.length < 3) aboard.push(pool.splice(rng.int(0, pool.length - 1), 1)[0] as PassengerId);
  const order = new Map(PASSENGERS.map((p, i) => [p, i]));
  aboard.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  return { aboard, oil: rng.chance(0.5) ? 3 : 5 };
}

/** Skip scenes about a passenger who is not aboard, until the scene on screen is one the player can see. */
function settle(story: Story, state: CrossingState): CrossingState {
  let s = state;
  for (let guard = 0; guard < 50; guard++) {
    if (s.scene === END_SCENE) return s;
    const scene = story.scenes[s.scene];
    if (!scene) throw new Error(`unknown scene ${s.scene}`);
    if (scene.requires && !isAboard(s, scene.requires) && scene.skipTo) {
      s = enter(story, s, resolveNext(scene.skipTo, s), false);
      continue;
    }
    return s;
  }
  throw new Error("scene skipping did not settle");
}

function enter(story: Story, s: CrossingState, target: string, counts: boolean): CrossingState {
  if (target.startsWith(END_PREFIX)) {
    const id = target.slice(END_PREFIX.length);
    if (!story.endings[id]) throw new Error(`unknown ending ${id}`);
    return { ...s, scene: END_SCENE, ending: id, looked: false };
  }
  if (!story.scenes[target]) throw new Error(`unknown scene ${target}`);
  return { ...s, scene: target, looked: false, step: counts ? s.step + 1 : s.step };
}

// ---- Reading the state ----------------------------------------------------------------------------------

export const sceneOf = (story: Story, s: CrossingState): Scene | null => (s.scene === END_SCENE ? null : (story.scenes[s.scene] ?? null));

export function choiceViews(story: Story, s: CrossingState): ChoiceView[] {
  const scene = sceneOf(story, s);
  if (!scene) return [];
  return scene.choices
    .filter((c) => !c.show || evalCond(c.show, s))
    .map((c) => {
      const oil = c.oil ?? 0;
      const lacksOil = oil > s.oil;
      const lacksNeed = !!c.needs && !evalCond(c.needs, s);
      return {
        id: c.id,
        label: c.label,
        destructive: !!c.destructive,
        disabled: lacksOil || lacksNeed,
        reason: lacksOil ? "oil" : lacksNeed ? "needs" : undefined,
        oil,
      };
    });
}

export function canLook(story: Story, s: CrossingState): boolean {
  const scene = sceneOf(story, s);
  return !!scene?.look && !s.looked && s.oil >= 1;
}

export const hasLook = (story: Story, s: CrossingState): boolean => !!sceneOf(story, s)?.look;

export const notesOf = (s: CrossingState): string[] => s.flags.filter((f) => f.startsWith("note-"));

// ---- Moves ----------------------------------------------------------------------------------------------

function applyEffects(e: Effects | undefined, s: CrossingState, events: StoryEvent[]): CrossingState {
  if (!e) return s;
  let out = s;
  if (e.trust) {
    const trust = { ...out.trust };
    for (const [who, delta] of Object.entries(e.trust) as [PassengerId, number][]) {
      if (!isAboard(out, who)) continue;
      const value = Math.min(TRUST_MAX, Math.max(TRUST_MIN, trust[who] + delta));
      if (value !== trust[who]) events.push({ kind: "trust", who, delta: value - trust[who], value });
      trust[who] = value;
    }
    out = { ...out, trust };
  }
  if (e.flags) out = addFlags(out, e.flags, events);
  if (e.drift) {
    out = { ...out, drifts: out.drifts + 1 };
    events.push({ kind: "drift" });
  }
  if (e.oil) {
    const value = Math.min(OIL_CAP, Math.max(0, out.oil + e.oil));
    events.push({ kind: "oil", delta: value - out.oil, value });
    out = { ...out, oil: value };
  }
  return out;
}

function addFlags(s: CrossingState, flags: readonly string[], events: StoryEvent[]): CrossingState {
  const have = new Set(s.flags);
  const fresh = flags.filter((f) => !have.has(f));
  if (fresh.length === 0) return s;
  for (const f of fresh) if (f.startsWith("note-")) events.push({ kind: "note", id: f });
  return { ...s, flags: [...s.flags, ...fresh] };
}

/** Spend one measure of oil to look closer. Returns null when the scene has nothing to see, or no oil is left. */
export function look(story: Story, s: CrossingState): { state: CrossingState; events: StoryEvent[]; text: string } | null {
  const scene = sceneOf(story, s);
  if (!scene?.look || !canLook(story, s)) return null;
  const events: StoryEvent[] = [{ kind: "oil", delta: -1, value: s.oil - 1 }];
  let state: CrossingState = { ...s, oil: s.oil - 1, oilSpent: s.oilSpent + 1, looked: true };
  state = addFlags(state, scene.look.flags ?? [], events);
  return { state, events, text: scene.look.text };
}

/** Take a choice. Returns null for an unknown, hidden or greyed-out choice (the caller then ignores the input). */
export function choose(story: Story, s: CrossingState, choiceId: string): Outcome | null {
  const scene = sceneOf(story, s);
  if (!scene) return null;
  const c: Choice | undefined = scene.choices.find((x) => x.id === choiceId);
  if (!c) return null;
  const view = choiceViews(story, s).find((v) => v.id === choiceId);
  if (!view || view.disabled) return null;

  const events: StoryEvent[] = [];
  let state: CrossingState = { ...s, history: [...s.history, `${scene.id}:${c.id}`] };
  if (scene.rush) state = { ...state, rushChoices: state.rushChoices + 1 };
  if (c.oil) {
    state = { ...state, oil: state.oil - c.oil, oilSpent: state.oilSpent + c.oil };
    events.push({ kind: "oil", delta: -c.oil, value: state.oil });
  }
  state = applyEffects(c.effects, state, events);
  const target = resolveNext(c.to, state);
  state = enter(story, state, target, true);
  if (state.ending) events.push({ kind: "ending", id: state.ending });
  state = settle(story, state);
  return { state, events, reaction: c.reaction };
}

// ---- Scoring and saving ---------------------------------------------------------------------------------

/** Passengers who made it ashore still standing with you: aboard and trust of 2 or more (none in Lamp Out). */
export function passengersAshore(s: CrossingState): number {
  if (s.ending === "lamp-out") return 0;
  return s.aboard.filter((p) => s.trust[p] >= 2).length;
}

/** Daily score: 100 x the ending's value, 20 x passengers ashore, 10 x notes this crossing. 700 at most. */
export function dailyScore(story: Story, s: CrossingState): number {
  const ending = s.ending ? story.endings[s.ending] : undefined;
  const raw = 100 * (ending?.value ?? 0) + 20 * passengersAshore(s) + 10 * notesOf(s).length;
  return Math.min(700, raw);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isCount = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;

/**
 * Check a saved crossing before it is used. Anything that does not fit (wrong version, unknown scene, trust out of
 * range, a scene the passenger list says is skipped) returns null, and the game starts a new crossing instead.
 */
export function restoreCrossing(story: Story, raw: unknown): CrossingState | null {
  if (!isRecord(raw) || raw.v !== CROSSING_VERSION) return null;
  if (typeof raw.scene !== "string" || !story.scenes[raw.scene]) return null;
  if (raw.ending !== null) return null;
  if (!isRecord(raw.trust)) return null;
  const trust = {} as Record<PassengerId, number>;
  for (const p of PASSENGERS) {
    const t = raw.trust[p];
    if (!isCount(t, TRUST_MAX)) return null;
    trust[p] = t;
  }
  if (!isStringArray(raw.flags) || !isStringArray(raw.history) || !isStringArray(raw.aboard)) return null;
  const aboard = raw.aboard.filter((p): p is PassengerId => (PASSENGERS as readonly string[]).includes(p));
  if (aboard.length !== raw.aboard.length || aboard.length < 1) return null;
  if (!isCount(raw.oil, OIL_CAP) || !isCount(raw.drifts, 3) || !isCount(raw.step, 40) || !isCount(raw.oilSpent, 20) || !isCount(raw.rushChoices, 10)) return null;
  if (typeof raw.looked !== "boolean" || typeof raw.daily !== "boolean" || typeof raw.seed !== "number" || !Number.isFinite(raw.seed)) return null;
  const state: CrossingState = {
    v: CROSSING_VERSION,
    scene: raw.scene,
    ending: null,
    trust,
    oil: raw.oil,
    drifts: raw.drifts,
    flags: raw.flags.slice(0, 80),
    looked: raw.looked,
    aboard,
    history: raw.history.slice(0, 80),
    step: raw.step,
    oilSpent: raw.oilSpent,
    rushChoices: raw.rushChoices,
    seed: raw.seed,
    daily: raw.daily,
  };
  // A scene that this passenger list skips cannot be the scene on screen.
  const scene = story.scenes[state.scene];
  if (scene?.requires && !isAboard(state, scene.requires)) return null;
  return state;
}
