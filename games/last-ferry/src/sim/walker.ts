/**
 * The walker: a search over every state a crossing can reach, with memoisation. State is hashed by scene, oil,
 * drifts, flags and trust *bands* (below 3, 3, 4 or more), which is exact because conditions only ever test the
 * thresholds 3 and 4 (the content lint checks that). It answers the structural questions in the design doc:
 * every scene and ending reachable, no dead ends, how many ways lead to each ending, and it can plan a path to
 * any ending, which is the bot the tests use.
 */
import { PASSENGERS, type Cond, type Next, type PassengerId, type Story } from "../data/types";
import {
  END_SCENE,
  canLook,
  choiceViews,
  choose,
  look,
  newCrossing,
  type CrossingOptions,
  type CrossingState,
} from "./story";

export type Action = { kind: "look" } | { kind: "choose"; id: string };

export const actionName = (a: Action): string => (a.kind === "look" ? "look" : a.id);

export interface Step {
  action: Action;
  state: CrossingState;
}

/** Every move available from a state: look closer (when allowed) and each enabled choice. */
export function successors(story: Story, s: CrossingState): Step[] {
  if (s.scene === END_SCENE) return [];
  const out: Step[] = [];
  if (canLook(story, s)) {
    const r = look(story, s);
    if (r) out.push({ action: { kind: "look" }, state: r.state });
  }
  for (const v of choiceViews(story, s)) {
    if (v.disabled) continue;
    const r = choose(story, s, v.id);
    if (r) out.push({ action: { kind: "choose", id: v.id }, state: r.state });
  }
  return out;
}

/** Every condition in the story, in one list (show, needs, branch and skip conditions). */
function allConds(story: Story): Cond[] {
  const out: Cond[] = [];
  const next = (n: Next | undefined): void => {
    if (Array.isArray(n)) for (const b of n) if (b.if) out.push(b.if);
  };
  for (const sc of Object.values(story.scenes)) {
    next(sc.skipTo);
    for (const c of sc.choices) {
      if (c.show) out.push(c.show);
      if (c.needs) out.push(c.needs);
      next(c.to);
    }
  }
  return out;
}

/** Flag ids that any condition in the story reads. Other flags (notes, mostly) never change what can happen. */
export function relevantFlags(story: Story): Set<string> {
  const out = new Set<string>();
  const cond = (c: Cond): void => {
    if (c.t === "flag") out.add(c.id);
    else if (c.t === "not") cond(c.c);
    else if (c.t === "and" || c.t === "or") c.cs.forEach(cond);
  };
  for (const c of allConds(story)) cond(c);
  return out;
}

/**
 * The trust thresholds the story actually tests, per passenger. Two trust values on the same side of every
 * threshold behave the same, so the state key only needs the count of thresholds met, which keeps the search small.
 * A `trusted` condition tests everyone at 3.
 */
export function trustThresholds(story: Story): Record<PassengerId, number[]> {
  const sets = Object.fromEntries(PASSENGERS.map((p) => [p, new Set<number>()])) as Record<PassengerId, Set<number>>;
  const cond = (c: Cond): void => {
    if (c.t === "trust") sets[c.who].add(c.min);
    else if (c.t === "trusted") for (const p of PASSENGERS) sets[p].add(3);
    else if (c.t === "not") cond(c.c);
    else if (c.t === "and" || c.t === "or") c.cs.forEach(cond);
  };
  for (const c of allConds(story)) cond(c);
  return Object.fromEntries(PASSENGERS.map((p) => [p, [...sets[p]].sort((a, b) => a - b)])) as Record<PassengerId, number[]>;
}

export function stateKey(s: CrossingState, relevant: ReadonlySet<string>, thresholds?: Record<PassengerId, number[]>): string {
  const trust = s.aboard
    .map((p: PassengerId) => (thresholds ? thresholds[p].filter((t) => s.trust[p] >= t).length : s.trust[p] >= 4 ? 2 : s.trust[p] >= 3 ? 1 : 0))
    .join("");
  const flags = s.flags
    .filter((f) => relevant.has(f))
    .sort()
    .join(",");
  return `${s.scene}|${s.ending ?? ""}|${s.oil}|${s.drifts}|${s.looked ? 1 : 0}|${trust}|${flags}`;
}

export interface WalkReport {
  states: number;
  scenesReached: string[];
  endingsReached: string[];
  /** Scenes (not endings) where no choice can be taken. */
  deadEnds: string[];
  /** The most choices shown at once in each scene. */
  maxVisible: Record<string, number>;
  /** Number of distinct action sequences from the start to each ending. */
  paths: Record<string, number>;
  /** One shortest action sequence per ending. */
  golden: Record<string, string[]>;
  /** Share of endings each (scene:choice) can still lead to, summed over its states: 0 means it leads nowhere. */
  choiceReach: Record<string, string[]>;
}

