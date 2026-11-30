import { botCommand } from "./bot";
import { initialState, score, stepOrbit, type Command, type OrbitState, type WorldRules } from "./orbit";

/**
 * Player personas for agentic playtesting. Each persona is the look-ahead bot
 * with human limits: it reacts to the state from `reactionSeconds` ago, and
 * on each decision it misses with probability `missRate` (it just holds
 * course). Not a substitute for a person's feel, but it gives a spread of
 * skill levels to check pacing against.
 */
export interface Persona {
  name: string;
  reactionSeconds: number;
  /** Time between presses: a person taps once, then looks again. */
  thinkSeconds: number;
  missRate: number;
}

export const PERSONAS: Persona[] = [
  { name: "novice", reactionSeconds: 0.35, thinkSeconds: 0.5, missRate: 0.15 },
  { name: "average", reactionSeconds: 0.2, thinkSeconds: 0.35, missRate: 0.05 },
  { name: "expert", reactionSeconds: 0.1, thinkSeconds: 0.25, missRate: 0 },
];

const DT = 1 / 60;
const MAX_SECONDS = 600;

/** Small deterministic PRNG so a seed always replays the same run. */
function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RunResult {
  seconds: number;
  cause: string;
  hops: number;
  /** Stardust picked up (the shop currency). */
  dust: number;
  score: number;
  /** Seconds on the outer ring. */
  outerSeconds: number;
  /** Run time when the first satellite, laser gate or black hole appeared (Infinity if none did). */
  firstHazardSeconds: number;
}

/** Play one full run as `persona` on `seed`, returning how long it lasted. */
export function playRun(persona: Persona, seed: number, rules?: WorldRules): RunResult {
  const s: OrbitState = initialState(seed, rules);
  const random = rng(seed * 7919 + persona.name.length);
  const delayFrames = Math.round(persona.reactionSeconds / DT);
  const thinkFrames = Math.round(persona.thinkSeconds / DT);
  const history: OrbitState[] = [];
  let command: Command = 0;
  let firstHazard = Infinity;

  for (let frame = 0; frame < MAX_SECONDS * 60 && s.status === "playing"; frame++) {
    // Snapshot what the bot reads. The Rng class is not cloned (the bot never uses it).
    history.push({ ...s, hazards: s.hazards.map((h) => ({ ...h })), dust: s.dust.map((d) => ({ ...d })) });
    if (history.length > delayFrames + 1) history.shift();
    // One press per decision, then the persona waits. Decisions use the
    // delayed view, and a miss means no press at that decision.
    if (frame % thinkFrames === 0) {
      const seen = history[0]!;
      command = random() >= persona.missRate ? botCommand(seen) : 0;
    } else {
      command = 0;
    }
    stepOrbit(s, command, DT);
    if (firstHazard === Infinity && s.hazards.some((h) => h.kind === "satellite" || h.kind === "gate" || h.kind === "hole")) firstHazard = s.time;
  }
  return { seconds: s.time, cause: s.cause ?? "survived", hops: s.hops, dust: s.dustCollected, score: score(s), outerSeconds: s.ringTime[2]!, firstHazardSeconds: firstHazard };
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid]!;
  return sorted.length % 2 ? hi : (sorted[mid - 1]! + hi) / 2;
}

