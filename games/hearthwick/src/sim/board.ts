import { Rng } from "@bg/core";

/**
 * Hearthwick board rules. Pure logic: no Pixi, no DOM, no clock. A move (swap) is applied in one call and returns the whole
 * cascade as a list of steps, so the scene can animate it at any frame rate without changing the outcome (design doc 5.1).
 * Refills draw from the state's own Rng in a fixed order (column left to right, bottom to top), so one seed and one list of
 * swaps always give one board.
 */

export const COLS = 7;
export const ROWS = 7;
export const CELLS = COLS * ROWS;

/** Tile kinds are 0 to 5 (Log, Wool, Loaf, Slate, Pine, Berry). The rest are not tiles. */
export const MAX_KINDS = 6;
export const EMPTY = -1;
export const LANTERN = 6;
export const DRIFT = 7;

/** Bonus tiles. A rope clears the row or column of the line that made it. */
export const NONE = 0;
export const ROPE_ROW = 1;
export const ROPE_COL = 2;
export const BELL = 3;
export const HEARTH = 4;
export type Bonus = 0 | 1 | 2 | 3 | 4;

export const POINTS_PER_TILE = 10;
/** Drift (a blocked cell) is cleared by this many separate steps that clear something next to it. */
export const DRIFT_HITS = 2;
/** A frozen tile thaws after this many separate steps that clear something next to it (or hit it with a bonus). */
export const FROST_HITS = 2;

export type Goal = { type: "collect"; kind: number; n: number } | { type: "thaw"; n: number } | { type: "lantern"; n: number };

export type Plant = "rope" | "bell" | "hearth" | "combo";

/** Lucky tile (variable reward): clearing it pays 2 moves or 5 Kindling. Never needed to win. */
export const LUCKY_NONE = 0;
export const LUCKY_MOVES_KIND = 1;
export const LUCKY_KINDLING_KIND = 2;
export const LUCKY_MOVES = 2;
export const LUCKY_KINDLING = 5;

export interface LevelDef {
  /** 1 to 36. 0 for the daily board. */
  id: number;
  /** Tile kinds in play (4 to 6). */
  kinds: number;
  moves: number;
  goals: Goal[];
  /** Cells that start under frost. */
  frost: number[];
  /** Cells that start as drift. */
  drift: number[];
  /** Cells that start as lanterns (top rows). */
  lanterns: number[];
  seed: number;
  /** A teaching board: a forced bonus-tile swap is set up in the bottom rows. */
  plant?: Plant;
}

export type Status = "playing" | "won" | "lost";

export interface State {
  level: LevelDef;
  rng: Rng;
  kind: Int8Array;
  bonus: Uint8Array;
  frost: Uint8Array;
  /** Lucky marks (LUCKY_*), carried with their tile. All zero unless the scene placed one (sim/lucky.ts). */
  lucky: Uint8Array;
  driftHp: Uint8Array;
  movesLeft: number;
  score: number;
  progress: number[];
  status: Status;
  /** Running totals for the meta layer. */
  stats: Stats;
  /** Reshuffles in a row with no move between them. Three means the board cannot be saved. */
  reshuffles: number;
}

export interface Stats {
  matches: number;
  bestCascade: number;
  ropes: number;
  bells: number;
  hearths: number;
  moves: number;
  /** Two bonus tiles swapped together. */
  combos: number;
  luckyKindling: number;
}

export const idx = (x: number, y: number): number => y * COLS + x;
export const xOf = (i: number): number => i % COLS;
export const yOf = (i: number): number => Math.floor(i / COLS);

export const isTile = (k: number): boolean => k >= 0 && k < MAX_KINDS;

/** What a swap or a step can ask the board to show. See Step. */
export interface Step {
  /** 1 for the first scoring step of a move, then 2, 3 ... 0 for a lantern leaving the board. */
  cascade: number;
  cleared: number[];
  /** Bonus tiles that went off in this step. */
  fired: { i: number; bonus: Bonus }[];
  /** Bonus tiles made in this step (the cell stays, its tile becomes the bonus). */
  made: { i: number; bonus: Bonus }[];
  /** Frozen cells hit this step (each loses one layer). */
  frostHit: number[];
  /** Of those, the ones that reached no layers left. */
  thawed: number[];
  driftHit: number[];
  driftGone: number[];
  moves: { from: number; to: number }[];
  /** `fromRow` is a row above the board (negative) where the new tile starts falling from. */
  spawns: { to: number; kind: number; fromRow: number }[];
  gain: number;
  mult: number;
  /** Name of the two-bonus combo that opened this move ("" if none). Only on the first step. */
  combo: string;
  /** Lucky tiles cleared this step and what each paid (LUCKY_*). */
  lucky: { i: number; reward: number }[];
}

