import { describe, expect, it } from "vitest";
import { Meta, dailySeed, dayKey, daysBetween, isDayKey, sanitise, type AchievementDef } from "./meta";
import { SafeStorage, type SaveBackend } from "./storage";

/** A clock you can move, in local time. */
function clock(start = "2026-11-27") {
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  let t = new Date(y, m - 1, d, 12, 0, 0);
  return {
    now: () => t,
    day(n: number) {
      t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n, 12, 0, 0);
    },
  };
}

function mapBackend(seed: Record<string, string> = {}, throws = false): { b: SaveBackend; store: Map<string, string> } {
  const store = new Map(Object.entries(seed));
  return {
    store,
    b: {
      getItem: (k) => {
        if (throws) throw new DOMException("blocked", "SecurityError");
        return store.get(k) ?? null;
      },
      setItem: (k, v) => {
        if (throws) throw new DOMException("full", "QuotaExceededError");
        store.set(k, v);
      },
      removeItem: (k) => void store.delete(k),
    },
  };
}

const ACH: AchievementDef[] = [
  { id: "ten-wins", title: "Ten wins", stat: "wins", target: 10 },
  { id: "chain-5", title: "Chain of five", stat: "bestChain", target: 5 },
];

function make(opts: Partial<ConstructorParameters<typeof Meta>[0]> = {}) {
  const c = clock();
  const { b, store } = mapBackend();
  const storage = new SafeStorage("g", b);
  const meta = new Meta({ gameId: "word", storage, now: c.now, achievements: ACH, collection: ["a", "b", "c"], ...opts });
  return { meta, c, storage, store, b };
}

describe("day keys", () => {
  it("formats local days and validates real dates only", () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(isDayKey("2026-02-29")).toBe(false);
    expect(isDayKey("2028-02-29")).toBe(true);
    expect(isDayKey("2026-1-5")).toBe(false);
    expect(isDayKey(20261127)).toBe(false);
  });
  it("counts days across month, year and leap boundaries", () => {
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-11-27", "2026-11-20")).toBe(-7);
  });
  it("gives one daily seed per game per day", () => {
    expect(dailySeed("word", "2026-11-27")).toBe(dailySeed("word", "2026-11-27"));
    expect(dailySeed("word", "2026-11-27")).not.toBe(dailySeed("word", "2026-11-28"));
    expect(dailySeed("word", "2026-11-27")).not.toBe(dailySeed("trivia", "2026-11-27"));
  });
});

describe("streak", () => {
  it("starts, ignores repeats on the same day, and extends on consecutive days", () => {
    const { meta, c } = make();
    expect(meta.recordPlay()).toEqual({ kind: "started", count: 1 });
    expect(meta.recordPlay()).toEqual({ kind: "same-day", count: 1 });
    c.day(1);
    expect(meta.streak().status).toBe("at-risk");
    expect(meta.recordPlay()).toEqual({ kind: "extended", count: 2 });
    expect(meta.streak().status).toBe("played-today");
  });

  it("resets after a missed day when there is no grace, and keeps the best", () => {
    const { meta, c } = make();
    meta.recordPlay();
    c.day(1);
    meta.recordPlay();
    c.day(2);
    expect(meta.streak()).toMatchObject({ count: 0, status: "broken", best: 2 });
    expect(meta.recordPlay()).toEqual({ kind: "reset", count: 1, previous: 2 });
    expect(meta.streak().best).toBe(2);
  });

  it("earns a grace day every 7 days and spends it to cover a gap", () => {
    const { meta, c } = make();
    for (let i = 0; i < 7; i++) {
      meta.recordPlay();
      c.day(1);
    }
    expect(meta.streak()).toMatchObject({ count: 7, grace: 1, status: "at-risk" });
    c.day(1); // one missed day
    expect(meta.streak().status).toBe("protected");
    expect(meta.recordPlay()).toEqual({ kind: "saved", count: 8, graceUsed: 1 });
    expect(meta.streak().grace).toBe(0);
  });

  it("does not let grace cover a gap longer than the grace held", () => {
    const { meta, c } = make();
    for (let i = 0; i < 7; i++) {
      meta.recordPlay();
      c.day(1);
    }
    c.day(2); // two missed days, one grace
    expect(meta.streak().status).toBe("broken");
    expect(meta.recordPlay().kind).toBe("reset");
  });

  it("caps grace at the maximum", () => {
    const { meta, c } = make({ maxGrace: 2 });
    for (let i = 0; i < 28; i++) {
      meta.recordPlay();
      c.day(1);
    }
    expect(meta.streak().grace).toBe(2);
  });

  it("does nothing when the clock goes back", () => {
    const { meta, c } = make();
    meta.recordPlay();
    c.day(1);
    meta.recordPlay();
    c.day(-5);
    expect(meta.recordPlay()).toEqual({ kind: "clock-back", count: 2 });
    expect(meta.streak().count).toBe(2);
  });

  it("survives a reload", () => {
    const a = make();
    a.meta.recordPlay();
    a.c.day(1);
    a.meta.recordPlay();
    const again = new Meta({ gameId: "word", storage: a.storage, now: a.c.now });
    expect(again.streak().count).toBe(2);
  });
});

