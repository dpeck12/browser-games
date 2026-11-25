import { columnAt, command, initialRun, step, TUNING, type RunState } from "./run";

/**
 * Player personas for headless playtesting. Each one sees its own position
 * `reactionSeconds` late and looks `lookahead` columns ahead. Every
 * `thinkSeconds` it may press once, and it misses that press with probability
 * `missRate`.
 */
export interface Persona {
  name: string;
  reactionSeconds: number;
  lookahead: number;
  thinkSeconds: number;
  missRate: number;
}

export const PERSONAS: Persona[] = [
  { name: "novice", reactionSeconds: 0.35, lookahead: 2, thinkSeconds: 0.35, missRate: 0.1 },
  { name: "average", reactionSeconds: 0.2, lookahead: 4, thinkSeconds: 0.2, missRate: 0.03 },
  { name: "expert", reactionSeconds: 0.1, lookahead: 7, thinkSeconds: 0.1, missRate: 0 },
];

const DT = 1 / 60;
const MAX_SECONDS = 300;

/** A lane is safe for a column if it has a roof and no bat. */
function safe(s: RunState, c: number, lane: number): boolean {
  const col = columnAt(s, c);
  return col.roof[lane]! && !col.bat[lane]!;
}

/** The lane the persona wants, from what it saw at column `fromColumn`. */
export function wantedLane(s: RunState, fromColumn: number, lane: number, lookahead: number): number {
  // Look as far ahead as the lanes allow: if no lane is safe that far, shorten the look until one is.
  for (let depth = lookahead; depth >= 0; depth--) {
    let best = -1;
    for (let l = 0; l < TUNING.lanes; l++) {
      let ok = true;
      for (let c = fromColumn; c <= fromColumn + depth; c++) {
        if (!safe(s, c, l)) {
          ok = false;
          break;
        }
      }
      if (ok && (best < 0 || Math.abs(l - lane) < Math.abs(best - lane))) best = l;
    }
    if (best >= 0) return best;
  }
  // The path lane of this column is always safe.
  return columnAt(s, fromColumn).path;
}

/**
 * Dev-only autopilot for the live game: each frame, hop or drop toward the
 * lane the expert persona wants. No reaction delay, so it's a demo, not a test.
 */
export function autopilotAction(s: RunState): -1 | 0 | 1 {
  const want = wantedLane(s, Math.floor(s.x), s.lane, 7);
  if (want < s.lane) return -1;
  if (want > s.lane) return 1;
  return 0;
}

export interface RunResult {
  columns: number;
  moons: number;
  score: number;
  seconds: number;
  cause: string;
}

/** Play one full run as `persona` on `seed`. */
export function playRun(persona: Persona, seed: number): RunResult {
  const s = initialRun(seed);
  const delayFrames = Math.round(persona.reactionSeconds / DT);
  const thinkFrames = Math.round(persona.thinkSeconds / DT);
  const history: { x: number; lane: number }[] = [];
  let rngState = seed * 7919 + persona.name.length || 1;
  const random = () => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  for (let frame = 0; frame < MAX_SECONDS * 60 && s.status === "playing"; frame++) {
    history.push({ x: s.x, lane: s.lane });
    if (history.length > delayFrames + 1) history.shift();

    if (frame % thinkFrames === 0 && history.length > delayFrames) {
      // The world is seen late, but the player always knows their own lane.
      const seen = history[0]!;
      const want = wantedLane(s, Math.floor(seen.x), s.lane, persona.lookahead);
      if (random() >= persona.missRate) {
        if (want < s.lane) command(s, -1);
        else if (want > s.lane) command(s, 1);
      }
    }
    step(s, DT);
  }
  return { columns: Math.floor(s.x), moons: s.moons, score: s.score, seconds: s.time, cause: s.cause ?? "survived" };
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid]!;
  return sorted.length % 2 ? hi : (sorted[mid - 1]! + hi) / 2;
}
