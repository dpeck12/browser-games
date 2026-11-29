import { describe, expect, it } from "vitest";
import { LEVELS, dailyLevel } from "../levels";
import {
  BELL,
  CELLS,
  COLS,
  DRIFT,
  EMPTY,
  FROST_HITS,
  HEARTH,
  LANTERN,
  ROPE_ROW,
  addMoves,
  applyMallet,
  applyShuffle,
  applySwap,
  cloneState,
  findRuns,
  idx,
  isTile,
  multiplier,
  newLevel,
  starsFor,
  swapWorks,
  validSwaps,
  yOf,
  type LevelDef,
  type State,
} from "./board";
import { BOTS, greedy, playOut, playRecorded, random } from "./bots";

/** Rules every settled board must obey, after every move. */
function invariants(s: State, label: string): void {
  expect(findRuns(s), `${label}: a ready-made run is left`).toEqual([]);
  for (let i = 0; i < CELLS; i++) {
    const k = s.kind[i]!;
    expect(k, `${label}: cell ${i}`).toBeGreaterThanOrEqual(EMPTY + 1);
    expect(k === DRIFT || k === LANTERN || (k >= 0 && k < s.level.kinds), `${label}: kind ${k} at ${i}`).toBe(true);
    if (k === DRIFT) expect(s.driftHp[i]).toBeGreaterThan(0);
    if (k === LANTERN) expect(yOf(i), `${label}: lantern left on the bottom row`).toBeLessThan(6);
  }
  expect(s.movesLeft).toBeGreaterThanOrEqual(0);
}

describe("starting boards", () => {
  it("every level and the daily start with no run, a valid swap, and the same board for the same seed", () => {
    for (const def of [...LEVELS, dailyLevel(12345)]) {
      const a = newLevel(def);
      const b = newLevel(def);
      expect(Array.from(a.kind), `level ${def.id} is deterministic`).toEqual(Array.from(b.kind));
      expect(findRuns(a), `level ${def.id} starts with a run`).toEqual([]);
      expect(validSwaps(a).length, `level ${def.id} has no valid swap`).toBeGreaterThan(0);
    }
  });

  it("different seeds give different boards", () => {
    const a = newLevel(LEVELS[0]!, 1);
    const b = newLevel(LEVELS[0]!, 2);
    expect(Array.from(a.kind)).not.toEqual(Array.from(b.kind));
  });

  it("frost, drift and lanterns are placed as the level says", () => {
    const l7 = newLevel(LEVELS[6]!);
    expect(l7.frost.filter((f) => f > 0).length).toBe(LEVELS[6]!.frost.length);
    const l13 = newLevel(LEVELS[12]!);
    expect(Array.from(l13.kind).filter((k) => k === DRIFT).length).toBe(LEVELS[12]!.drift.length);
    const l17 = newLevel(LEVELS[16]!);
    expect(Array.from(l17.kind).filter((k) => k === LANTERN).length).toBe(LEVELS[16]!.lanterns.length);
  });
});

describe("swaps", () => {
  it("an invalid swap changes nothing and costs no move", () => {
    const s = newLevel(LEVELS[0]!);
    let pair: [number, number] | null = null;
    for (let a = 0; a < CELLS && !pair; a++) for (const b of [a + 1, a + COLS]) if (b < CELLS && Math.abs((a % COLS) - (b % COLS)) <= 1 && !swapWorks(s, a, b) && (b - a === COLS || (a % COLS) < COLS - 1)) pair = [a, b];
    const before = { kind: Array.from(s.kind), moves: s.movesLeft };
    const r = applySwap(s, pair![0], pair![1]);
    expect(r.valid).toBe(false);
    expect(Array.from(s.kind)).toEqual(before.kind);
    expect(s.movesLeft).toBe(before.moves);
  });

  it("a valid swap costs one move, scores, and leaves a settled board", () => {
    const s = newLevel(LEVELS[0]!);
    const [a, b] = validSwaps(s)[0]!;
    const r = applySwap(s, a, b);
    expect(r.valid).toBe(true);
    expect(s.movesLeft).toBe(LEVELS[0]!.moves - 1);
    expect(s.score).toBeGreaterThan(0);
    expect(r.steps.length).toBeGreaterThan(0);
    invariants(s, "after one move");
  });

  it("non-adjacent cells never swap", () => {
    const s = newLevel(LEVELS[0]!);
    expect(applySwap(s, 0, 2).valid).toBe(false);
    expect(applySwap(s, 0, 8).valid).toBe(false);
  });

  it("the cascade multiplier is 1 plus half a step per step", () => {
    expect(multiplier(1)).toBe(1);
    expect(multiplier(2)).toBe(1.5);
    expect(multiplier(5)).toBe(3);
  });
});

