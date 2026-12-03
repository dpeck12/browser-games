import { Rng, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { LEVELS } from "../levels";
import { COLLECTION, STAT, createMeta, kindling, luckyFor, recordRewards } from "../meta";
import { Presenter } from "../presenter";
import { LUCKY_KINDLING, LUCKY_KINDLING_KIND, LUCKY_MOVES, LUCKY_MOVES_KIND, LUCKY_NONE, applyMallet, applySwap, newLevel, validSwaps } from "./board";
import { greedy, playOut } from "./bots";
import { DECOR, DECOR_CHANCE, LUCKY_FORCE_GAP, LUCKY_MIN_GAP, luckyChance, placeLucky, rollDecor, rollLucky } from "./rewards";

/** Walk a save counter forward the way the scene does: roll a lucky tile for the level, advance the counter. */
function walk(levels: number): { gaps: number[]; offered: number } {
  let rolls = 0;
  let luckyAt = 0;
  let last = 0;
  const gaps: number[] = [];
  for (let n = 0; n < levels; n++) {
    const id = (n % 36) + 1;
    const reward = id === 3 || id === 5 || id === 11 || id === 12 ? LUCKY_NONE : rollLucky(id, rolls, rolls - luckyAt);
    if (reward !== LUCKY_NONE) {
      gaps.push(n - last);
      last = n;
      luckyAt = rolls + 1;
    }
    rolls++;
  }
  return { gaps, offered: gaps.length };
}

describe("lucky tile", () => {
  it("is the same for the same level and counter, and differs across counters", () => {
    const a = Array.from({ length: 50 }, (_, c) => rollLucky(9, c, 5));
    const b = Array.from({ length: 50 }, (_, c) => rollLucky(9, c, 5));
    expect(a).toEqual(b);
    expect(a.every((r) => r === LUCKY_MOVES_KIND || r === LUCKY_KINDLING_KIND)).toBe(true);
    expect(new Set(a).size).toBe(2);
  });

  it("is never offered in the first two levels after one, and always by the fourth", () => {
    expect(luckyChance(0)).toBe(0);
    expect(luckyChance(LUCKY_MIN_GAP - 1)).toBe(0);
    expect(luckyChance(LUCKY_FORCE_GAP)).toBe(1);
    for (let c = 0; c < 50; c++) expect(rollLucky(4, c, 1)).toBe(LUCKY_NONE);
    for (let c = 0; c < 50; c++) expect(rollLucky(4, c, LUCKY_FORCE_GAP)).not.toBe(LUCKY_NONE);
  });

  it("turns up every 3 to 5 levels, about every 4 on average", () => {
    const { gaps, offered } = walk(2000);
    const mean = 2000 / offered;
    expect(mean).toBeGreaterThanOrEqual(3);
    expect(mean).toBeLessThanOrEqual(4.5);
    // A teaching level (3, 5, 11, 12) offers none, so a gap can stretch by up to four more.
    expect(Math.max(...gaps.slice(1))).toBeLessThanOrEqual(LUCKY_FORCE_GAP + 1 + 4);
    expect(Math.min(...gaps.slice(1))).toBeGreaterThanOrEqual(LUCKY_MIN_GAP + 1);
  });

  it("is placed on one plain, unfrozen middle-row tile, the same one every time", () => {
    for (const def of [LEVELS[7]!, LEVELS[19]!, LEVELS[34]!]) {
      const a = newLevel(def);
      const b = newLevel(def);
      const ca = placeLucky(a, LUCKY_MOVES_KIND, 7);
      const cb = placeLucky(b, LUCKY_MOVES_KIND, 7);
      expect(ca).toBe(cb);
      expect(ca).toBeGreaterThanOrEqual(7);
      expect(ca).toBeLessThan(42);
      expect(a.frost[ca]).toBe(0);
      expect(Array.from(a.lucky).filter((x) => x !== 0)).toEqual([LUCKY_MOVES_KIND]);
    }
    expect(placeLucky(newLevel(LEVELS[0]!), LUCKY_NONE, 0)).toBe(-1);
  });

  it("pays two moves, or five Kindling, when it is cleared, and the picture keeps it with its tile", () => {
    for (const reward of [LUCKY_MOVES_KIND, LUCKY_KINDLING_KIND]) {
      const s = newLevel(LEVELS[0]!);
      const p = new Presenter();
      const cell = placeLucky(s, reward, 3);
      p.sync(s);
      expect(p.matches(s)).toBe(true);
      const before = s.movesLeft;
      const r = applyMallet(s, cell);
      expect(r.valid).toBe(true);
      expect(r.steps[0]!.lucky).toEqual([{ i: cell, reward }]);
      if (reward === LUCKY_MOVES_KIND) expect(s.movesLeft).toBe(before + LUCKY_MOVES);
      else {
        expect(s.movesLeft).toBe(before);
        expect(r.delta.luckyKindling).toBe(LUCKY_KINDLING);
      }
      expect(Array.from(s.lucky).every((x) => x === 0)).toBe(true);
    }
  });

  it("falls with its tile: the picture and the board agree through a whole game", () => {
    const s = newLevel(LEVELS[3]!);
    const p = new Presenter();
    placeLucky(s, LUCKY_MOVES_KIND, 1);
    p.sync(s);
    for (let i = 0; i < 12 && s.status === "playing"; i++) {
      const m = greedy(s, new Rng(1));
      if (!m) break;
      const r = applySwap(s, m[0], m[1]);
      p.play(r, s);
      p.update(100);
      expect(p.consistent).toBe(true);
    }
  });

  it("is never needed: the same seeds win at least as often with it as without it", () => {
    for (const id of [4, 13, 20]) {
      const def = LEVELS[id - 1]!;
      let plain = 0;
      let lucky = 0;
      for (let k = 0; k < 40; k++) {
        plain += playOut(newLevel(def, def.seed + k), greedy, k).status === "won" ? 1 : 0;
        const s = newLevel(def, def.seed + k);
        placeLucky(s, LUCKY_MOVES_KIND, k);
        lucky += playOut(s, greedy, k).status === "won" ? 1 : 0;
      }
      expect(plain, `level ${id} wins without a lucky tile`).toBeGreaterThanOrEqual(22);
      expect(lucky, `level ${id}`).toBeGreaterThanOrEqual(plain - 4);
    }
  });
});

describe("village decorations", () => {
  it("are the same for the same level and counter", () => {
    const none = (): boolean => false;
    const a = Array.from({ length: 300 }, (_, c) => rollDecor(10, c, none)?.id ?? "");
    const b = Array.from({ length: 300 }, (_, c) => rollDecor(10, c, none)?.id ?? "");
    expect(a).toEqual(b);
  });

  it("drop on a few percent of wins, never one you own, and stop when you own all six", () => {
    const none = (): boolean => false;
    let hits = 0;
    const N = 5000;
    for (let c = 0; c < N; c++) if (rollDecor((c % 36) + 1, c, none)) hits++;
    expect(hits / N).toBeGreaterThan(DECOR_CHANCE - 0.03);
    expect(hits / N).toBeLessThan(DECOR_CHANCE + 0.03);
    const owned = new Set(["d1", "d2", "d3"]);
    for (let c = 0; c < 500; c++) {
      const d = rollDecor(7, c, (id) => owned.has(id));
      if (d) expect(owned.has(d.id)).toBe(false);
    }
    for (let c = 0; c < 500; c++) expect(rollDecor(7, c, () => true)).toBeNull();
    expect(DECOR.length).toBe(6);
  });

  it("have ids in the collection and stand on real buildings", () => {
    for (const d of DECOR) {
      expect(COLLECTION).toContain(d.id);
      expect(d.building).toBeGreaterThanOrEqual(0);
      expect(d.building).toBeLessThan(9);
    }
  });
});

describe("saved counters", () => {
  const make = (storage: SafeStorage) => createMeta(storage);

  it("an old save with none of the new counters loads, and the first rolls start from zero", () => {
    const storage = new SafeStorage("hearthwick-old", null);
    // A v1 meta record as written before #314: no rolls, luckyAt, kindlingBonus or decoration ids.
    storage.set("meta", { v: 1, streak: { count: 2, best: 2, last: "2026-11-30", grace: 0 }, daily: { day: "", done: false, best: 0 }, reward: { last: "2026-11-30", total: 24 }, collected: ["b1", "f1"], stats: { matches: 300, levels: 4, kindlingSpent: 10 }, unlocked: [], history: [] });
    const meta = make(storage);
    expect(meta.has("b1")).toBe(true);
    expect(kindling(meta)).toBe(14);
    expect(meta.stat(STAT.rolls)).toBe(0);
    expect(luckyFor(meta, 5, false).counter).toBe(0);
    recordRewards(meta, 5, false);
    expect(meta.stat(STAT.rolls)).toBe(1);
    expect(meta.has("b1")).toBe(true);
    expect(meta.stat("matches")).toBe(300);
  });

  it("garbage in the new fields falls back to zero and never throws", () => {
    for (const stats of [{ rolls: "x" }, { rolls: NaN }, { luckyAt: [] }, null, 7]) {
      const storage = new SafeStorage("hearthwick-bad", null);
      storage.set("meta", { v: 1, stats, collected: ["d9", 4, "d1"] });
      const meta = make(storage);
      expect(meta.stat(STAT.rolls)).toBe(0);
      expect(meta.has("d9")).toBe(false);
      expect(() => luckyFor(meta, 3, false)).not.toThrow();
    }
  });

  it("a win advances the counter, a retry of a lost level does not, so a retry sees the same lucky tile", () => {
    const storage = new SafeStorage("hearthwick-retry", null);
    const meta = make(storage);
    for (let i = 0; i < 6; i++) recordRewards(meta, 4 + i, false);
    const first = luckyFor(meta, 9, false);
    const retry = luckyFor(meta, 9, false);
    expect(retry).toEqual(first);
    const s1 = newLevel(LEVELS[8]!);
    const s2 = newLevel(LEVELS[8]!);
    expect(placeLucky(s1, first.reward, first.counter)).toBe(placeLucky(s2, retry.reward, retry.counter));
    recordRewards(meta, 9, first.reward !== LUCKY_NONE);
    expect(luckyFor(meta, 10, false).counter).toBe(first.counter + 1);
  });

  it("an offered lucky tile resets the gap, and Kindling it paid adds to the balance", () => {
    const storage = new SafeStorage("hearthwick-gap", null);
    const meta = make(storage);
    recordRewards(meta, 9, true);
    expect(meta.stat(STAT.luckyAt)).toBe(1);
    expect(luckyFor(meta, 10, false).reward).toBe(LUCKY_NONE);
    meta.bump(STAT.kindlingBonus, 5);
    expect(kindling(meta)).toBe(5);
    expect(luckyFor(meta, 10, true).reward).toBe(LUCKY_NONE);
  });

  it("teaching boards offer no lucky tile", () => {
    const storage = new SafeStorage("hearthwick-teach", null);
    const meta = make(storage);
    for (let i = 0; i < 12; i++) recordRewards(meta, 4, false);
    expect(luckyFor(meta, 3, true).reward).toBe(LUCKY_NONE);
    expect(validSwaps(newLevel(LEVELS[2]!)).length).toBeGreaterThan(0);
  });
});