export class Walker {
  private readonly reachMemo = new Map<string, Set<string>>();
  private readonly pathMemo = new Map<string, Map<string, number>>();
  private readonly scenes = new Set<string>();
  private readonly deadEnds = new Set<string>();
  private readonly maxVisible = new Map<string, number>();
  private readonly choiceReach = new Map<string, Set<string>>();

  private readonly relevant: Set<string>;
  private readonly thresholds: Record<PassengerId, number[]>;

  constructor(private readonly story: Story) {
    this.relevant = relevantFlags(story);
    this.thresholds = trustThresholds(story);
  }

  private key(s: CrossingState): string {
    return stateKey(s, this.relevant, this.thresholds);
  }

  /** Endings reachable from a state (memoised). */
  reach(s: CrossingState): Set<string> {
    const key = this.key(s);
    const known = this.reachMemo.get(key);
    if (known) return known;
    // Placeholder first so a (never expected) cycle cannot recurse forever.
    const out = new Set<string>();
    this.reachMemo.set(key, out);
    if (s.scene === END_SCENE) {
      if (s.ending) out.add(s.ending);
      return out;
    }
    this.scenes.add(s.scene);
    this.maxVisible.set(s.scene, Math.max(this.maxVisible.get(s.scene) ?? 0, choiceViews(this.story, s).length));
    const next = successors(this.story, s);
    if (next.length === 0) this.deadEnds.add(s.scene);
    for (const n of next) {
      const r = this.reach(n.state);
      for (const e of r) out.add(e);
      if (n.action.kind === "choose") {
        const id = `${s.scene}:${n.action.id}`;
        const set = this.choiceReach.get(id) ?? new Set<string>();
        for (const e of r) set.add(e);
        this.choiceReach.set(id, set);
      }
    }
    return out;
  }

  /** Number of action sequences to each ending from a state. */
  paths(s: CrossingState): Map<string, number> {
    const key = this.key(s);
    const known = this.pathMemo.get(key);
    if (known) return known;
    const out = new Map<string, number>();
    this.pathMemo.set(key, out);
    if (s.scene === END_SCENE) {
      if (s.ending) out.set(s.ending, 1);
      return out;
    }
    for (const n of successors(this.story, s)) for (const [e, c] of this.paths(n.state)) out.set(e, (out.get(e) ?? 0) + c);
    return out;
  }

  /** The shortest action sequence from a state to an ending, or null. */
  plan(s: CrossingState, ending: string): Action[] | null {
    if (!this.reach(s).has(ending)) return null;
    // Breadth-first over states that can still reach the ending.
    let frontier: { state: CrossingState; actions: Action[] }[] = [{ state: s, actions: [] }];
    const seen = new Set<string>([this.key(s)]);
    while (frontier.length > 0) {
      const next: typeof frontier = [];
      for (const f of frontier) {
        if (f.state.scene === END_SCENE) {
          if (f.state.ending === ending) return f.actions;
          continue;
        }
        for (const n of successors(this.story, f.state)) {
          const k = this.key(n.state);
          if (seen.has(k) || !this.reach(n.state).has(ending)) continue;
          seen.add(k);
          next.push({ state: n.state, actions: [...f.actions, n.action] });
        }
      }
      frontier = next;
    }
    return null;
  }

  /** `lite` skips the path counts and the golden paths, which need a second and third pass over the states. */
  report(opts: CrossingOptions = {}, lite = false): WalkReport {
    const start = newCrossing(this.story, opts);
    const endings = this.reach(start);
    const paths = lite ? new Map<string, number>() : this.paths(start);
    const golden: Record<string, string[]> = {};
    if (!lite) for (const e of endings) golden[e] = (this.plan(start, e) ?? []).map(actionName);
    return {
      states: this.reachMemo.size,
      scenesReached: [...this.scenes].sort(),
      endingsReached: [...endings].sort(),
      deadEnds: [...this.deadEnds].sort(),
      maxVisible: Object.fromEntries(this.maxVisible),
      paths: Object.fromEntries([...paths].sort()),
      golden,
      choiceReach: Object.fromEntries([...this.choiceReach].map(([k, v]) => [k, [...v].sort()])),
    };
  }
}

/** Play a list of action names from a fresh crossing. Throws if one is not available, so a stale path is loud. */
export function replay(story: Story, names: readonly string[], opts: CrossingOptions = {}): CrossingState {
  let s = newCrossing(story, opts);
  for (const name of names) {
    if (name === "look") {
      const r = look(story, s);
      if (!r) throw new Error(`cannot look closer in ${s.scene}`);
      s = r.state;
    } else {
      const r = choose(story, s, name);
      if (!r) throw new Error(`choice ${name} is not available in ${s.scene}`);
      s = r.state;
    }
  }
  return s;
}