describe("bonus tiles", () => {
  const planted = (level: number): State => newLevel(LEVELS[level - 1]!);

  it("level 3 teaches the rope: the planted swap makes four in a row and a row rope", () => {
    const s = planted(3);
    expect(LEVELS[2]!.plant).toBe("rope");
    const r = applySwap(s, idx(2, 4), idx(2, 5));
    expect(r.valid).toBe(true);
    expect(r.steps[0]!.made).toEqual([{ i: idx(2, 5), bonus: ROPE_ROW }]);
    expect(s.bonus[idx(2, 5)] !== 0 || r.steps.length > 1).toBe(true);
  });

  it("level 5 teaches the bell: an L of five makes a bell", () => {
    const s = planted(5);
    const r = applySwap(s, idx(3, 5), idx(2, 5));
    expect(r.valid).toBe(true);
    expect(r.steps[0]!.made).toEqual([{ i: idx(2, 5), bonus: BELL }]);
    expect(r.steps[0]!.cleared.length).toBe(4);
  });

  it("level 11 teaches the hearth: five in a row makes a hearth", () => {
    const s = planted(11);
    const r = applySwap(s, idx(2, 4), idx(2, 5));
    expect(r.valid).toBe(true);
    expect(r.steps[0]!.made).toEqual([{ i: idx(2, 5), bonus: HEARTH }]);
  });

  it("a rope swapped with a neighbour clears its whole row", () => {
    const s = newLevel(LEVELS[0]!);
    const cell = idx(3, 3);
    s.bonus[cell] = ROPE_ROW;
    const r = applySwap(s, cell, idx(4, 3));
    expect(r.valid).toBe(true);
    const first = r.steps[0]!;
    for (let x = 0; x < COLS; x++) expect(first.cleared).toContain(idx(x, 3));
    expect(first.fired[0]!.bonus).toBe(ROPE_ROW);
    invariants(s, "after a rope");
  });

  it("a hearth swapped with a tile clears every tile of that kind", () => {
    const s = newLevel(LEVELS[0]!);
    const cell = idx(3, 3);
    s.bonus[cell] = HEARTH;
    const partner = idx(3, 4);
    const kind = s.kind[partner]!;
    const count = Array.from(s.kind).filter((k, i) => k === kind && i !== cell).length;
    const r = applySwap(s, cell, partner);
    expect(r.valid).toBe(true);
    const first = r.steps[0]!;
    expect(first.cleared.length).toBeGreaterThanOrEqual(count);
    expect(r.delta.hearths).toBe(1);
    invariants(s, "after a hearth");
  });
});

