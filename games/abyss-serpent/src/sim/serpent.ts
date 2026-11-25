/**
 * Abyss Serpent simulation: pure, deterministic, no PixiJS.
 *
 * A serpent moves one cell per tick on a grid. Swipes turn it. Eating food
 * grows it and counts towards the floor's goal. Hitting a wall, your own body
 * or a spike ends the run, unless a relic saves you. When a floor's food goal
 * is met, the next floor starts (bigger, with more spikes). Dying keeps one
 * relic for the next run.
 */
export const TUNING = {
  /** Floor size: starts at minSize and grows by one each floor up to maxSize. */
  minSize: 8,
  maxSize: 14,
  /** Food to eat on floor 1, plus this for each floor after. */
  goalStart: 3,
  goalPerFloor: 1,
  /** Spikes per floor, growing with the floor number, up to a cap. */
  spikesStart: 0,
  spikesPerFloor: 2,
  spikesMax: 18,
  /** Seconds per move, at the start and at the fastest. */
  tickStart: 0.2,
  tickMin: 0.09,
  /** Seconds per move lost per floor. */
  tickPerFloor: 0.01,
  /** Starting length. */
  startLength: 3,
  /** Points per food eaten and per floor cleared. */
  pointsPerFood: 10,
  pointsPerFloor: 50,
} as const;

export type Relic = "ballast" | "glide" | "greed";
export const RELICS: Relic[] = ["ballast", "glide", "greed"];
export const RELIC_TEXT: Record<Relic, { name: string; text: string }> = {
  ballast: { name: "Ballast", text: "Start each run one cell longer." },
  glide: { name: "Glide", text: "Survive one wall or body hit per floor." },
  greed: { name: "Greed", text: "Each food grows you by two cells." },
};

export type Dir = "up" | "down" | "left" | "right";
const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

export interface Cell {
  x: number;
  y: number;
}

export type Status = "playing" | "over";
export type Cause = "wall" | "body" | "spike";

export interface SerpentState {
  seed: number;
  rng: () => number;
  status: Status;
  cause: Cause | null;
  floor: number;
  size: number;
  /** Snake cells, head first. */
  body: Cell[];
  dir: Dir;
  /** Queued turn, applied on the next tick (so a fast double-swipe can't reverse you). */
  nextDir: Dir | null;
  food: Cell;
  spikes: Cell[];
  foodEaten: number;
  /** Food eaten on this floor, against the goal. */
  floorFood: number;
  growPending: number;
  glideLeft: number;
  relics: Relic[];
  score: number;
  /** Seconds since the last move, for the tick. */
  tickTimer: number;
  /** Set on the frame a relic or floor event happens, for sound. */
  ate: boolean;
  floorCleared: boolean;
  saved: boolean;
}

export function makeRng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function floorSize(floor: number): number {
  return Math.min(TUNING.maxSize, TUNING.minSize + floor);
}

export function floorGoal(floor: number): number {
  return TUNING.goalStart + TUNING.goalPerFloor * floor;
}

export function tickSeconds(floor: number): number {
  return Math.max(TUNING.tickMin, TUNING.tickStart - TUNING.tickPerFloor * floor);
}

/** A new run. `relics` are the relics kept from earlier deaths. */
export function newRun(seed: number, relics: Relic[] = []): SerpentState {
  const s: SerpentState = {
    seed,
    rng: makeRng(seed),
    status: "playing",
    cause: null,
    floor: 0,
    size: floorSize(0),
    body: [],
    dir: "right",
    nextDir: null,
    food: { x: 0, y: 0 },
    spikes: [],
    foodEaten: 0,
    floorFood: 0,
    growPending: 0,
    glideLeft: 0,
    relics,
    score: 0,
    tickTimer: 0,
    ate: false,
    floorCleared: false,
    saved: false,
  };
  const mid = Math.floor(s.size / 2);
  const length = TUNING.startLength + (relics.includes("ballast") ? 1 : 0);
  s.body = Array.from({ length }, (_, i) => ({ x: mid - i, y: mid }));
  startFloor(s);
  return s;
}