export interface MoveResult {
  valid: boolean;
  a: number;
  b: number;
  steps: Step[];
  gain: number;
  /** True when the board had no valid swap afterwards and was reshuffled (the scene shows "Shuffling"). */
  reshuffled: boolean;
  /** Counters the meta layer reads. */
  delta: { tiles: number; bestCascade: number; ropes: number; bells: number; hearths: number; combos: number; luckyKindling: number };
}

const emptyDelta = (): MoveResult["delta"] => ({ tiles: 0, bestCascade: 0, ropes: 0, bells: 0, hearths: 0, combos: 0, luckyKindling: 0 });

export const multiplier = (cascade: number): number => 1 + 0.5 * (Math.max(1, cascade) - 1);

export function cloneState(s: State): State {
  return {
    ...s,
    rng: Object.assign(Object.create(Object.getPrototypeOf(s.rng)) as Rng, s.rng),
    kind: s.kind.slice(),
    bonus: s.bonus.slice(),
    frost: s.frost.slice(),
    lucky: s.lucky.slice(),
    driftHp: s.driftHp.slice(),
    progress: s.progress.slice(),
    stats: { ...s.stats },
  };
}

// --- creating a board --------------------------------------------------------------------------------------------------

/** A seed for a run of a level. The level's own seed gives the fixed board a player sees. */
export function newLevel(def: LevelDef, seed: number = def.seed): State {
  const rng = new Rng(seed);
  const s: State = {
    level: def,
    rng,
    kind: new Int8Array(CELLS),
    bonus: new Uint8Array(CELLS),
    frost: new Uint8Array(CELLS),
    lucky: new Uint8Array(CELLS),
    driftHp: new Uint8Array(CELLS),
    movesLeft: def.moves,
    score: 0,
    progress: def.goals.map(() => 0),
    status: "playing",
    stats: { matches: 0, bestCascade: 0, ropes: 0, bells: 0, hearths: 0, moves: 0, combos: 0, luckyKindling: 0 },
    reshuffles: 0,
  };
  const locked = new Set<number>();
  for (let attempt = 0; attempt < 500; attempt++) {
    s.kind.fill(EMPTY);
    s.bonus.fill(0);
    s.frost.fill(0);
    s.driftHp.fill(0);
    locked.clear();
    for (const i of def.drift) {
      s.kind[i] = DRIFT;
      s.driftHp[i] = DRIFT_HITS;
      locked.add(i);
    }
    for (const i of def.lanterns) {
      if (s.kind[i] === DRIFT) continue;
      s.kind[i] = LANTERN;
      locked.add(i);
    }
    if (def.plant) plant(s, def.plant, locked);
    for (let i = 0; i < CELLS; i++) if (s.kind[i] === EMPTY) s.kind[i] = rng.int(0, def.kinds - 1);
    // Re-roll cells that sit in a ready-made run (not the planted ones), until none is left.
    for (let guard = 0; guard < 200; guard++) {
      const runs = findRuns(s);
      if (runs.length === 0) break;
      for (const r of runs) {
        const free = r.cells.filter((c) => !locked.has(c));
        const c = free.length > 0 ? rng.pick(free) : rng.pick(r.cells);
        s.kind[c] = rng.int(0, def.kinds - 1);
      }
    }
    if (findRuns(s).length > 0) continue;
    for (const i of def.frost) if (isTile(s.kind[i]!) && !locked.has(i)) s.frost[i] = FROST_HITS;
    if (validSwaps(s).length > 0) return s;
  }
  throw new Error(`Hearthwick level ${def.id}: no playable start board`);
}

