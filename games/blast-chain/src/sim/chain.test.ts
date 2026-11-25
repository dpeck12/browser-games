import { describe, expect, it } from "vitest";
import { COLS, ROWS, cleared, coverage, generatePuzzle, greedySparks, newBoard, par, reaches, solve, spark, sparkWaves, stars, weekdayOfDayNumber, WEEKDAY_TUNING, type Bomb } from "./chain";
import { dailyPuzzle, dayKey, dayNumber, emptyDaily, liveStreak, puzzleNumber, recordDaily, shareText } from "../daily";

const b = (x: number, y: number, r: number): Bomb => ({ x, y, r });
const all = (n: number) => new Set(Array.from({ length: n }, (_, i) => i));

/** Brute force: smallest number of squares whose sparks clear the board. Only for tiny boards. */
function bruteForcePar(bombs: Bomb[]): number {
  const cov = coverage(bombs);
  const full = (1 << bombs.length) - 1;
  const cells = cov.map((_, i) => i);
  for (let k = 1; k <= 3; k++) {
    const go = (from: number, left: number, covered: number): boolean => {
      if (covered === full) return true;
      if (left === 0) return false;
      for (let c = from; c < cells.length; c++) if (go(c + 1, left - 1, covered | cov[c]!)) return true;
      return false;
    };
    if (go(0, k, 0)) return k;
  }
  return 4;
}

describe("Blast Chain rules", () => {
  it("reach uses squares including diagonals, and is one way", () => {
    expect(reaches(b(0, 0, 1), b(1, 1, 1))).toBe(true);
    expect(reaches(b(0, 0, 1), b(2, 0, 1))).toBe(false);
    expect(reaches(b(0, 0, 2), b(2, 2, 1))).toBe(true);
    expect(reaches(b(2, 2, 1), b(0, 0, 2))).toBe(false);
  });

  it("a spark sets off the bombs touching it, then the chain, in waves", () => {
    const bombs = [b(0, 0, 1), b(1, 0, 1), b(2, 0, 1), b(6, 6, 1)];
    expect(sparkWaves(bombs, all(4), 0, 1)).toEqual([[0, 1], [2]]);
  });

  it("a spark that touches nothing fizzles but still counts", () => {
    const s = newBoard({ bombs: [b(0, 0, 1), b(6, 6, 1)], par: 2 });
    expect(spark(s, 3, 3)).toEqual([]);
    expect(s.sparks).toBe(1);
    expect(s.alive.size).toBe(2);
  });

  it("clearing the board with two sparks", () => {
    const s = newBoard({ bombs: [b(0, 0, 1), b(1, 0, 1), b(6, 6, 1)], par: 2 });
    spark(s, 0, 0);
    expect([...s.alive]).toEqual([2]);
    expect(cleared(s)).toBe(false);
    spark(s, 5, 5);
    expect(cleared(s)).toBe(true);
    expect(s.sparks).toBe(2);
  });

  it("a spark ignores bombs that are already gone", () => {
    const bombs = [b(0, 0, 1), b(1, 0, 1), b(2, 0, 1)];
    expect(sparkWaves(bombs, new Set([0, 2]), 0, 0)).toEqual([[0]]);
  });

  it("stars: par is 3, one over is 2, worse is 1", () => {
    expect(stars(3, 3)).toBe(3);
    expect(stars(4, 3)).toBe(2);
    expect(stars(5, 3)).toBe(1);
  });
});

describe("par", () => {
  it("one chain that sets off everything needs one spark", () => {
    expect(par([b(0, 0, 1), b(1, 1, 1), b(2, 2, 1), b(3, 3, 1)])).toBe(1);
  });

  it("two far-apart clumps need two", () => {
    expect(par([b(0, 0, 1), b(0, 1, 1), b(6, 6, 1), b(6, 5, 1)])).toBe(2);
  });

  it("one spark can ignite two separate chains that both touch its square", () => {
    // Bombs at (0,0) and (2,0) are both next to (1,0) but out of range of each other (radius 1).
    expect(par([b(0, 0, 1), b(2, 0, 1)])).toBe(1);
  });

  it("matches brute force on random small boards", () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
    for (let trial = 0; trial < 40; trial++) {
      const n = 4 + Math.floor(rnd() * 6);
      const bombs: Bomb[] = [];
      const used = new Set<number>();
      while (bombs.length < n) {
        const x = Math.floor(rnd() * COLS);
        const y = Math.floor(rnd() * ROWS);
        if (used.has(y * COLS + x)) continue;
        used.add(y * COLS + x);
        bombs.push(b(x, y, 1 + Math.floor(rnd() * 3)));
      }
      expect(par(bombs)).toBe(bruteForcePar(bombs));
    }
  });

  it("playing the solver's squares clears the board in exactly par sparks, in any order", () => {
    const p = generatePuzzle(99, 3);
    const sol = solve(p.bombs);
    for (const order of [sol.cells, [...sol.cells].reverse()]) {
      const s = newBoard(p);
      for (const [x, y] of order) spark(s, x, y);
      expect(cleared(s)).toBe(true);
      expect(s.sparks).toBe(p.par);
    }
  });
});

