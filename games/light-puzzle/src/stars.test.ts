import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import type { Progress } from "./progress";
import { HINTED_MAX_STARS, WORLD_GATES, WORLD_SIZE, gateFor, levelStars, maxStars, nextGate, starsFor, totalStars, worldOpen } from "./stars";

const prog = (best: Record<string, number>): Progress => ({ unlocked: 0, best, attempts: {}, hints: {}, seconds: {}, seenHints: [], assisted: {}, dailyDone: {} });

describe("starsFor", () => {
  it("gives 3 at par or better, 2 within half of par, 1 for any solve, 0 for unsolved", () => {
    expect(starsFor(undefined, 4)).toBe(0);
    expect(starsFor(4, 4)).toBe(3);
    expect(starsFor(3, 4)).toBe(3);
    expect(starsFor(6, 4)).toBe(2);
    expect(starsFor(7, 4)).toBe(1);
    expect(starsFor(2, 1)).toBe(2); // at least one extra move
    expect(starsFor(3, 1)).toBe(1);
    expect(starsFor(9, 6)).toBe(2);
    expect(starsFor(10, 6)).toBe(1);
  });
});

describe("starsFor with hints", () => {
  it("caps a hinted solve at 2 stars and leaves lower results alone", () => {
    expect(HINTED_MAX_STARS).toBe(2);
    expect(starsFor(4, 4, true)).toBe(2);
    expect(starsFor(1, 1, true)).toBe(2);
    expect(starsFor(6, 4, true)).toBe(2);
    expect(starsFor(7, 4, true)).toBe(1);
    expect(starsFor(undefined, 4, true)).toBe(0);
  });

  it("levelStars reads the assisted flag from the save; older saves without it count as clean", () => {
    const lv = LEVELS[0]!;
    const p = prog({ [lv.id]: lv.par });
    expect(levelStars(p, lv)).toBe(3);
    p.assisted[lv.id] = true;
    expect(levelStars(p, lv)).toBe(2);
    expect(totalStars(p, LEVELS)).toBe(2);
  });
});

describe("star gating", () => {
  it("keeps world 1 open and later worlds closed until enough stars", () => {
    const p = prog({});
    expect(worldOpen(p, LEVELS, 0)).toBe(true);
    expect(worldOpen(p, LEVELS, WORLD_SIZE - 1)).toBe(true);
    expect(worldOpen(p, LEVELS, WORLD_SIZE)).toBe(false);
    expect(gateFor(WORLD_SIZE)).toBe(WORLD_GATES[1]);
  });

  it("opens world 2 once the first ten levels give 10 stars, even at one star each", () => {
    const best: Record<string, number> = {};
    for (const lv of LEVELS.slice(0, WORLD_SIZE)) best[lv.id] = lv.par + 99; // one star each
    const p = prog(best);
    expect(totalStars(p, LEVELS)).toBe(10);
    expect(worldOpen(p, LEVELS, WORLD_SIZE)).toBe(true);
    expect(worldOpen(p, LEVELS, 2 * WORLD_SIZE)).toBe(false);
  });

  it("every gate can be reached from the worlds before it", () => {
    for (let w = 1; w < WORLD_GATES.length; w++) expect(WORLD_GATES[w]!).toBeLessThanOrEqual(w * WORLD_SIZE * 3);
    expect(WORLD_GATES[WORLD_GATES.length - 1]!).toBeLessThanOrEqual(maxStars(LEVELS));
  });

  it("reports the next closed gate", () => {
    expect(nextGate(prog({}), LEVELS)).toEqual({ world: 2, stars: 10 });
    const all: Record<string, number> = {};
    for (const lv of LEVELS) all[lv.id] = lv.par;
    expect(nextGate(prog(all), LEVELS)).toBeNull();
  });
});