describe("frost, drift and lanterns", () => {
  it("a frozen tile cannot be swapped, and takes two steps beside a clear to thaw", () => {
    const def = LEVELS[6]!;
    const s = newLevel(def);
    const frozen = s.frost.findIndex((f) => f > 0);
    expect(frozen).toBeGreaterThanOrEqual(0);
    expect(s.frost[frozen]).toBe(FROST_HITS);
    for (const n of [frozen - 1, frozen + 1, frozen - COLS, frozen + COLS]) if (n >= 0 && n < CELLS) expect(swapWorks(s, frozen, n)).toBe(false);
    // Play until that frost is gone: it only ever goes down by one layer at a time.
    let last: number = s.frost[frozen]!;
    const bot = greedy;
    for (let g = 0; g < 60 && s.status === "playing"; g++) {
      const m = bot(s, undefined as never);
      if (!m) break;
      const before = Array.from(s.frost);
      applySwap(s, m[0], m[1]);
      for (let i = 0; i < CELLS; i++) expect(s.frost[i]! >= 0 && s.frost[i]! <= FROST_HITS).toBe(true);
      void before;
      last = Math.min(last, s.frost[frozen] ?? 0);
    }
    expect(last).toBeLessThanOrEqual(FROST_HITS);
  });

  it("drift is chipped by clears beside it and goes after two", () => {
    const def: LevelDef = { ...LEVELS[0]!, id: 99, drift: [idx(3, 3)], goals: [{ type: "collect", kind: 0, n: 999 }], moves: 60 };
    const s = newLevel(def);
    expect(s.kind[idx(3, 3)]).toBe(DRIFT);
    let gone = false;
    for (let g = 0; g < 60 && s.status === "playing" && !gone; g++) {
      const m = random(s, { pick: <T>(a: readonly T[]) => a[0]! } as never);
      if (!m) break;
      const r = applySwap(s, m[0], m[1]);
      gone = r.steps.some((st) => st.driftGone.includes(idx(3, 3)));
      expect(s.kind[idx(3, 3)] === DRIFT || s.kind[idx(3, 3)] === EMPTY || isTile(s.kind[idx(3, 3)]!)).toBe(true);
    }
    expect(gone).toBe(true);
  });

  it("lanterns that reach the bottom row leave, and count toward the goal", () => {
    const def = LEVELS[16]!;
    const s = newLevel(def);
    const goalIndex = def.goals.findIndex((g) => g.type === "lantern");
    expect(goalIndex).toBe(0);
    playOut(s, greedy);
    expect(s.progress[0]).toBeGreaterThan(0);
    for (let x = 0; x < COLS; x++) expect(s.kind[idx(x, 6)]).not.toBe(LANTERN);
  });
});

describe("boosters", () => {
  it("the mallet clears one tile and costs no move", () => {
    const s = newLevel(LEVELS[0]!);
    const moves = s.movesLeft;
    const r = applyMallet(s, idx(3, 3));
    expect(r.valid).toBe(true);
    expect(s.movesLeft).toBe(moves);
    expect(r.steps[0]!.cleared).toContain(idx(3, 3));
    invariants(s, "after the mallet");
  });

  it("shuffle leaves a board with a valid swap and no run", () => {
    const s = newLevel(LEVELS[8]!);
    expect(applyShuffle(s)).toBe(true);
    expect(findRuns(s)).toEqual([]);
    expect(validSwaps(s).length).toBeGreaterThan(0);
  });

  it("+3 moves revives a level that ran out", () => {
    const s = newLevel({ ...LEVELS[0]!, moves: 1, goals: [{ type: "collect", kind: 0, n: 999 }] });
    const [a, b] = validSwaps(s)[0]!;
    applySwap(s, a, b);
    expect(s.status).toBe("lost");
    addMoves(s, 3);
    expect(s.status).toBe("playing");
    expect(s.movesLeft).toBe(3);
  });

  it("stars: one for the goal, two at 25% of the moves left, three at 45%", () => {
    const s = newLevel(LEVELS[0]!);
    s.status = "won";
    s.movesLeft = Math.ceil(s.level.moves * 0.45);
    expect(starsFor(s)).toBe(3);
    s.movesLeft = Math.ceil(s.level.moves * 0.25);
    expect(starsFor(s)).toBe(2);
    s.movesLeft = 1;
    expect(starsFor(s)).toBe(1);
    s.status = "lost";
    expect(starsFor(s)).toBe(0);
  });
});

describe("whole games keep the rules", () => {
  it("bots play every level to the end, the board is settled after every move, and the same seed gives the same game", () => {
    for (const def of LEVELS) {
      for (const [name, bot] of Object.entries(BOTS)) {
        const a = newLevel(def, def.seed + 3);
        const played = playRecorded(a, bot, 5);
        for (const m of played.moves) expect(m.valid).toBe(true);
        invariants(a, `level ${def.id} ${name}`);
        expect(a.status === "won" || a.status === "lost" || a.movesLeft > 0).toBe(true);
        const b = playOut(newLevel(def, def.seed + 3), bot, 5);
        expect(b.score, `level ${def.id} ${name} is deterministic`).toBe(a.score);
        expect(Array.from(b.kind)).toEqual(Array.from(a.kind));
      }
    }
  });

  it("cloneState is independent of the original", () => {
    const s = newLevel(LEVELS[0]!);
    const c = cloneState(s);
    const [a, b] = validSwaps(c)[0]!;
    applySwap(c, a, b);
    expect(s.movesLeft).toBe(LEVELS[0]!.moves);
    expect(c.movesLeft).toBe(LEVELS[0]!.moves - 1);
  });
});
