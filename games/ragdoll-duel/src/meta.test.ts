import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { TABARDS, createMeta, dailyRivalIndex, isReturning, nextTabard, recordMatch, savedTabard, saveTabard, streakLine, unlockedTabards } from "./meta";
import { RIVALS } from "./sim/ai";

const store = () => new SafeStorage("fk-meta-test", null);
const win = (over: Partial<Parameters<typeof recordMatch>[1]> = {}) => ({ won: true, rounds: [2, 1] as [number, number], daily: false, lastRival: false, ...over });
const loss = (over: Partial<Parameters<typeof recordMatch>[1]> = {}) => win({ won: false, rounds: [0, 2], ...over });

describe("Floppy Knights meta", () => {
  it("a save with no win is not 'returning': nothing of the loop shows on the first card", () => {
    expect(isReturning({ wins: 0 })).toBe(false);
    expect(isReturning({ wins: 1 })).toBe(true);
  });

  it("picks the daily rival from the rivals the player has reached, the same all day", () => {
    const m = createMeta(store());
    expect(dailyRivalIndex(m, 0, RIVALS.length)).toBe(0);
    for (const reached of [1, 2, 9]) {
      const i = dailyRivalIndex(m, reached, RIVALS.length);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThanOrEqual(Math.min(reached, RIVALS.length - 1));
      expect(dailyRivalIndex(m, reached, RIVALS.length)).toBe(i);
    }
  });

  it("a normal match, won or lost, counts as playing today and does not touch the daily", () => {
    const m = createMeta(store());
    expect(streakLine(m)).toBe("");
    recordMatch(m, loss());
    expect(m.streak().count).toBe(1);
    expect(m.daily().done).toBe(false);
    recordMatch(m, win());
    expect(m.stat("wins")).toBe(1);
    expect(streakLine(m)).toBe("Streak: 1 day");
  });

  it("a won daily sets the daily and counts it once; a lost daily leaves it open", () => {
    const m = createMeta(store());
    expect(recordMatch(m, loss({ daily: true })).lines).toEqual(["Daily bout lost: try again"]);
    expect(m.daily().done).toBe(false);
    expect(recordMatch(m, win({ daily: true, rounds: [2, 0] })).lines[0]).toBe("Daily bout: 2-0");
    expect(m.daily()).toMatchObject({ done: true, best: 3 });
    recordMatch(m, win({ daily: true }));
    expect(m.stat("dailies")).toBe(1);
  });

  it("a daily win does not count towards the title", () => {
    const m = createMeta(store());
    recordMatch(m, win({ daily: true, lastRival: true }));
    expect(m.stat("champion")).toBe(0);
  });

  it("unlocks a colour with its achievement and says so once", () => {
    const m = createMeta(store());
    for (let i = 0; i < 4; i++) recordMatch(m, win());
    expect(unlockedTabards(m).map((t) => t.id)).toEqual(["teal"]);
    const r = recordMatch(m, win());
    expect(r.lines).toEqual(["Five matches won: new colour Sky"]);
    expect(r.newTabards).toEqual(["sky"]);
    expect(recordMatch(m, win()).lines).toEqual([]);
  });

  it("the title: champion on the first win against the last rival, then a defence for each win after", () => {
    const m = createMeta(store());
    expect(recordMatch(m, win({ lastRival: true })).lines).toContain("Champion of the ladder: new colour Meadow");
    expect(m.stat("defences")).toBe(0);
    for (let i = 0; i < 3; i++) recordMatch(m, win({ lastRival: true }));
    expect(m.stat("defences")).toBe(3);
    expect(m.hasAchievement("defences-3")).toBe(true);
  });

  it("flawless wins are 2-0 only", () => {
    const m = createMeta(store());
    recordMatch(m, win());
    expect(m.stat("flawless")).toBe(0);
    recordMatch(m, win({ rounds: [2, 0] }));
    expect(m.stat("flawless")).toBe(1);
  });

  it("never shows more than two result lines", () => {
    const m = createMeta(store());
    for (let i = 0; i < 4; i++) recordMatch(m, win({ rounds: [2, 0], lastRival: true }));
    expect(recordMatch(m, win({ rounds: [2, 0], lastRival: true, daily: false })).lines.length).toBeLessThanOrEqual(2);
  });

  it("every colour is reachable: each unlocking achievement exists", () => {
    const ids = new Set(createMeta(store()).achievements().map((a) => a.def.id));
    for (const t of TABARDS) if (t.from) expect(ids.has(t.from)).toBe(true);
  });

  it("remembers the chosen colour, falls back when it is locked or unknown, and cycles through unlocked ones", () => {
    const s = store();
    const m = createMeta(s);
    saveTabard(s, "cream");
    expect(savedTabard(m, s)).toBe("teal");
    saveTabard(s, "nope");
    expect(savedTabard(m, s)).toBe("teal");
    for (let i = 0; i < 5; i++) recordMatch(m, win());
    expect(nextTabard(m, "teal").id).toBe("sky");
    expect(nextTabard(m, "sky").id).toBe("teal");
    saveTabard(s, "sky");
    expect(savedTabard(m, s)).toBe("sky");
  });

  it("survives a blocked or garbage save", () => {
    const s = new SafeStorage("fk-garbage", { getItem: () => "{not json", setItem: () => { throw new Error("blocked"); }, removeItem: () => undefined });
    const m = createMeta(s);
    expect(() => recordMatch(m, win())).not.toThrow();
    expect(savedTabard(m, s)).toBe("teal");
  });
});
