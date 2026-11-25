import { drop, initialStack, step, sweepSpeed, type StackState } from "./stack";

/**
 * Player personas for headless playtesting. Each persona sees the game
 * `reactionSeconds` late. Experts extrapolate where the block will be; novices
 * drop where they last saw it. On each frame the persona may miss its window
 * with probability `missRate`, which means it doesn't drop at all.
 */
export interface Persona {
  name: string;
  reactionSeconds: number;
  /** Extrapolate the delayed position forward by the reaction time. */
  predict: boolean;
  /** Drop when the block is within this many px of the block below (plus frame slack). */
  aimTol: number;
  /** Each decision is off by up to this many px (human aim error). */
  aimError: number;
  missRate: number;
}

export const PERSONAS: Persona[] = [
  { name: "novice", reactionSeconds: 0.35, predict: false, aimTol: 28, aimError: 24, missRate: 0.1 },
  { name: "average", reactionSeconds: 0.2, predict: true, aimTol: 14, aimError: 10, missRate: 0.03 },
  { name: "expert", reactionSeconds: 0.1, predict: true, aimTol: 5, aimError: 4, missRate: 0 },
];

const DT = 1 / 60;

/**
 * Dev-only autopilot: drops when the block is near the centre of the block
 * below, with the same frame slack as the personas. Used to exercise the
 * game's perfect and cut paths in a headless browser.
 */
export function autopilotShouldDrop(s: StackState): boolean {
  const top = s.blocks[s.blocks.length - 1]!;
  const centre = (top.left + top.right) / 2;
  return Math.abs(s.x - centre) <= Math.max(5, (sweepSpeed(s) * DT) / 2);
}
const MAX_SECONDS = 300;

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
  score: number;
  height: number;
  perfects: number;
  seconds: number;
}

/** Play one full run as `persona` on `seed`. */
export function playRun(persona: Persona, seed: number): RunResult {
  const s: StackState = initialStack(seed);
  const random = rng(seed * 7919 + persona.name.length);
  const delayFrames = Math.round(persona.reactionSeconds / DT);
  const history: { x: number; dir: 1 | -1; speed: number; center: number }[] = [];
  // After a drop the next block is new: the persona can't have seen it yet, so it waits out its reaction time.
  let blindUntil = 0;

  for (let frame = 0; frame < MAX_SECONDS * 60 && s.status === "playing"; frame++) {
    const top = s.blocks[s.blocks.length - 1]!;
    history.push({ x: s.x, dir: s.dir, speed: sweepSpeed(s), center: (top.left + top.right) / 2 });
    if (history.length > delayFrames + 1) history.shift();

    if (frame < blindUntil || history.length <= delayFrames) {
      step(s, DT);
      continue;
    }
    const seen = history[0]!;
    // Where the bot thinks the block is now.
    const aimOff = (random() * 2 - 1) * persona.aimError;
    const at = (persona.predict ? seen.x + seen.dir * seen.speed * persona.reactionSeconds : seen.x) + aimOff;
    // Frame slack: the block moves this far in one frame, so a window smaller than that can be skipped.
    const slack = (seen.speed * DT) / 2;
    if (Math.abs(at - seen.center) <= Math.max(persona.aimTol, slack) && random() >= persona.missRate) {
      drop(s);
      if (s.status !== "playing") break;
      history.length = 0;
      blindUntil = frame + delayFrames;
    }
    step(s, DT);
  }
  return { score: s.score, height: s.blocks.length - 1, perfects: s.perfects, seconds: s.time };
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid]!;
  return sorted.length % 2 ? hi : (sorted[mid - 1]! + hi) / 2;
}