/** Cells (x, y) and kind offsets of a planted lesson: tiles of kind `k` set so that one swap makes the bonus. */
function plant(s: State, what: Plant, locked: Set<number>): void {
  const k = 0;
  const other = 1;
  const put = (x: number, y: number, kind: number): void => {
    s.kind[idx(x, y)] = kind;
    locked.add(idx(x, y));
  };
  if (what === "rope") {
    // A A X A, with an A above X: swapping X down makes four in a row.
    put(0, 5, k); put(1, 5, k); put(2, 5, other); put(3, 5, k); put(2, 4, k);
    put(2, 6, other); put(1, 6, other); put(3, 6, other + 1);
  } else if (what === "bell") {
    // Two across, two down, and one A beside the corner: swapping it in makes an L of five.
    put(0, 5, k); put(1, 5, k); put(2, 5, other); put(3, 5, k); put(2, 3, k); put(2, 4, k);
    put(2, 6, other + 1);
  } else if (what === "combo") {
    // A rope and a bell side by side: swapping them makes the Rope+Bell band.
    const set = (x: number, y: number, kind: number, bonus: Bonus): void => {
      put(x, y, kind);
      s.bonus[idx(x, y)] = bonus;
    };
    set(2, 5, k, ROPE_ROW);
    set(3, 5, other, BELL);
    put(1, 5, other + 1); put(4, 5, k + 2); put(2, 6, k + 2); put(3, 6, other + 1); put(2, 4, other + 1); put(3, 4, k + 2);
  } else {
    // A A X A A, with an A above X: five in a row.
    put(0, 5, k); put(1, 5, k); put(2, 5, other); put(3, 5, k); put(4, 5, k); put(2, 4, k);
    put(2, 6, other + 1);
  }
}

// --- finding matches ----------------------------------------------------------------------------------------------------

export interface Run {
  cells: number[];
  dir: "h" | "v";
  kind: number;
}

/** A tile that can be part of a match: a plain kind, not frozen, not a Hearth. */
function matchable(s: State, i: number): boolean {
  return isTile(s.kind[i]!) && s.frost[i] === 0 && s.bonus[i] !== HEARTH;
}

export function findRuns(s: State): Run[] {
  const runs: Run[] = [];
  for (let y = 0; y < ROWS; y++) {
    let x = 0;
    while (x < COLS) {
      const i = idx(x, y);
      if (!matchable(s, i)) {
        x++;
        continue;
      }
      let e = x;
      while (e + 1 < COLS && matchable(s, idx(e + 1, y)) && s.kind[idx(e + 1, y)] === s.kind[i]) e++;
      if (e - x >= 2) runs.push({ cells: range(x, e).map((cx) => idx(cx, y)), dir: "h", kind: s.kind[i]! });
      x = e + 1;
    }
  }
  for (let x = 0; x < COLS; x++) {
    let y = 0;
    while (y < ROWS) {
      const i = idx(x, y);
      if (!matchable(s, i)) {
        y++;
        continue;
      }
      let e = y;
      while (e + 1 < ROWS && matchable(s, idx(x, e + 1)) && s.kind[idx(x, e + 1)] === s.kind[i]) e++;
      if (e - y >= 2) runs.push({ cells: range(y, e).map((cy) => idx(x, cy)), dir: "v", kind: s.kind[i]! });
      y = e + 1;
    }
  }
  return runs;
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, k) => a + k);

// --- swaps -------------------------------------------------------------------------------------------------------------

export function adjacent(a: number, b: number): boolean {
  return Math.abs(xOf(a) - xOf(b)) + Math.abs(yOf(a) - yOf(b)) === 1;
}

/** A tile the player may move: a tile, not frozen. */
export function movable(s: State, i: number): boolean {
  return isTile(s.kind[i]!) && s.frost[i] === 0;
}

function swapCells(s: State, a: number, b: number): void {
  for (const arr of [s.kind, s.bonus, s.frost, s.lucky] as const) {
    const t = arr[a]!;
    arr[a] = arr[b]!;
    arr[b] = t;
  }
}

/** Would swapping a and b be accepted: both movable, and it makes a match or uses a bonus tile. Does not change the state. */
export function swapWorks(s: State, a: number, b: number): boolean {
  if (!adjacent(a, b) || !movable(s, a) || !movable(s, b)) return false;
  if (s.bonus[a] !== NONE || s.bonus[b] !== NONE) return true;
  swapCells(s, a, b);
  const ok = findRuns(s).length > 0;
  swapCells(s, a, b);
  return ok;
}

