import { describeRamp, rampReport, simulate, type SimAdapter } from "@bg/core";
import { beforeAll, describe, expect, it } from "vitest";
import { BUILDINGS, LEVELS, LEVELS_PER_BUILDING, LEVEL_COUNT, buildingOf, dailyLevel, goalText, stageOf } from "./levels";
import { applySwap, newLevel, starsFor, type State } from "./sim/board";
import { BOTS, bottomFirst, greedy, playOut, random } from "./sim/bots";
import { Rng } from "@bg/core";

/**
 * Balance: the bots stand in for players until real ones are measured (design doc 6.3). Greedy picks the swap that clears the
 * most tiles, weighted toward the open goals. Random picks any valid swap. 100 seeds per level; seed k is the level's own
 * board with seed `def.seed + k`.
 */
const SEEDS = 100;

function winRate(levelIndex: number, bot: (s: State, rng: Rng) => [number, number] | null): number {
  const def = LEVELS[levelIndex]!;
  let wins = 0;
  for (let k = 0; k < SEEDS; k++) if (playOut(newLevel(def, def.seed + k), bot, k).status === "won") wins++;
  return wins / SEEDS;
}

const greedyRate: number[] = [];

describe("level data", () => {
  it("has 36 levels in 9 buildings of 4", () => {
    expect(LEVELS.length).toBe(LEVEL_COUNT);
    expect(LEVEL_COUNT).toBe(BUILDINGS.length * LEVELS_PER_BUILDING);
    LEVELS.forEach((l, i) => {
      expect(l.id).toBe(i + 1);
      expect(buildingOf(l.id)).toBe(Math.floor(i / 4));
      expect(stageOf(l.id)).toBe(i % 4);
      expect(l.goals.length).toBeGreaterThan(0);
      expect(l.moves).toBeGreaterThanOrEqual(10);
      expect(l.moves).toBeLessThanOrEqual(40);
    });
  });

  it("introduces things on the doc's schedule", () => {
    expect(LEVELS[0]!.kinds).toBe(4);
    expect(LEVELS[2]!.plant).toBe("rope");
    expect(LEVELS[4]!.plant).toBe("bell");
    expect(LEVELS[6]!.frost.length).toBeGreaterThan(0);
    expect(LEVELS.slice(0, 6).every((l) => l.frost.length === 0)).toBe(true);
    expect(LEVELS[8]!.kinds).toBe(5);
    expect(LEVELS[10]!.plant).toBe("hearth");
    expect(LEVELS.slice(0, 12).every((l) => l.drift.length === 0)).toBe(true);
    expect(LEVELS[12]!.drift.length).toBeGreaterThan(0);
    expect(LEVELS.slice(0, 16).every((l) => l.lanterns.length === 0)).toBe(true);
    expect(LEVELS[16]!.lanterns.length).toBeGreaterThan(0);
    expect(LEVELS[24]!.kinds).toBe(6);
    expect(LEVELS.slice(24).every((l) => l.goals.length >= 2 || l.id >= 28)).toBe(true);
    expect(LEVELS.slice(32).every((l) => l.goals.length >= 2)).toBe(true);
  });

  it("every goal can be written as a line the player reads", () => {
    for (const l of LEVELS) for (const g of l.goals) expect(goalText(g).length).toBeGreaterThan(5);
  });

  it("a thaw goal asks for exactly the frost that is on the board, a lantern goal for the lanterns", () => {
    for (const l of LEVELS)
      for (const g of l.goals) {
        if (g.type === "thaw") expect(g.n).toBe(l.frost.length);
        if (g.type === "lantern") expect(g.n).toBe(l.lanterns.length);
      }
  });
});

describe("level acceptance (greedy bot)", () => {
  beforeAll(() => {
    for (let i = 0; i < LEVEL_COUNT; i++) greedyRate[i] = winRate(i, greedy);
  }, 600_000);

  for (let b = 0; b < BUILDINGS.length; b++) {
    it(`${BUILDINGS[b]} (levels ${b * 4 + 1} to ${b * 4 + 4}): greedy clears each between 55% and 95%, levels 1 to 3 at 90% or more`, () => {
      for (let n = b * 4 + 1; n <= b * 4 + 4; n++) {
        const r = greedyRate[n - 1]!;
        const msg = `level ${n} greedy clear rate ${Math.round(r * 100)}%`;
        if (n <= 3) expect(r, msg).toBeGreaterThanOrEqual(0.9);
        else {
          expect(r, msg).toBeGreaterThanOrEqual(0.55);
          expect(r, msg).toBeLessThanOrEqual(0.95);
        }
      }
    });
  }

  it("the curve is a ramp, not a wall: difficulty (100 minus the greedy clear rate) rises without a big jump or a dip", () => {
    const difficulty = greedyRate.map((r) => Math.round((1 - r) * 100));
    const report = rampReport(difficulty, { window: 6, maxRatio: 3, dipTolerance: 0.35 });
    expect(report.ok, describeRamp(report)).toBe(true);
  });
});

describe("skill (random against greedy)", () => {
  it("a random bot clears level 1 at least 40% of the time", () => {
    expect(winRate(0, random)).toBeGreaterThanOrEqual(0.4);
  });

  it("on level 12 greedy clears at least 20 points more often than random", () => {
    expect(winRate(11, greedy) - winRate(11, random)).toBeGreaterThanOrEqual(0.2);
  });

  it("on levels 7, 12 and 20 the bottom-first bot does not beat greedy by more than 15 points on all three", () => {
    const gaps = [6, 11, 19].map((i) => winRate(i, bottomFirst) - winRate(i, greedy));
    expect(gaps.every((g) => g > 0.15), `bottom-first minus greedy: ${gaps.map((g) => Math.round(g * 100)).join(", ")}`).toBe(false);
  });

  it("every bot kind finishes the levels it is given (no stall)", () => {
    for (const bot of Object.values(BOTS)) {
      const s = playOut(newLevel(LEVELS[8]!), bot, 2);
      expect(s.status === "won" || s.status === "lost").toBe(true);
    }
  });
});

describe("soak: one bot move per step", () => {
  const adapter: SimAdapter<State> = {
    init: (seed) => newLevel(dailyLevel(seed), seed),
    tick: (s) => {
      const m = greedy(s, new Rng(1));
      if (!m) s.status = "lost";
      else applySwap(s, m[0], m[1]);
    },
    over: (s) => s.status !== "playing",
    summary: (s) => ({ score: s.score, status: s.status }),
    progress: (s) => s.score + s.stats.moves,
  };

  it("the daily board always ends within its 25 moves, with a score", () => {
    const report = simulate(adapter, Array.from({ length: 40 }, (_, i) => 1000 + i), { maxSteps: 60, stallSteps: 0 });
    expect(report.softLocks).toEqual([]);
    for (const r of report.runs) {
      expect(r.steps).toBeLessThanOrEqual(25);
      expect(r.summary.score).toBeGreaterThan(0);
    }
  });

  it("the daily board with the same seed is the same game", () => {
    const a = simulate(adapter, [4242], { maxSteps: 60, stallSteps: 0 }).runs[0]!;
    const b = simulate(adapter, [4242], { maxSteps: 60, stallSteps: 0 }).runs[0]!;
    expect(a.summary).toEqual(b.summary);
  });

  it("stars never go above three and a lost level has none", () => {
    for (const i of [0, 8, 20]) {
      const s = playOut(newLevel(LEVELS[i]!), greedy);
      expect(starsFor(s)).toBeLessThanOrEqual(3);
      if (s.status === "lost") expect(starsFor(s)).toBe(0);
    }
  });
});
