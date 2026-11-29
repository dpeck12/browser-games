import { Meta, SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, MAX_PIPS, STAT, createMeta, freshProgress, markSeen, pips, rank, recordAnswer, recordRoundEnd, sanitiseProgress, specialistOpen, stationRows, titleLine } from "./meta";
import { BANK } from "./sim/bank";
import { dailySet } from "./sim/daily";
import { CATEGORY_IDS } from "./sim/questions";
import { Round } from "./sim/rounds";

let counter = 0;
const store = () => new SafeStorage(`da-test-${counter++}`, null);
const at = (storage: SafeStorage, day: string): Meta => new Meta({ gameId: "dead-air", storage, now: () => new Date(`${day}T12:00:00`), achievements: ACHIEVEMENTS, collection: CATEGORY_IDS });

/** A finished Quick 10 where every answer is right or wrong. */
function finished(right: boolean, stake: "safe" | "bold" | "wild" = "safe"): Round {
  const r = new Round({ mode: "quick", bank: BANK, seed: 3 });
  while (!r.over) {
    const p = r.begin()!;
    r.setStake(stake);
    r.answer(right ? p.correct : (p.correct + 1) % 4, 6);
  }
  return r;
}

function dailyRound(day: string, right = true): Round {
  const set = dailySet(BANK, day);
  const r = new Round({ mode: "daily", bank: BANK, seed: 1, daily: { questions: set.questions, key: set.key } });
  while (!r.over) {
    const p = r.begin()!;
    r.answer(right ? p.correct : (p.correct + 1) % 4, 6);
  }
  return r;
}

describe("mastery pips", () => {
  it("add one pip per 3 right answers in a category, up to 10, and unlock the station at 10", () => {
    const meta = createMeta(store());
    const q = BANK.byCat.get("music")![0]!;
    const hit = { question: q, stake: "safe" as const, choice: 0, correct: true, deadAir: false, won: 125, lost: 0, secondsLeft: 6, streakAfter: 1, lifeLost: false, lifeGained: false };
    let pipEvents = 0;
    for (let i = 1; i <= 30; i++) {
      const r = recordAnswer(meta, hit);
      if (r.pip) pipEvents++;
      expect(pips(meta, "music")).toBe(Math.min(MAX_PIPS, Math.floor(i / 3)));
      if (i < 30) expect(meta.has("music")).toBe(false);
    }
    expect(pipEvents).toBe(10);
    expect(meta.has("music")).toBe(true);
    expect(meta.collectionProgress()).toEqual({ have: 1, total: 12 });
  });
  it("opens a Specialist round for a category at 5 pips (15 right answers)", () => {
    const meta = createMeta(store());
    const q = BANK.byCat.get("sport")![0]!;
    const hit = { question: q, stake: "safe" as const, choice: 0, correct: true, deadAir: false, won: 100, lost: 0, secondsLeft: 0, streakAfter: 1, lifeLost: false, lifeGained: false };
    for (let i = 0; i < 14; i++) recordAnswer(meta, hit);
    expect(specialistOpen(meta, "sport")).toBe(false);
    recordAnswer(meta, hit);
    expect(specialistOpen(meta, "sport")).toBe(true);
  });
  it("count nothing in a practice daily", () => {
    const meta = createMeta(store());
    const q = BANK.byCat.get("sport")![0]!;
    const hit = { question: q, stake: "wild" as const, choice: 0, correct: true, deadAir: false, won: 100, lost: 0, secondsLeft: 0, streakAfter: 12, lifeLost: false, lifeGained: false };
    recordAnswer(meta, hit, true);
    expect(meta.stat("m-sport")).toBe(0);
    expect(meta.stat(STAT.correct)).toBe(0);
    expect(meta.stat(STAT.bestStreak)).toBe(0);
  });
  it("lists the 12 stations", () => {
    expect(stationRows(createMeta(store()))).toHaveLength(12);
  });
});

describe("recording a round", () => {
  it("banks the score as lifetime points and moves the rank", () => {
    const meta = createMeta(store());
    expect(rank(meta)).toBe("Intern");
    const r = finished(true);
    const s = recordRoundEnd(meta, r);
    expect(meta.stat(STAT.points)).toBe(r.score);
    expect(s.rank).toBe(r.score >= 2000 ? "Caller" : "Intern");
  });
  it("announces a rank up once", () => {
    const meta = createMeta(store());
    meta.bump(STAT.points, 1990);
    const r = finished(true);
    const s = recordRoundEnd(meta, r);
    expect(s.rankedUp).toBe(true);
    expect(s.lines.some((l) => l.startsWith("New rank"))).toBe(true);
    expect(recordRoundEnd(meta, finished(true)).rankedUp).toBe(false);
  });
  it("counts a result towards the streak", () => {
    const meta = createMeta(store());
    recordRoundEnd(meta, finished(false));
    expect(meta.streak().count).toBe(1);
  });
  it("unlocks A perfect Quick 10 only when all 10 are right", () => {
    const meta = createMeta(store());
    recordRoundEnd(meta, finished(false));
    expect(meta.hasAchievement("perfect-quick")).toBe(false);
    const s = recordRoundEnd(meta, finished(true));
    expect(meta.hasAchievement("perfect-quick")).toBe(true);
    expect(s.lines.some((l) => l.includes("perfect Quick 10"))).toBe(true);
  });
  it("sets the marathon best for a Go live run", () => {
    const meta = createMeta(store());
    const r = new Round({ mode: "live", bank: BANK, seed: 1 });
    for (let i = 0; i < 20; i++) {
      const p = r.begin()!;
      r.answer(p.correct, 6);
    }
    for (let i = 0; i < 3; i++) {
      const p = r.begin()!;
      r.answer((p.correct + 1) % 4, 6);
    }
    recordRoundEnd(meta, r);
    expect(meta.stat(STAT.marathon)).toBe(23);
    expect(meta.hasAchievement("marathon-20")).toBe(true);
    expect(meta.hasAchievement("marathon-40")).toBe(false);
  });
  it("banks points from a lost Go live run", () => {
    const meta = createMeta(store());
    const r = new Round({ mode: "live", bank: BANK, seed: 1 });
    const p = r.begin()!;
    r.answer(p.correct, 6);
    while (!r.over) {
      const q = r.begin()!;
      r.answer((q.correct + 1) % 4, 6);
    }
    recordRoundEnd(meta, r);
    expect(meta.stat(STAT.points)).toBe(r.score);
    expect(r.score).toBeGreaterThan(0);
  });
});