/** Every swap that works, as [a, b] with b to the right of or below a. */
export function validSwaps(s: State): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const a = idx(x, y);
      if (x + 1 < COLS && swapWorks(s, a, idx(x + 1, y))) out.push([a, idx(x + 1, y)]);
      if (y + 1 < ROWS && swapWorks(s, a, idx(x, y + 1))) out.push([a, idx(x, y + 1)]);
    }
  }
  return out;
}

/**
 * The cells a swap would clear straight away (no refills, so no randomness): the runs it makes, plus what a bonus tile in the
 * swap would hit. Bonus tiles caught inside a run are not followed. The greedy bot and the hint use it.
 */
export function quickCells(s: State, a: number, b: number): Set<number> {
  swapCells(s, a, b);
  const cells = new Set<number>();
  for (const r of findRuns(s)) for (const c of r.cells) cells.add(c);
  const combo = comboCells(s, a, b);
  if (combo) for (const t of combo.cells) if (isTile(s.kind[t]!)) cells.add(t);
  for (const c of [a, b]) {
    const bonus = s.bonus[c] as Bonus;
    if (bonus === NONE) continue;
    if (bonus === HEARTH) {
      const partner = c === a ? b : a;
      const k = s.kind[partner]!;
      for (let i = 0; i < CELLS; i++) if (s.kind[i] === k) cells.add(i);
      cells.add(c);
    } else for (const t of bonusReach(s, c, bonus)) if (isTile(s.kind[t]!)) cells.add(t);
  }
  swapCells(s, a, b);
  return cells;
}

/** How many bonus tiles (rope, bell, hearth) a swap would make, counting the runs it creates now. The smart bot uses it. */
export function bonusesMade(s: State, a: number, b: number): number {
  swapCells(s, a, b);
  const n = makeBonuses(findRuns(s), [a, b]).size;
  swapCells(s, a, b);
  return n;
}

/** How many tiles a swap would clear straight away. */
export const quickClear = (s: State, a: number, b: number): number => quickCells(s, a, b).size;

// --- applying a move ---------------------------------------------------------------------------------------------------

/**
 * Swap two cells. An invalid swap changes nothing and costs no move. A valid one spends a move, clears, refills and cascades
 * until the board is still, then checks the goals.
 */
export function applySwap(s: State, a: number, b: number): MoveResult {
  const none: MoveResult = { valid: false, a, b, steps: [], gain: 0, reshuffled: false, delta: emptyDelta() };
  if (s.status !== "playing" || s.movesLeft <= 0 || !swapWorks(s, a, b)) return none;
  const hearthA = s.bonus[a] === HEARTH;
  const hearthB = s.bonus[b] === HEARTH;
  swapCells(s, a, b);
  s.movesLeft--;
  s.stats.moves++;
  s.reshuffles = 0;
  const run = beginMove(s, a, b);

  // The first blast, if a bonus tile was swapped. Positions are after the swap.
  const first: number[] = [];
  let hearthKind = -1;
  if (hearthA || hearthB) {
    // The Hearth sits at b if it was a, and at a if it was b. Its partner's kind is cleared.
    const hearthCell = hearthA ? b : a;
    const partner = hearthA ? a : b;
    first.push(hearthCell);
    hearthKind = s.bonus[partner] === HEARTH ? -2 : s.kind[partner]!;
  } else {
    for (const c of [a, b]) if (s.bonus[c] === ROPE_ROW || s.bonus[c] === ROPE_COL || s.bonus[c] === BELL) first.push(c);
    const combo = comboCells(s, a, b);
    if (combo) {
      first.push(...combo.cells);
      run.combo = combo.name;
      run.combos++;
    }
  }
  if (first.length > 0) {
    const cells = new Set(first);
    if (hearthKind === -2) {
      for (let i = 0; i < CELLS; i++) if (movable(s, i)) cells.add(i);
      run.combo = "Clean sweep";
      run.combos++;
    } else if (hearthKind >= 0) {
      // A Hearth with a rope or a bell: every tile of the colour becomes that bonus tile, and they all go off.
      const partnerBonus = s.bonus[hearthA ? a : b] as Bonus;
      const special = partnerBonus === ROPE_ROW || partnerBonus === ROPE_COL || partnerBonus === BELL;
      for (let i = 0; i < CELLS; i++) {
        if (s.kind[i] !== hearthKind) continue;
        cells.add(i);
        if (special && s.frost[i] === 0) s.bonus[i] = partnerBonus === BELL ? BELL : xOf(i) % 2 === 0 ? ROPE_ROW : ROPE_COL;
      }
      if (special) {
        run.combo = "Colour storm";
        run.combos++;
      }
    }
    if (hearthA || hearthB) {
      // The swapped Hearth clears its partner's kind, not its own: it goes off here, so it must not fire again in the step.
      s.bonus[first[0]!] = NONE;
      run.hearths++;
    }
    doStep(s, run, [...cells], new Map());
  }
  settle(s, run, [a, b]);
  return finishMove(s, run, a, b);
}

