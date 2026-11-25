import { Rng } from "@bg/core";
import { advance, newRun, turn, type Cell, type Dir, type SerpentState } from "./serpent";

const MOVES: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const DIRS: Dir[] = ["up", "down", "left", "right"];

/** Cells the snake would hit on its next step, ignoring the tail that will move away. */
function blocked(s: SerpentState): Set<string> {
  const set = new Set<string>();
  const body = s.growPending === 0 && s.body.length > 1 ? s.body.slice(0, -1) : s.body;
  for (const c of body) set.add(`${c.x},${c.y}`);
  for (const c of s.spikes) set.add(`${c.x},${c.y}`);
  return set;
}

function inside(s: SerpentState, c: Cell): boolean {
  return c.x >= 0 && c.y >= 0 && c.x < s.size && c.y < s.size;
}

/**
 * Pick a direction: breadth-first search to the food through free cells. If
 * there's no path, take the safe move with the most free space around it.
 */
export function chooseDir(s: SerpentState): Dir | null {
  const head = s.body[0]!;
  const bad = blocked(s);
  const safeFirst = DIRS.filter((d) => {
    if (d === reverse(s.dir)) return false;
    const c = { x: head.x + MOVES[d][0], y: head.y + MOVES[d][1] };
    return inside(s, c) && !bad.has(`${c.x},${c.y}`);
  });
  if (safeFirst.length === 0) return null;

  // BFS from the head to the food, remembering the first step.
  const start = `${head.x},${head.y}`;
  const first = new Map<string, Dir>();
  const queue: Cell[] = [];
  for (const d of safeFirst) {
    const c = { x: head.x + MOVES[d][0], y: head.y + MOVES[d][1] };
    first.set(`${c.x},${c.y}`, d);
    queue.push(c);
  }
  const seen = new Set<string>([start, ...queue.map((c) => `${c.x},${c.y}`)]);
  while (queue.length) {
    const c = queue.shift()!;
    if (c.x === s.food.x && c.y === s.food.y) return first.get(`${c.x},${c.y}`)!;
    for (const d of DIRS) {
      const n = { x: c.x + MOVES[d][0], y: c.y + MOVES[d][1] };
      const key = `${n.x},${n.y}`;
      if (!inside(s, n) || bad.has(key) || seen.has(key)) continue;
      seen.add(key);
      first.set(key, first.get(`${c.x},${c.y}`)!);
      queue.push(n);
    }
  }
  // No path to the food: the safe move with the most reachable room.
  return safeFirst.sort((a, b) => room(s, b, bad) - room(s, a, bad))[0]!;
}

function reverse(d: Dir): Dir {
  return d === "up" ? "down" : d === "down" ? "up" : d === "left" ? "right" : "left";
}

/** Free cells reachable from one step in direction d (capped, so it stays fast). */
function room(s: SerpentState, d: Dir, bad: Set<string>): number {
  const head = s.body[0]!;
  const start = { x: head.x + MOVES[d][0], y: head.y + MOVES[d][1] };
  const seen = new Set<string>([`${start.x},${start.y}`]);
  const queue = [start];
  let count = 0;
  while (queue.length && count < 60) {
    const c = queue.shift()!;
    count++;
    for (const m of DIRS) {
      const n = { x: c.x + MOVES[m][0], y: c.y + MOVES[m][1] };
      const key = `${n.x},${n.y}`;
      if (!inside(s, n) || bad.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push(n);
    }
  }
  return count;
}

export interface RunResult {
  floor: number;
  foods: number;
  score: number;
  seconds: number;
  cause: string;
}

export type Driver = (s: SerpentState) => Dir | null;

/**
 * A weak player: heads for the food in a straight line, ignores spikes and its
 * own tail, and only reacts on about one frame in five (slow reflexes).
 */
export function noviceDriver(seed: number): Driver {
  const rng = new Rng(seed * 7919 + 13);
  return (s) => {
    if (rng.next() > 0.2) return null;
    const head = s.body[0]!;
    const dx = s.food.x - head.x;
    const dy = s.food.y - head.y;
    const horizontal: Dir = dx > 0 ? "right" : "left";
    const vertical: Dir = dy > 0 ? "down" : "up";
    const pick = dx !== 0 && (dy === 0 || rng.next() < 0.5) ? horizontal : dy !== 0 ? vertical : null;
    return pick;
  };
}

/** Play one whole run with a driver (the expert bot by default), dying when it must. Returns how far it got. */
export function playRun(seed: number, relics: SerpentState["relics"] = [], driver: Driver = chooseDir): RunResult {
  const s = newRun(seed, relics);
  const dt = 1 / 60;
  let seconds = 0;
  for (let frame = 0; frame < 60 * 600 && s.status === "playing"; frame++) {
    const d = driver(s);
    if (d) turn(s, d);
    advance(s, dt);
    seconds += dt;
  }
  return { floor: s.floor, foods: s.foodEaten, score: s.score, seconds, cause: s.cause ?? "survived" };
}
