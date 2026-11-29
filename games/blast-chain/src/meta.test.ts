import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, COLLECTION, STAT, WEEKDAYS, clearShare, createMeta, recordClear, streakLine } from "./meta";

/** A Meta on a movable clock. Day 0 is Tuesday 2026-12-01 (the launch day). */
function make(): { meta: Meta; day: (n: number) => string } {
  const storage = new SafeStorage("bc-meta-test", null);
  let now = new Date(2026, 11, 1, 12);
  const meta = new Meta({ gameId: "blast-chain", storage, now: () => now, collection: COLLECTION, achievements: ACHIEVEMENTS });
  return {
    meta,
    day: (n: number) => {
      now = new Date(2026, 11, 1 + n, 12);
      return `2026-12-${String(1 + n).padStart(2, "0")}`;
    },
  };
}

const daily = (meta: Meta, day: string, sparks: number, par: number) => recordClear(meta, { daily: true, sparks, par, day });

describe("Blast Chain meta", () => {
  it("catalogue and achievements are consistent", () => {
    expect(COLLECTION).toHaveLength(WEEKDAYS.length);
    const stats = new Set<string>(Object.values(STAT));
    for (const a of ACHIEVEMENTS) expect(stats.has(a.stat), a.id).toBe(true);
  });

  it("a daily counts once for the counters however often it is retried", () => {
    const { meta, day } = make();
    const d0 = day(0);
    daily(meta, d0, 5, 3);
    daily(meta, d0, 4, 3);
    daily(meta, d0, 3, 3);
    daily(meta, d0, 3, 3);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.stat(STAT.clears)).toBe(1);
    // Par was reached once today, so it counts once.
    expect(meta.stat(STAT.pars)).toBe(1);
    expect(meta.daily().best).toBe(3);
  });

  it("par on a daily earns that weekday's badge, once, with a result line", () => {
    const { meta, day } = make();
    const d0 = day(0); // Tuesday
    expect(daily(meta, d0, 4, 3).lines).toEqual([]);
    const r = daily(meta, d0, 3, 3);
    expect(r.lines).toContain("Badge: Tuesday board at par");
    expect(meta.has("par-tuesday")).toBe(true);
    expect(daily(meta, d0, 3, 3).lines).toEqual([]);
    expect(meta.collectionProgress()).toEqual({ have: 1, total: 7 });
  });

  it("only Friday to Sunday par clears count as trap boards", () => {
    const { meta, day } = make();
    daily(meta, day(0), 3, 3); // Tuesday
    expect(meta.stat(STAT.trapPars)).toBe(0);
    expect(meta.hasAchievement("trap-par")).toBe(false);
    const fri = recordClear(meta, { daily: true, sparks: 3, par: 3, day: day(3) }); // Friday 2026-12-04
    expect(fri.lines).toContain("Badge: Friday board at par");
    expect(fri.lines).toContain("Achievement: Beat a trap board at par");
  });

  it("a Practice board counts as playing and as a clear, never as a daily or a badge", () => {
    const { meta, day } = make();
    const r = recordClear(meta, { daily: false, sparks: 2, par: 2, day: day(0) });
    expect(meta.streak().count).toBe(1);
    expect(r.streak.kind).toBe("started");
    expect(meta.stat(STAT.clears)).toBe(1);
    expect(meta.stat(STAT.pars)).toBe(1);
    expect(meta.daily().done).toBe(false);
    expect(meta.collected()).toEqual([]);
  });

  it("achievements are reported once, on the clear that earns them", () => {
    const { meta, day } = make();
    day(0);
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) seen.push(...recordClear(meta, { daily: false, sparks: 9, par: 3, day: "2026-12-01" }).lines);
    expect(seen).toEqual(["Achievement: Ten boards cleared"]);
  });

  it("the streak carries on across days, is saved by an earned grace day, and says so", () => {
    const { meta, day } = make();
    for (let n = 0; n < 7; n++) daily(meta, day(n), 4, 3);
    expect(meta.streak()).toMatchObject({ count: 7, grace: 1 });
    expect(streakLine(meta)).toBe("7-day streak");
    day(8); // day 7 was missed
    expect(streakLine(meta)).toBe("7-day streak · solve today to keep it");
    const r = daily(meta, "2026-12-09", 4, 3);
    expect(r.streak.kind).toBe("saved");
    expect(streakLine(meta, r.streak)).toBe("8-day streak (grace day used)");
  });

  it("a lapsed streak shows nothing on the title and says what was lost on the next solve", () => {
    const { meta, day } = make();
    daily(meta, day(0), 4, 3);
    daily(meta, day(1), 4, 3);
    day(6);
    expect(meta.streak().count).toBe(0);
    expect(streakLine(meta)).toBe("");
    const r = daily(meta, "2026-12-07", 4, 3);
    expect(streakLine(meta, r.streak)).toBe("1-day streak (was 2)");
  });

  it("the share text shows sparks against par and no board spoilers", () => {
    const { meta, day } = make();
    day(2); // 2026-12-03, puzzle #3
    daily(meta, "2026-12-03", 4, 3);
    const text = clearShare(meta, "2026-12-03", 4, 3);
    expect(text).toContain("Blast Chain #3 2026-12-03");
    expect(text).toContain("⭐⭐☆ 4 sparks (par 3)");
    expect(text).toContain("💥💥💥💥");
    expect(text).not.toContain("Streak");
    day(3);
    daily(meta, "2026-12-04", 3, 3);
    expect(clearShare(meta, "2026-12-04", 3, 3)).toContain("Streak: 2 days");
  });

  it("starts fresh from a garbage save", () => {
    const storage = new SafeStorage("bc-garbage", null);
    storage.set("meta", "nope");
    expect(createMeta(storage).streak().count).toBe(0);
  });
});