/** Booster: the mallet clears one tile (a frozen tile thaws instead). Costs Kindling, not a move. */
export function applyMallet(s: State, cell: number): MoveResult {
  const none: MoveResult = { valid: false, a: cell, b: cell, steps: [], gain: 0, reshuffled: false, delta: emptyDelta() };
  if (s.status !== "playing" || !isTile(s.kind[cell]!)) return none;
  s.reshuffles = 0;
  const run = beginMove(s, cell, cell);
  doStep(s, run, [cell], new Map());
  settle(s, run, []);
  return finishMove(s, run, cell, cell);
}

/** Booster: reshuffle the board. Costs Kindling, not a move. */
export function applyShuffle(s: State): boolean {
  if (s.status !== "playing") return false;
  s.reshuffles = 0;
  return reshuffle(s);
}

/** Booster: three more moves. A lost level that was only out of moves comes back to life. */
export function addMoves(s: State, n = 3): void {
  s.movesLeft += n;
  if (s.status === "lost") s.status = "playing";
}

interface Run0 {
  steps: Step[];
  cascade: number;
  gain: number;
  tiles: number;
  ropes: number;
  bells: number;
  hearths: number;
  combos: number;
  luckyKindling: number;
  /** Combo name waiting for the first step to carry it. */
  combo: string;
}

function beginMove(_s: State, _a: number, _b: number): Run0 {
  return { steps: [], cascade: 0, gain: 0, tiles: 0, ropes: 0, bells: 0, hearths: 0, combos: 0, luckyKindling: 0, combo: "" };
}

/**
 * Two rope or bell tiles swapped together (cells read after the swap, `at` is where the second one landed):
 * rope + rope clears a cross, rope + bell a three-wide band of rows and columns, bell + bell a 5 x 5 block.
 */
export function comboCells(s: State, a: number, b: number): { name: string; cells: number[] } | null {
  if (!isBonusLine(s.bonus[a] as Bonus) || !isBonusLine(s.bonus[b] as Bonus)) return null;
  const bells = Number(s.bonus[a] === BELL) + Number(s.bonus[b] === BELL);
  const x = xOf(b);
  const y = yOf(b);
  const cells: number[] = [];
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      const dx = Math.abs(cx - x);
      const dy = Math.abs(cy - y);
      const hit = bells === 2 ? dx <= 2 && dy <= 2 : dx <= bells || dy <= bells;
      if (hit) cells.push(idx(cx, cy));
    }
  }
  return { name: bells === 2 ? "Big blast" : bells === 1 ? "Triple band" : "Cross blast", cells };
}

const isBonusLine = (b: Bonus): boolean => b === ROPE_ROW || b === ROPE_COL || b === BELL;

/** Cascade: runs of three or more, over and over, until the board holds none. `hint` are the cells the player moved. */
function settle(s: State, run: Run0, hint: number[]): void {
  let first = true;
  for (let guard = 0; guard < 60; guard++) {
    const runs = findRuns(s);
    if (runs.length === 0) break;
    const made = makeBonuses(runs, first ? hint : []);
    const cleared = new Set<number>();
    for (const r of runs) for (const c of r.cells) if (!made.has(c)) cleared.add(c);
    doStep(s, run, [...cleared], made);
    first = false;
  }
}

