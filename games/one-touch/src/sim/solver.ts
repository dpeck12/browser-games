import { initialState, stepFlight, type FlightState } from "./flight";
import type { Level } from "./types";

export interface SolveOptions {
  dt: number;
  /** Fixed steps between decisions (6 at 60 Hz = a decision every 0.1 s). */
  decisionSteps: number;
  /** Max states kept per decision layer. */
  beam: number;
  /** Bucket sizes for merging near-identical states. */
  bucketY: number;
  bucketVy: number;
}

export interface SolveResult {
  solvable: boolean;
  /**
   * Fewest distinct surviving states at any point in the level. Low numbers
   * mean a narrow window somewhere: a rough measure of the hardest moment.
   */
  minWidth: number;
  /** Where the narrowest moment was, as distance from the start. */
  minWidthAtX: number;
  /** One winning input sequence, one entry per decision (true = holding). */
  path: boolean[];
}

const DEFAULTS: SolveOptions = { dt: 1 / 60, decisionSteps: 6, beam: 300, bucketY: 6, bucketVy: 40 };

interface Node {
  s: FlightState;
  path: boolean[];
}

/**
 * Beam search over hold/release decisions to prove a level can be finished.
 *
 * Runs the real simulation, so a level that passes here can be passed by a
 * player with good timing. Used in tests so no impossible level ships, and as
 * a rough difficulty score for ordering levels.
 */
export function solve(level: Level, options: Partial<SolveOptions> = {}): SolveResult {
  const o = { ...DEFAULTS, ...options };
  let layer: Node[] = [{ s: initialState(level), path: [] }];
  let minWidth = Infinity;
  let minWidthAtX = 0;
  let warmedUp = false;
  const maxLayers = Math.ceil(level.length / level.speed / (o.dt * o.decisionSteps)) + 20;

  for (let i = 0; i < maxLayers && layer.length > 0; i++) {
    const next = new Map<string, Node>();
    for (const node of layer) {
      for (const hold of [true, false]) {
        const s = { ...node.s };
        for (let k = 0; k < o.decisionSteps && s.status === "flying"; k++) stepFlight(level, s, hold, o.dt);
        if (s.status === "crashed") continue;
        const path = [...node.path, hold];
        if (s.status === "finished") return { solvable: true, minWidth, minWidthAtX, path };
        const key = `${Math.round(s.y / o.bucketY)}:${Math.round(s.vy / o.bucketVy)}`;
        if (!next.has(key)) next.set(key, { s, path });
      }
    }
    const survivors = [...next.values()];
    // The search starts from one point, so it is "narrow" at first for no
    // reason. Only measure once it has fanned out (or after 1 s of flight).
    if (survivors.length >= o.beam || i >= 10) warmedUp = true;
    if (warmedUp && survivors.length > 0 && survivors.length < minWidth) {
      minWidth = survivors.length;
      minWidthAtX = survivors[0]!.s.x;
    }
    layer = thin(survivors, o.beam);
  }
  return { solvable: false, minWidth: 0, minWidthAtX, path: [] };
}

/** Keep at most `max` states, spread evenly by height so the search stays diverse. */
function thin(nodes: Node[], max: number): Node[] {
  if (nodes.length <= max) return nodes;
  nodes.sort((a, b) => a.s.y - b.s.y);
  const out: Node[] = [];
  for (let i = 0; i < max; i++) out.push(nodes[Math.floor((i * nodes.length) / max)]!);
  return out;
}

/** Replay a decision path through the real simulation. */
export function replay(level: Level, path: boolean[], options: Partial<SolveOptions> = {}): FlightState {
  const o = { ...DEFAULTS, ...options };
  const s = initialState(level);
  for (const hold of path) {
    for (let k = 0; k < o.decisionSteps && s.status === "flying"; k++) stepFlight(level, s, hold, o.dt);
  }
  return s;
}
