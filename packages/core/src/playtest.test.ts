import { describe, expect, it, vi } from "vitest";
import { MAX_EVENTS, PlaytestLog, attachPlaytest, playtestEnabled, playtestEvent } from "./playtest";
import { PASS, analyse, crewChanged, median, toMarkdown, type LogEvent, type LogSummary } from "./playtest-analysis";

function clock(start = 0) {
  let t = start;
  return { now: () => t, set: (v: number) => void (t = v), advance: (d: number) => void (t += d) };
}

describe("PlaytestLog", () => {
  it("records the first input once, each run's length, and session time", () => {
    const c = clock(1000);
    const log = new PlaytestLog("g", "T1", c.now, () => ({ width: 1280, height: 720 }));
    log.input();
    c.advance(500);
    log.input();
    c.advance(2500);
    log.runStart();
    c.advance(30_000);
    log.runEnd();
    c.advance(1000);
    log.runStart();
    c.advance(5000);
    const s = log.summary();
    expect(s.firstInputMs).toBe(1000);
    expect(s.runCount).toBe(2);
    expect(s.runs[0]).toMatchObject({ startMs: 4000, endMs: 34_000, durationMs: 30_000 });
    // The second run is still going: counted up to now in playMs, with no end yet.
    expect(s.runs[1]!.endMs).toBeNull();
    expect(s.playMs).toBe(30_000 + 5000);
    expect(s.sessionMs).toBe(40_000);
    expect(s.who).toBe("T1");
  });

  it("records game events with their time, trims long text, and stops at the cap", () => {
    const c = clock(100);
    const log = new PlaytestLog("g", "", c.now, () => null);
    expect(log.summary().events).toEqual([]);
    log.event("crew_assign", "drone");
    c.advance(900);
    log.event("x".repeat(60));
    const s = log.summary();
    expect(s.events[0]).toEqual({ tMs: 100, name: "crew_assign", detail: "drone" });
    expect(s.events[1]).toEqual({ tMs: 1000, name: "x".repeat(40) });
    for (let i = 0; i < MAX_EVENTS + 5; i++) log.event("e");
    expect(log.summary().events).toHaveLength(MAX_EVENTS);
  });

  it("ignores a second start while a run is open and an end with no run", () => {
    const c = clock();
    const log = new PlaytestLog("g", "", c.now, () => null);
    log.runEnd();
    log.runStart();
    log.runStart();
    expect(log.summary().runCount).toBe(1);
  });
});

describe("playtestEvent", () => {
  it("does nothing when no playtest log is attached", () => {
    expect(() => playtestEvent("crew_assign", "drone")).not.toThrow();
  });
});