function makeBonuses(runs: Run[], hint: number[]): Map<number, Bonus> {
  const made = new Map<number, Bonus>();
  const used = new Set<Run>();
  const pos = (r: Run, from: number): number => {
    const h = r.cells.find((c) => hint.includes(c));
    return h !== undefined ? h : r.cells[from]!;
  };
  // An L or a T: a row run and a column run of one kind that share a cell.
  for (const h of runs.filter((r) => r.dir === "h")) {
    for (const v of runs.filter((r) => r.dir === "v" && r.kind === h.kind)) {
      const shared = h.cells.find((c) => v.cells.includes(c));
      if (shared === undefined || used.has(h) || used.has(v)) continue;
      made.set(shared, BELL);
      used.add(h);
      used.add(v);
    }
  }
  for (const r of runs) {
    if (used.has(r) || r.cells.length < 4) continue;
    const at = pos(r, r.cells.length >= 5 ? 2 : 1);
    if (made.has(at)) continue;
    made.set(at, r.cells.length >= 5 ? HEARTH : r.dir === "h" ? ROPE_ROW : ROPE_COL);
  }
  return made;
}

/**
 * One clearing step: remove `seeds` (and everything a bonus tile among them takes with it), thaw and chip drift next to the
 * cleared cells, update the goals, then let tiles fall, spawn new ones and send lanterns off the bottom row.
 */
function doStep(s: State, run: Run0, seeds: number[], made: Map<number, Bonus>): void {
  const cascade = run.cascade + 1;
  const mult = multiplier(cascade);
  const cleared = new Set<number>();
  const fired: { i: number; bonus: Bonus }[] = [];
  const frostHit = new Set<number>();
  const driftHit = new Set<number>();
  const queue = [...seeds];
  const seen = new Set<number>();
  while (queue.length > 0) {
    const c = queue.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    const k = s.kind[c]!;
    if (k === DRIFT) {
      driftHit.add(c);
      continue;
    }
    if (!isTile(k)) continue;
    if (s.frost[c] !== 0) {
      frostHit.add(c);
      continue;
    }
    if (made.has(c)) continue;
    cleared.add(c);
    const bonus = s.bonus[c] as Bonus;
    if (bonus !== NONE) {
      fired.push({ i: c, bonus });
      for (const t of bonusReach(s, c, bonus)) queue.push(t);
    }
  }
  // Frost and drift next to what was cleared.
  for (const c of cleared) {
    for (const n of neighbours(c)) {
      if (s.frost[n] !== 0 && !cleared.has(n)) frostHit.add(n);
      if (s.kind[n] === DRIFT) driftHit.add(n);
    }
  }
  const thawed: number[] = [];
  for (const c of frostHit) if ((s.frost[c] ?? 0) <= 1) thawed.push(c);
  const step: Step = { cascade, cleared: [...cleared], fired, made: [], frostHit: [...frostHit], thawed, driftHit: [...driftHit], driftGone: [], moves: [], spawns: [], gain: 0, mult, combo: run.combo, lucky: [] };
  run.combo = "";
  // Goals and score.
  let tiles = 0;
  for (const c of cleared) {
    const k = s.kind[c]!;
    tiles++;
    s.level.goals.forEach((g, gi) => {
      if (g.type === "collect" && g.kind === k) s.progress[gi] = (s.progress[gi] ?? 0) + 1;
    });
  }
  s.level.goals.forEach((g, gi) => {
    if (g.type === "thaw") s.progress[gi] = (s.progress[gi] ?? 0) + thawed.length;
  });
  for (const f of fired) {
    if (f.bonus === ROPE_ROW || f.bonus === ROPE_COL) run.ropes++;
    else if (f.bonus === BELL) run.bells++;
    else run.hearths++;
  }
  for (const c of cleared) {
    const reward = s.lucky[c] ?? LUCKY_NONE;
    if (reward === LUCKY_NONE) continue;
    step.lucky.push({ i: c, reward });
    if (reward === LUCKY_MOVES_KIND) s.movesLeft += LUCKY_MOVES;
    else {
      s.stats.luckyKindling += LUCKY_KINDLING;
      run.luckyKindling += LUCKY_KINDLING;
    }
  }
  step.gain = Math.round(tiles * POINTS_PER_TILE * mult);
  s.score += step.gain;
  s.stats.matches += tiles;
  run.tiles += tiles;
  run.gain += step.gain;
  run.cascade = cascade;
  s.stats.bestCascade = Math.max(s.stats.bestCascade, cascade);
  // Apply.
  for (const c of cleared) {
    s.kind[c] = EMPTY;
    s.bonus[c] = NONE;
    s.frost[c] = 0;
    s.lucky[c] = LUCKY_NONE;
  }
  for (const c of frostHit) s.frost[c] = Math.max(0, (s.frost[c] ?? 0) - 1);
  for (const c of driftHit) {
    s.driftHp[c] = Math.max(0, (s.driftHp[c] ?? 0) - 1);
    if (s.driftHp[c] === 0) {
      s.kind[c] = EMPTY;
      step.driftGone.push(c);
    }
  }
  for (const [c, b] of made) {
    s.bonus[c] = b;
    step.made.push({ i: c, bonus: b });
  }
  gravity(s, step);
  run.steps.push(step);
  // Lanterns on the bottom row leave. Each departure is its own step so the scene can show it.
  for (let guard = 0; guard < ROWS; guard++) {
    const out: number[] = [];
    for (let x = 0; x < COLS; x++) if (s.kind[idx(x, ROWS - 1)] === LANTERN) out.push(idx(x, ROWS - 1));
    if (out.length === 0) break;
    const exit: Step = { cascade: 0, cleared: out, fired: [], made: [], frostHit: [], thawed: [], driftHit: [], driftGone: [], moves: [], spawns: [], gain: 0, mult: 1, combo: "", lucky: [] };
    s.level.goals.forEach((g, gi) => {
      if (g.type === "lantern") s.progress[gi] = (s.progress[gi] ?? 0) + out.length;
    });
    for (const c of out) s.kind[c] = EMPTY;
    gravity(s, exit);
    run.steps.push(exit);
  }
}