describe("daily challenge", () => {
  it("is open each new day with a fresh seed, and tracks the best", () => {
    const { meta, c } = make();
    const d1 = meta.daily();
    expect(d1).toMatchObject({ done: false, best: 0, seed: dailySeed("word", "2026-11-27") });
    expect(meta.submitDaily(40)).toMatchObject({ first: true, newBest: true, best: 40 });
    expect(meta.daily()).toMatchObject({ done: true, best: 40 });
    expect(meta.submitDaily(30)).toMatchObject({ first: false, newBest: false, best: 40 });
    expect(meta.submitDaily(55)).toMatchObject({ first: false, newBest: true, best: 55 });
    c.day(1);
    expect(meta.daily()).toMatchObject({ done: false, best: 0 });
    expect(meta.daily().seed).not.toBe(d1.seed);
  });

  it("supports lower-is-better scores", () => {
    const { meta } = make();
    meta.submitDaily(12, false);
    expect(meta.submitDaily(9, false).newBest).toBe(true);
    expect(meta.submitDaily(15, false).newBest).toBe(false);
    expect(meta.daily().best).toBe(9);
  });

  it("counts as playing today for the streak", () => {
    const { meta } = make();
    expect(meta.submitDaily(1).streak.kind).toBe("started");
    expect(meta.streak().status).toBe("played-today");
  });
});

describe("daily reward", () => {
  it("can be claimed once a day and grows with the streak", () => {
    const { meta, c } = make();
    expect(meta.claimReward()).toBe(10); // no streak yet
    expect(meta.claimReward()).toBeNull();
    expect(meta.rewardToday().available).toBe(false);
    c.day(1);
    meta.recordPlay(); // streak 1
    c.day(1); // streak 1 is at risk but still counts
    expect(meta.rewardToday()).toEqual({ available: true, amount: 12 });
    expect(meta.claimReward()).toBe(12);
    expect(meta.rewardTotal()).toBe(22);
  });

  it("never pays twice if the clock goes back", () => {
    const { meta, c } = make();
    meta.claimReward();
    c.day(-1);
    expect(meta.claimReward()).toBeNull();
  });

  it("caps the amount", () => {
    const { meta, c } = make({ reward: { base: 10, perStreakDay: 100, cap: 50 } });
    meta.recordPlay();
    c.day(1);
    meta.recordPlay();
    expect(meta.rewardToday().amount).toBe(50);
  });
});

describe("collection", () => {
  it("unlocks known items once and reports progress", () => {
    const { meta } = make();
    expect(meta.unlock("a")).toBe(true);
    expect(meta.unlock("a")).toBe(false);
    expect(meta.unlock("zzz")).toBe(false);
    expect(meta.has("a")).toBe(true);
    expect(meta.collectionProgress()).toEqual({ have: 1, total: 3 });
  });

  it("drops saved ids that left the catalogue", () => {
    const a = make();
    a.meta.unlock("a");
    a.meta.unlock("b");
    const smaller = new Meta({ gameId: "word", storage: a.storage, collection: ["a"] });
    expect(smaller.collected()).toEqual(["a"]);
  });

  it("accepts any id when there is no catalogue", () => {
    const { meta } = make({ collection: undefined });
    expect(meta.unlock("anything")).toBe(true);
  });
});