describe("daily", () => {
  it("counts the first attempt of the day and shares the marks and stakes, never a question", () => {
    const storage = store();
    const meta = at(storage, "2026-12-05");
    const r = dailyRound("2026-12-05");
    const s = recordRoundEnd(meta, r, "2026-12-05");
    expect(s.practice).toBe(false);
    expect(s.firstDaily).toBe(true);
    expect(meta.daily().done).toBe(true);
    expect(meta.daily().best).toBe(r.score);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(s.share).toContain("Dead Air #5");
    expect(s.share).toContain("✓✓✓✓✓✓✓✓✓✓");
    expect(s.share).toContain("S S S S S S S S S S");
    for (const q of r.history) {
      expect(s.share).not.toContain(q.question.q);
      expect(s.share).not.toContain(q.question.a[0]);
    }
  });
  it("makes the second attempt a practice round that pays no points, streak or daily", () => {
    const storage = store();
    const meta = at(storage, "2026-12-05");
    const first = recordRoundEnd(meta, dailyRound("2026-12-05"), "2026-12-05");
    const points = meta.stat(STAT.points);
    const second = recordRoundEnd(meta, dailyRound("2026-12-05"), "2026-12-05");
    expect(first.practice).toBe(false);
    expect(second.practice).toBe(true);
    expect(meta.stat(STAT.points)).toBe(points);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(second.lines[0]).toMatch(/Practice/);
  });
  it("marks a Relaxed daily in the share text", () => {
    const meta = at(store(), "2026-12-05");
    const set = dailySet(BANK, "2026-12-05");
    const r = new Round({ mode: "daily", bank: BANK, seed: 1, relaxed: true, daily: { questions: set.questions, key: set.key } });
    while (!r.over) {
      const p = r.begin()!;
      r.answer(p.correct, 9);
    }
    expect(recordRoundEnd(meta, r, "2026-12-05").share).toContain("relaxed");
  });
  it("continues a streak across days and shows it on the title", () => {
    const storage = store();
    recordRoundEnd(at(storage, "2026-12-05"), dailyRound("2026-12-05"), "2026-12-05");
    const next = at(storage, "2026-12-06");
    expect(titleLine(next)).toContain("Play today to keep it");
    recordRoundEnd(next, dailyRound("2026-12-06"), "2026-12-06");
    expect(next.streak().count).toBe(2);
    expect(titleLine(next)).toContain("Streak 2 days");
  });
});

describe("saved progress", () => {
  it("round trips and follows its shape", () => {
    const p = freshProgress();
    p.relaxed = true;
    p.bestQuick = 900;
    p.seen = ["space-1", "music-4"];
    expect(sanitiseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it("gives a fresh save for junk of the wrong type", () => {
    for (const bad of [null, 5, "x", [], { v: 1, seen: "nope", relaxed: "yes", bestQuick: -4 }]) {
      const p = sanitiseProgress(bad);
      expect(p.seen).toEqual([]);
      expect(p.relaxed).toBe(false);
      expect(p.bestQuick).toBe(0);
    }
  });
  it("drops bad ids in the seen list but keeps good settings", () => {
    const p = sanitiseProgress({ seen: ["a", 4, null, "b"], relaxed: true });
    expect(p.seen).toEqual(["a", "b"]);
    expect(p.relaxed).toBe(true);
  });
  it("restarts the seen list once every question has been seen", () => {
    const p = freshProgress();
    markSeen(p, ["a", "b"], 5);
    expect(p.seen).toEqual(["a", "b"]);
    markSeen(p, ["c", "d", "e"], 5);
    expect(p.seen).toEqual([]);
  });
  it("is never longer than 360 ids", () => {
    const p = freshProgress();
    markSeen(p, Array.from({ length: 400 }, (_, i) => `q${i}`), 1000);
    expect(p.seen.length).toBeLessThanOrEqual(360);
  });
});

describe("storage that cannot save", () => {
  it("still plays: a Meta on blocked storage works in memory", () => {
    const blocked = new SafeStorage("da-blocked", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } });
    const meta = createMeta(blocked);
    expect(() => recordRoundEnd(meta, finished(true))).not.toThrow();
  });
});