/** Set up spikes and the first food for the current floor. */
function startFloor(s: SerpentState): void {
  s.size = floorSize(s.floor);
  s.floorFood = 0;
  s.glideLeft = s.relics.includes("glide") ? 1 : 0;
  s.dir = "right";
  s.nextDir = null;
  s.tickTimer = 0;
  const count = Math.min(TUNING.spikesMax, TUNING.spikesStart + TUNING.spikesPerFloor * s.floor);
  s.spikes = [];
  // Spikes avoid the snake and its path to the middle of the board.
  let guard = 0;
  while (s.spikes.length < count && guard++ < 1000) {
    const c = { x: Math.floor(s.rng() * s.size), y: Math.floor(s.rng() * s.size) };
    if (occupied(s, c) || nearHead(s, c)) continue;
    s.spikes.push(c);
  }
  placeFood(s);
}

function nearHead(s: SerpentState, c: Cell): boolean {
  const h = s.body[0]!;
  return Math.abs(c.x - h.x) + Math.abs(c.y - h.y) <= 2;
}

function occupied(s: SerpentState, c: Cell): boolean {
  return s.body.some((b) => b.x === c.x && b.y === c.y) || s.spikes.some((p) => p.x === c.x && p.y === c.y);
}

/** Food goes on a free cell, not right next to the head if there's a choice. */
function placeFood(s: SerpentState): void {
  for (let tries = 0; tries < 2000; tries++) {
    const c = { x: Math.floor(s.rng() * s.size), y: Math.floor(s.rng() * s.size) };
    if (occupied(s, c)) continue;
    s.food = c;
    if (!nearHead(s, c) || tries > 200) return;
  }
  // Almost no room left: take the first free cell.
  for (let y = 0; y < s.size; y++)
    for (let x = 0; x < s.size; x++) {
      const c = { x, y };
      if (!occupied(s, c)) {
        s.food = c;
        return;
      }
    }
}

/** Turn the serpent. Can't reverse onto its own neck. */
export function turn(s: SerpentState, dir: Dir): void {
  if (s.status !== "playing") return;
  if (dir === OPPOSITE[s.dir]) return;
  s.nextDir = dir;
}

/** Move the serpent one cell (one tick). */
export function tick(s: SerpentState): void {
  if (s.status !== "playing") return;
  s.ate = false;
  s.floorCleared = false;
  s.saved = false;
  if (s.nextDir) {
    s.dir = s.nextDir;
    s.nextDir = null;
  }
  const [dx, dy] = DIRS[s.dir];
  const head = s.body[0]!;
  const next = { x: head.x + dx, y: head.y + dy };

  if (next.x < 0 || next.y < 0 || next.x >= s.size || next.y >= s.size) return hit(s, "wall");
  if (s.spikes.some((p) => p.x === next.x && p.y === next.y)) return hit(s, "spike");
  // The tail moves out of the way unless we are growing, so stepping onto it is safe then.
  const tailFree = s.growPending === 0 && s.body.length > 1;
  const body = tailFree ? s.body.slice(0, -1) : s.body;
  if (body.some((b) => b.x === next.x && b.y === next.y)) return hit(s, "body");

  s.body.unshift(next);
  if (s.growPending > 0) s.growPending--;
  else s.body.pop();

  if (next.x === s.food.x && next.y === s.food.y) {
    s.ate = true;
    s.foodEaten++;
    s.floorFood++;
    s.score += TUNING.pointsPerFood;
    s.growPending += s.relics.includes("greed") ? 2 : 1;
    if (s.floorFood >= floorGoal(s.floor)) {
      s.floor++;
      s.score += TUNING.pointsPerFloor;
      s.floorCleared = true;
      startFloor(s);
    } else {
      placeFood(s);
    }
  }
}

/** A wall, body or spike hit: glide saves you once per floor. */
function hit(s: SerpentState, cause: Cause): void {
  if (cause !== "spike" && s.glideLeft > 0) {
    s.glideLeft--;
    s.saved = true;
    // Bounce back into the board: stay put this tick.
    return;
  }
  s.status = "over";
  s.cause = cause;
}

/** Advance real time by dt, ticking the serpent at the floor's pace. */
export function advance(s: SerpentState, dt: number): void {
  if (s.status !== "playing") return;
  s.tickTimer += dt;
  const period = tickSeconds(s.floor);
  while (s.tickTimer >= period && s.status === "playing") {
    s.tickTimer -= period;
    tick(s);
  }
}

/** The relic kept when this run ends: a random one not yet owned, or none if you have them all. */
export function relicOnDeath(s: SerpentState): Relic | null {
  const unowned = RELICS.filter((r) => !s.relics.includes(r));
  if (unowned.length === 0) return null;
  return unowned[Math.floor(s.rng() * unowned.length)]!;
}
