import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { emptyProgress } from "./meta";
import { ACHIEVEMENTS, REWARD, createReturnMeta, dailySeed, isReturning, recordReturnRun, shopLevels, titleLine } from "./return-loop";

const make = () => createReturnMeta(new SafeStorage("hs-test", null));
const run = (over: Partial<Parameters<typeof recordReturnRun>[1]> = {}) => ({ kills: 20, won: false, daily: false, upgradeLevels: 0, ...over });

describe("Hold Still return loop", () => {
  it("a save with no finished run is not 'returning': the title keeps Play and Upgrades only", () => {
    const p = emptyProgress();
    expect(isReturning(p)).toBe(false);
    p.runs = 1;
    expect(isReturning(p)).toBe(true);
  });

  it("the daily seed is the date seed, stable all day and a valid unsigned number", () => {
    const m = make();
    expect(dailySeed(m)).toBe(dailySeed(m));
    expect(Number.isInteger(dailySeed(m))).toBe(true);
    expect(dailySeed(m)).toBeGreaterThanOrEqual(0);
  });

  it("counts shop levels", () => {
    expect(shopLevels({ hp: 1, damage: 2, speed: 3, magnet: 4 })).toBe(10);
  });

  it("pays the daily bonus on the first run of the day only, and it grows with the streak up to the cap", () => {
    const m = make();
    const a = recordReturnRun(m, run());
    // Day 1 of a streak: the base plus one streak day.
    expect(a.bonus).toBe(REWARD.base + REWARD.perStreakDay);
    expect(a.lines).toContain(`Daily bonus +${a.bonus} coins`);
    const b = recordReturnRun(m, run());
    expect(b.bonus).toBe(0);
    expect(b.lines.some((l) => l.startsWith("Daily bonus"))).toBe(false);
  });

  it("a normal run does not touch the daily; a daily run sets it, keeps the best and counts the daily once", () => {
    const m = make();
    recordReturnRun(m, run({ kills: 30 }));
    expect(m.daily().done).toBe(false);
    const a = recordReturnRun(m, run({ kills: 30, daily: true }));
    expect(a.lines[0]).toBe("Daily best: 30 kills");
    expect(recordReturnRun(m, run({ kills: 10, daily: true })).lines[0]).toBe("Daily best: 30 kills");
    expect(recordReturnRun(m, run({ kills: 50, daily: true })).lines[0]).toBe("New daily best: 50 kills");
    expect(m.stat("dailies")).toBe(1);
  });

  it("reports achievements once, as end-screen lines, three lines at most", () => {
    const m = make();
    const first = recordReturnRun(m, run({ won: true }));
    expect(first.lines).toContain("Achievement: Held on to the end");
    expect(recordReturnRun(m, run({ won: true })).lines.some((l) => l.includes("Held on"))).toBe(false);
    expect(recordReturnRun(make(), run({ won: true, daily: true, kills: 2000, upgradeLevels: 20 })).lines.length).toBeLessThanOrEqual(3);
  });

  it("every achievement can be reached: the targets are positive and the stats are ones the game bumps", () => {
    const stats = new Set(["runs", "kills", "wins", "upgrades", "streak", "dailies"]);
    for (const a of ACHIEVEMENTS) {
      expect(a.target).toBeGreaterThan(0);
      expect(stats.has(a.stat)).toBe(true);
    }
  });

  it("title line: the open daily for a new streak, then the streak and the result", () => {
    const m = make();
    expect(titleLine(m)).toBe("Today's daily run is open");
    recordReturnRun(m, run({ kills: 12, daily: true }));
    expect(titleLine(m)).toBe("Streak: 1 day · Daily run done: 12 kills");
  });

  it("survives a blocked or garbage save", () => {
    const s = new SafeStorage("hs-garbage", { getItem: () => "{not json", setItem: () => { throw new Error("blocked"); }, removeItem: () => undefined });
    const m = createReturnMeta(s);
    expect(() => recordReturnRun(m, run())).not.toThrow();
  });
});