describe("achievements", () => {
  it("unlocks when a counter reaches its target, once, and reports progress", () => {
    const { meta } = make();
    expect(meta.bump("wins", 9)).toEqual([]);
    expect(meta.achievements()[0]).toMatchObject({ unlocked: false, progress: 0.9 });
    expect(meta.bump("wins").map((a) => a.id)).toEqual(["ten-wins"]);
    expect(meta.bump("wins")).toEqual([]);
    expect(meta.hasAchievement("ten-wins")).toBe(true);
  });

  it("setMax only raises", () => {
    const { meta } = make();
    meta.setMax("bestChain", 4);
    meta.setMax("bestChain", 2);
    expect(meta.stat("bestChain")).toBe(4);
    expect(meta.setMax("bestChain", 5).map((a) => a.id)).toEqual(["chain-5"]);
  });

  it("ignores NaN and Infinity", () => {
    const { meta } = make();
    expect(meta.bump("wins", NaN)).toEqual([]);
    expect(meta.setMax("bestChain", Infinity)).toEqual([]);
    expect(meta.stat("wins")).toBe(0);
  });
});

describe("history and share", () => {
  it("keeps the newest results up to the limit and the best score", () => {
    const { meta } = make({ historyLength: 3 });
    for (const s of [5, 9, 2, 4]) meta.recordResult(s);
    expect(meta.history().map((h) => h.score)).toEqual([9, 2, 4]);
    expect(meta.best()).toBe(9);
  });

  it("builds a plain share string and shows the streak only from day 2", () => {
    const { meta, c } = make();
    meta.recordPlay();
    expect(meta.share({ title: "Word", score: "4/6" })).toBe("Word 2026-11-27\nScore: 4/6");
    c.day(1);
    meta.recordPlay();
    expect(meta.share({ title: "Word", score: "3/6", extra: ["Hard mode"] })).toBe(
      "Word 2026-11-28\nScore: 3/6\nStreak: 2 days\nHard mode",
    );
  });
});

describe("robust saves", () => {
  it("starts fresh with garbage, wrong types and a throwing backend", () => {
    for (const raw of ["not json", "null", "42", "[]", '"x"', '{"streak":5,"collected":"a","stats":[1]}']) {
      const { b } = mapBackend({ "g:meta": raw });
      const m = new Meta({ gameId: "w", storage: new SafeStorage("g", b) });
      expect(m.streak()).toMatchObject({ count: 0, best: 0, status: "none" });
      expect(m.collected()).toEqual([]);
      expect(m.history()).toEqual([]);
    }
    const { b } = mapBackend({}, true);
    const m = new Meta({ gameId: "w", storage: new SafeStorage("g", b), now: clock().now });
    expect(() => m.recordPlay()).not.toThrow();
    expect(m.streak().count).toBe(1); // memory fallback keeps it for the session
  });

  it("works with no storage at all", () => {
    const m = new Meta({ gameId: "w", storage: new SafeStorage("g", null) });
    expect(() => {
      m.recordPlay();
      m.submitDaily(3);
      m.claimReward();
    }).not.toThrow();
  });

  it("repairs bad fields one by one", () => {
    const s = sanitise({
      streak: { count: -4, best: "x", last: "2026-13-40", grace: 1.9 },
      daily: { day: "nope", done: true, best: Infinity },
      reward: { last: 5, total: -3 },
      collected: ["a", 1, "a", null],
      stats: { good: 2, bad: "x", inf: Infinity },
      history: [{ day: "2026-11-27", score: 3 }, { day: "bad", score: 1 }, { day: "2026-11-27", score: NaN }, 7],
    });
    expect(s.streak).toEqual({ count: 0, best: 0, last: "", grace: 1 });
    expect(s.daily).toEqual({ day: "", done: false, best: 0 });
    expect(s.reward).toEqual({ last: "", total: 0 });
    expect(s.collected).toEqual(["a"]);
    expect(s.stats).toEqual({ good: 2 });
    expect(s.history).toEqual([{ day: "2026-11-27", score: 3 }]);
  });

  it("drops a streak that has no valid last day instead of continuing it", () => {
    expect(sanitise({ streak: { count: 9, best: 9, last: "", grace: 0 } }).streak.count).toBe(0);
  });
});