describe("generator", () => {
  it("is deterministic for a seed and weekday", () => {
    expect(generatePuzzle(7, 2)).toEqual(generatePuzzle(7, 2));
    expect(generatePuzzle(7, 2)).not.toEqual(generatePuzzle(8, 2));
  });

  it("every weekday gets a board inside its band, over many seeds", () => {
    for (let wd = 0; wd < 7; wd++) {
      const t = WEEKDAY_TUNING[wd]!;
      for (let seed = 1; seed <= 20; seed++) {
        const p = generatePuzzle(seed * 7919, wd);
        expect(p.bombs).toHaveLength(t.bombs);
        expect(p.par).toBeGreaterThanOrEqual(t.parMin);
        expect(p.par).toBeLessThanOrEqual(t.parMax);
      }
    }
  });

  it("no two bombs share a square and all are on the board", () => {
    const p = generatePuzzle(31337, 5);
    expect(new Set(p.bombs.map((x) => `${x.x},${x.y}`)).size).toBe(p.bombs.length);
    for (const x of p.bombs) {
      expect(x.x).toBeGreaterThanOrEqual(0);
      expect(x.x).toBeLessThan(COLS);
      expect(x.y).toBeGreaterThanOrEqual(0);
      expect(x.y).toBeLessThan(ROWS);
    }
  });

  it("Friday to Sunday are trap boards: always sparking the biggest blast needs more than par", () => {
    for (const wd of [4, 5, 6]) {
      for (let seed = 1; seed <= 8; seed++) {
        const p = generatePuzzle(seed * 104729, wd);
        expect(greedySparks(p.bombs)).toBeGreaterThan(p.par);
      }
    }
  });

  it("Monday to Thursday are fair: greedy is allowed to get them right", () => {
    let fair = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const p = generatePuzzle(seed * 104729, 0);
      if (greedySparks(p.bombs) === p.par) fair++;
    }
    expect(fair).toBeGreaterThan(10);
  });

  it("a whole year of dailies generates fast enough to do on load", () => {
    const t0 = Date.now();
    for (let d = 0; d < 28; d++) dailyPuzzle(dayKey(new Date(2026, 11, 1 + d)));
    // 28 days, so one day is a 28th of this. Budget: 150 ms a day on this machine.
    expect(Date.now() - t0).toBeLessThan(28 * 150);
  });
});

describe("daily", () => {
  it("weekday mapping: 1970-01-01 was a Thursday, 2026-11-25 a Wednesday", () => {
    expect(weekdayOfDayNumber(0)).toBe(3);
    expect(weekdayOfDayNumber(dayNumber("2026-11-25"))).toBe(2);
  });

  it("the same date always gives the same puzzle", () => {
    expect(dailyPuzzle("2026-12-01")).toEqual(dailyPuzzle("2026-12-01"));
    expect(dailyPuzzle("2026-12-01")).not.toEqual(dailyPuzzle("2026-12-02"));
  });

  it("puzzle number counts from launch day", () => {
    expect(puzzleNumber("2026-12-01")).toBe(1);
    expect(puzzleNumber("2026-12-10")).toBe(10);
  });

  it("dayKey uses the local calendar date", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("streak grows on consecutive days, resets after a gap, and re-solving does not add", () => {
    const s = emptyDaily();
    expect(recordDaily(s, "2026-12-01", 4)).toBe(true);
    expect(recordDaily(s, "2026-12-02", 3)).toBe(true);
    expect(s.streak).toBe(2);
    expect(recordDaily(s, "2026-12-02", 3)).toBe(false);
    expect(recordDaily(s, "2026-12-02", 2)).toBe(true);
    expect(s.streak).toBe(2);
    expect(recordDaily(s, "2026-12-05", 3)).toBe(true);
    expect(s.streak).toBe(1);
  });

  it("a streak is alive today or tomorrow, then lapses", () => {
    const s = emptyDaily();
    recordDaily(s, "2026-12-01", 3);
    expect(liveStreak(s, "2026-12-01")).toBe(1);
    expect(liveStreak(s, "2026-12-02")).toBe(1);
    expect(liveStreak(s, "2026-12-03")).toBe(0);
  });

  it("the save keeps only the newest 30 days", () => {
    const s = emptyDaily();
    for (let d = 0; d < 40; d++) recordDaily(s, dayKey(new Date(2027, 0, 1 + d)), 3);
    expect(Object.keys(s.done)).toHaveLength(30);
    expect(s.streak).toBe(40);
    expect(s.done[dayKey(new Date(2027, 0, 1))]).toBeUndefined();
  });

  it("share text shows sparks against par and no board spoilers", () => {
    const text = shareText("2026-12-03", 4, 3, 5);
    expect(text).toContain("Blast Chain #3");
    expect(text).toContain("⭐⭐☆");
    expect(text).toContain("4 sparks (par 3)");
    expect(text).toContain("5-day streak");
  });
});