/** Cells a bonus tile takes with it (not including itself). */
function bonusReach(s: State, c: number, bonus: Bonus): number[] {
  const out: number[] = [];
  const x = xOf(c);
  const y = yOf(c);
  if (bonus === ROPE_ROW) for (let i = 0; i < COLS; i++) out.push(idx(i, y));
  else if (bonus === ROPE_COL) for (let j = 0; j < ROWS; j++) out.push(idx(x, j));
  else if (bonus === BELL) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < ROWS) out.push(idx(x + dx, y + dy));
  } else {
    const k = s.kind[c]!;
    for (let i = 0; i < CELLS; i++) if (s.kind[i] === k) out.push(i);
  }
  return out;
}

function neighbours(c: number): number[] {
  const x = xOf(c);
  const y = yOf(c);
  const out: number[] = [];
  if (x > 0) out.push(c - 1);
  if (x < COLS - 1) out.push(c + 1);
  if (y > 0) out.push(c - COLS);
  if (y < ROWS - 1) out.push(c + COLS);
  return out;
}

/**
 * Tiles fall straight down inside each stretch of a column that is not drift, then new tiles drop in from just above that
 * stretch. Frost travels with its tile.
 */
function gravity(s: State, step: Step): void {
  // Pass 1: pack every stretch of every column, noting the empty cells left at the top of each.
  const holes: { x: number; top: number; write: number }[] = [];
  for (let x = 0; x < COLS; x++) {
    let bottom = ROWS - 1;
    while (bottom >= 0) {
      if (s.kind[idx(x, bottom)] === DRIFT) {
        bottom--;
        continue;
      }
      let top = bottom;
      while (top - 1 >= 0 && s.kind[idx(x, top - 1)] !== DRIFT) top--;
      let write = bottom;
      for (let y = bottom; y >= top; y--) {
        const from = idx(x, y);
        if (s.kind[from] === EMPTY) continue;
        const to = idx(x, write);
        if (to !== from) {
          s.kind[to] = s.kind[from]!;
          s.bonus[to] = s.bonus[from]!;
          s.frost[to] = s.frost[from]!;
          s.lucky[to] = s.lucky[from]!;
          s.kind[from] = EMPTY;
          s.bonus[from] = NONE;
          s.frost[from] = 0;
          s.lucky[from] = LUCKY_NONE;
          step.moves.push({ from, to });
        }
        write--;
      }
      if (write >= top) holes.push({ x, top, write });
      bottom = top - 1;
    }
  }
  // Pass 2: new tiles, column by column, bottom to top. A new tile that would complete a run is re-drawn (up to three times),
  // so a refill rarely makes a match by itself and cascades come mostly from tiles that fall into place.
  for (const h of holes) {
    const n = h.write - h.top + 1;
    for (let y = h.write; y >= h.top; y--) {
      const i = idx(h.x, y);
      let kind = s.rng.int(0, s.level.kinds - 1);
      for (let tries = 0; tries < 3 && completesRun(s, i, kind); tries++) kind = s.rng.int(0, s.level.kinds - 1);
      s.kind[i] = kind;
      s.bonus[i] = NONE;
      s.frost[i] = 0;
      s.lucky[i] = LUCKY_NONE;
      step.spawns.push({ to: i, kind, fromRow: y - n });
    }
  }
}