describe("playtestEnabled / attachPlaytest", () => {
  it("is on only with ?playtest in the address", () => {
    expect(playtestEnabled("?playtest=1")).toBe(true);
    expect(playtestEnabled("?playtest")).toBe(true);
    expect(playtestEnabled("?day=3")).toBe(false);
    expect(playtestEnabled("")).toBe(false);
  });

  it("records nothing and returns null without the flag (and without a window, as in this test run)", () => {
    const portal = { onGameplay: () => { throw new Error("should not subscribe"); } };
    // vitest runs with isolate:false, so another test file may have left a `window` global behind: remove it here.
    vi.stubGlobal("window", undefined);
    try {
      expect(attachPlaytest("g", portal, "?x=1")).toBeNull();
      expect(attachPlaytest("g", portal, "?playtest=1")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

const log = (o: Partial<LogSummary> & { runs?: LogSummary["runs"] }): LogSummary => {
  const runs = o.runs ?? [{ startMs: 5000, endMs: 35_000, durationMs: 30_000 }];
  return { gameId: "g", firstInputMs: 2000, sessionMs: 9 * 60_000, playMs: 8 * 60_000, runCount: runs.length, runs, ...o };
};

describe("analyse", () => {
  it("median handles empty, odd and even lists", () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("passes five testers who all start, replay, stay 8+ minutes and get into play in under 10 s", () => {
    const two = [{ startMs: 5000, endMs: 20_000, durationMs: 15_000 }, { startMs: 25_000, endMs: 50_000, durationMs: 25_000 }];
    const [r] = analyse(Array.from({ length: 5 }, () => log({ runs: two })));
    expect(r!.testers).toBe(5);
    expect(r!.checks.every((c) => c.pass)).toBe(true);
    expect(r!.passes).toBe(true);
  });

  it("applies the 4-of-5 and 3-of-5 lines", () => {
    const one = log({});
    const none = log({ runs: [], runCount: 0 });
    const two = log({ runs: [one.runs[0]!, { startMs: 40_000, endMs: 60_000, durationMs: 20_000 }], runCount: 2 });
    const [r] = analyse([one, one, two, two, two]);
    expect(r!.checks.find((c) => c.name === "Played a second run")!.pass).toBe(true); // 3 of 5
    const [r2] = analyse([none, none, one, one, one]);
    expect(r2!.checks.find((c) => c.name === "Started playing")!.pass).toBe(false); // 3 of 5 < 4 of 5
    const [r3] = analyse([one, one, one, one, two]);
    expect(r3!.checks.find((c) => c.name === "Played a second run")!.pass).toBe(false); // 1 of 5
  });

  it("fails a short median session and a slow start into play", () => {
    const slow = log({ sessionMs: 3 * 60_000, firstInputMs: 1000, runs: [{ startMs: 20_000, endMs: 30_000, durationMs: 10_000 }] });
    const [r] = analyse(Array.from({ length: 5 }, () => slow));
    expect(r!.checks.find((c) => c.name === "Median session")!.pass).toBe(false);
    expect(r!.checks.find((c) => c.name === "Input to first run")!.pass).toBe(false);
    expect(r!.passes).toBe(false);
  });

  it("is not a verdict with fewer testers than the framework asks for, and says so", () => {
    const reports = analyse([log({}), log({})]);
    expect(reports[0]!.passes).toBe(false);
    expect(toMarkdown(reports)).toContain(`the framework asks for ${PASS.minTesters}`);
  });

  it("groups by game and skips entries with no game id", () => {
    const reports = analyse([log({ gameId: "a" }), log({ gameId: "b" }), log({ gameId: "a" }), {} as LogSummary]);
    expect(reports.map((r) => `${r.gameId}:${r.testers}`).sort()).toEqual(["a:2", "b:1"]);
  });
});

describe("Pebble Colony crew check", () => {
  const ev = (...xs: [number, string, string?][]): LogEvent[] => xs.map(([tMs, name, detail]) => ({ tMs, name, ...(detail ? { detail } : {}) }));
  const shown: [number, string] = [60_000, "crew_buttons_shown"];
  const colony = (events?: LogEvent[]): LogSummary => log({ gameId: "idle-colony", ...(events ? { events } : {}) });

  it("counts a second crew decision within 10 minutes of the buttons showing, and not the first one alone", () => {
    expect(crewChanged(colony(ev(shown, [70_000, "crew_assign", "drone"])))).toBe("no");
    expect(crewChanged(colony(ev(shown, [70_000, "crew_assign", "drone"], [200_000, "crew_assign", "smelter"])))).toBe("yes");
    expect(crewChanged(colony(ev(shown, [70_000, "crew_assign", "drone"], [200_000, "crew_unassign", "drone"])))).toBe("yes");
  });

  it("ignores a second decision made after the 10 minute window, or before the buttons showed", () => {
    expect(crewChanged(colony(ev(shown, [70_000, "crew_assign", "drone"], [60_000 + PASS.crewWindowMs + 1, "crew_assign", "smelter"])))).toBe("no");
    expect(crewChanged(colony(ev([10_000, "crew_assign", "drone"], [20_000, "crew_assign", "drone"], shown)))).toBe("no");
  });

  it("says never-shown when the buttons never appeared, and for logs with no events at all", () => {
    expect(crewChanged(colony(ev([5000, "seam_start", "drone"])))).toBe("never-shown");
    expect(crewChanged(colony())).toBe("never-shown");
  });

  it("adds the 3-of-5 check and notes for Pebble Colony only", () => {
    const yes = colony(ev(shown, [70_000, "crew_assign", "drone"], [90_000, "crew_assign", "smelter"], [95_000, "seam_start", "smelter"], [99_000, "seam_staffed", "smelter"]));
    const no = colony(ev(shown, [70_000, "crew_assign", "drone"]));
    const never = colony();
    const [pass] = analyse([yes, yes, yes, no, never]);
    const crew = pass!.checks.find((c) => c.name === "Made a second crew decision")!;
    expect(crew.value).toBe("3 of 5");
    expect(crew.pass).toBe(true);
    expect(pass!.notes.join(" ")).toContain("never appeared for 1 of 5");
    expect(pass!.notes.join(" ")).toContain("Rich seams seen 3, answered with crew on the named line 3");
    const [fail] = analyse([yes, yes, no, no, never]);
    expect(fail!.checks.find((c) => c.name === "Made a second crew decision")!.pass).toBe(false);
    const [other] = analyse([log({ gameId: "other" })]);
    expect(other!.checks.some((c) => c.name === "Made a second crew decision")).toBe(false);
    expect(other!.notes).toEqual([]);
    expect(toMarkdown([pass!])).toContain("Rich seams seen");
  });
});