/** Would a plain tile of `kind` at cell `i` sit in a line of three or more with the tiles around it now? */
function completesRun(s: State, i: number, kind: number): boolean {
  const x = xOf(i);
  const y = yOf(i);
  const same = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return false;
    const c = idx(cx, cy);
    return s.kind[c] === kind && s.frost[c] === 0 && s.bonus[c] !== HEARTH;
  };
  let h = 1;
  for (let k = x - 1; same(k, y); k--) h++;
  for (let k = x + 1; same(k, y); k++) h++;
  if (h >= 3) return true;
  let v = 1;
  for (let k = y - 1; same(x, k); k--) v++;
  for (let k = y + 1; same(x, k); k++) v++;
  return v >= 3;
}

function finishMove(s: State, run: Run0, a: number, b: number): MoveResult {
  let reshuffled = false;
  if (checkGoals(s)) s.status = "won";
  else if (s.movesLeft <= 0 && s.level.id !== 0) s.status = "lost";
  else if (s.movesLeft <= 0) s.status = "won";
  if (s.status === "playing" && validSwaps(s).length === 0) {
    reshuffled = true;
    s.reshuffles++;
    if (s.reshuffles > 3 || !reshuffle(s)) s.status = "lost";
  }
  return {
    valid: true,
    a,
    b,
    steps: run.steps,
    gain: run.gain,
    reshuffled,
    delta: { tiles: run.tiles, bestCascade: run.cascade, ropes: run.ropes, bells: run.bells, hearths: run.hearths, combos: run.combos, luckyKindling: run.luckyKindling },
  };
}

export function checkGoals(s: State): boolean {
  if (s.level.goals.length === 0) return false;
  return s.level.goals.every((g, i) => (s.progress[i] ?? 0) >= g.n);
}

/** Re-deal the plain, unfrozen tiles with no ready-made match and at least one valid swap. False if no deal works. */
function reshuffle(s: State): boolean {
  const spots: number[] = [];
  for (let i = 0; i < CELLS; i++) if (isTile(s.kind[i]!) && s.frost[i] === 0 && s.bonus[i] === NONE) spots.push(i);
  const keep = new Map(spots.map((i) => [i, s.kind[i]!]));
  for (let attempt = 0; attempt < 200; attempt++) {
    for (const i of spots) s.kind[i] = s.rng.int(0, s.level.kinds - 1);
    for (let guard = 0; guard < 100; guard++) {
      const runs = findRuns(s);
      if (runs.length === 0) break;
      for (const r of runs) {
        const free = r.cells.filter((c) => keep.has(c));
        if (free.length > 0) s.kind[s.rng.pick(free)] = s.rng.int(0, s.level.kinds - 1);
      }
    }
    if (findRuns(s).length === 0 && validSwaps(s).length > 0) return true;
  }
  for (const [i, k] of keep) s.kind[i] = k;
  return false;
}

// --- stars and progress ------------------------------------------------------------------------------------------------

/** 1 star for the goal, 2 at 25% of the moves left or more, 3 at 45% or more. 0 if not won. */
export function starsFor(s: State): number {
  if (s.status !== "won") return 0;
  const left = s.movesLeft / s.level.moves;
  return left >= 0.45 ? 3 : left >= 0.25 ? 2 : 1;
}

/** How much of one goal is done, 0 to 1. */
export function goalFraction(s: State, i: number): number {
  const g = s.level.goals[i];
  if (!g) return 1;
  return Math.min(1, (s.progress[i] ?? 0) / g.n);
}

/** Every goal done, 0 to 1 (the mean). */
export function overallProgress(s: State): number {
  if (s.level.goals.length === 0) return 0;
  let t = 0;
  for (let i = 0; i < s.level.goals.length; i++) t += goalFraction(s, i);
  return t / s.level.goals.length;
}
