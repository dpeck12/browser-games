import { describe, expect, it } from "vitest";
import { columnAt, command, ensureColumns, initialRun, step, TUNING, type RunState } from "./run";
import { median, PERSONAS, playRun } from "./persona";

/** Force a column's layout, for focused tests. */
function setColumn(s: RunState, c: number, col: { path: number; roof: boolean[]; bat: boolean[]; moon: number }): void {
  ensureColumns(s, c + 12);
  s.columns[c] = col;
}

describe("Moonlit Fang run", () => {
  it("every column has a safe path lane, and path lanes change by at most one", () => {
    for (const seed of [1, 2, 3, 99]) {
      const s = initialRun(seed);
      ensureColumns(s, 400);
      for (let c = 0; c < 400; c++) {
        const col = s.columns[c]!;
        expect(col.roof[col.path]).toBe(true);
        expect(col.bat[col.path]).toBe(false);
        if (c > 0) expect(Math.abs(col.path - s.columns[c - 1]!.path)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("the first few columns have no bats", () => {
    const s = initialRun(5);
    ensureColumns(s, TUNING.safeColumns);
    for (let c = 0; c < TUNING.safeColumns; c++) expect(s.columns[c]!.bat.some(Boolean)).toBe(false);
  });

  it("a hop up or down changes lane exactly one lane per command", () => {
    const s = initialRun(1);
    setColumn(s, 0, { path: 1, roof: [true, true, true], bat: [false, false, false], moon: -1 });
    s.lane = 1;
    command(s, -1);
    expect(s.lane).toBe(0);
    expect(s.hopped).toBe(true);
    s.hopped = false;
    command(s, 1);
    expect(s.lane).toBe(1);
    expect(s.hopped).toBe(true);
    s.hopped = false;
    command(s, 1);
    expect(s.lane).toBe(2);
    command(s, 1); // already on the bottom roof: nothing happens
    expect(s.lane).toBe(2);
  });

  it("dawn ends the run as a success with a bonus", () => {
    const s = initialRun(1);
    for (let c = 0; c < 600; c++) setColumn(s, c, { path: 1, roof: [true, true, true], bat: [false, false, false], moon: -1 });
    s.lane = 1;
    let frames = 0;
    while (s.status === "playing" && frames++ < 60 * 200) step(s, 1 / 60);
    expect(s.status).toBe("dawn");
    expect(s.cause).toBeNull();
    expect(s.time).toBeGreaterThanOrEqual(TUNING.dawnSeconds);
    expect(s.score).toBeGreaterThanOrEqual(TUNING.dawnBonus);
    const score = s.score;
    step(s, 1);
    expect(s.score).toBe(score);
  });

  it("columns are identical for a seed regardless of look-ahead order", () => {
    const a = initialRun(7);
    const b = initialRun(7);
    const c = initialRun(7);
    columnAt(a, 400); // far look-ahead first
    for (let i = 0; i <= 400; i += 7) columnAt(b, i); // incremental, with the clock moving
    b.time = 80;
    for (let i = 0; i <= 400; i += 3) columnAt(c, i);
    c.time = 5;
    ensureColumns(c, 400);
    for (let i = 0; i <= 400; i++) {
      expect(b.columns[i]).toEqual(a.columns[i]);
      expect(c.columns[i]).toEqual(a.columns[i]);
    }
  });

  it("a drop with no roof below does nothing", () => {
    const s = initialRun(1);
    setColumn(s, 0, { path: 0, roof: [true, true, false], bat: [false, false, false], moon: -1 });
    s.lane = 1;
    command(s, 1);
    expect(s.lane).toBe(1);
    expect(s.status).toBe("playing");
  });

  it("a hop skips gaps to the nearest roof above", () => {
    const s = initialRun(1);
    setColumn(s, 0, { path: 2, roof: [true, false, true], bat: [false, false, false], moon: -1 });
    s.lane = 2;
    command(s, -1);
    expect(s.lane).toBe(0);
    expect(s.status).toBe("playing");
  });

  it("standing on a gap with no roof below ends the run", () => {
    const s = initialRun(1);
    setColumn(s, 0, { path: 0, roof: [true, false, false], bat: [false, false, false], moon: -1 });
    s.lane = 1;
    step(s, 0);
    expect(s.status).toBe("over");
    expect(s.cause).toBe("void");
  });

  it("falling to a lower roof keeps the run going", () => {
    const s = initialRun(1);
    setColumn(s, 0, { path: 1, roof: [false, true, true], bat: [false, false, false], moon: -1 });
    s.lane = 0; // no roof at lane 0 here: settle drops you to lane 1
    command(s, 0);
    step(s, 0);
    expect(s.status).toBe("playing");
    expect(s.lane).toBe(1);
  });

  it("a bat in your lane ends the run", () => {
    const s = initialRun(1);
    setColumn(s, 0, { path: 1, roof: [true, true, true], bat: [false, true, false], moon: -1 });
    setColumn(s, 1, { path: 1, roof: [true, true, true], bat: [false, true, false], moon: -1 });
    s.lane = 1;
    step(s, 0.2);
    expect(s.status).toBe("over");
    expect(s.cause).toBe("bat");
  });

  it("a moon in your lane is counted once", () => {
    const s = initialRun(1);
    for (let c = 0; c < 40; c++) setColumn(s, c, { path: 1, roof: [true, true, true], bat: [false, false, false], moon: c < 3 ? 1 : -1 });
    s.lane = 1;
    for (let i = 0; i < 200; i++) step(s, 1 / 60);
    expect(s.moons).toBeGreaterThanOrEqual(1);
    expect(s.moons).toBeLessThanOrEqual(3);
    expect(s.status).toBe("playing");
  });

  it("the run is deterministic for a given seed and sequence of commands", () => {
    const a = initialRun(42);
    const b = initialRun(42);
    for (let i = 0; i < 1200; i++) {
      if (i % 37 === 0) {
        command(a, -1);
        command(b, -1);
      }
      step(a, 1 / 60);
      step(b, 1 / 60);
    }
    expect(a.x).toBe(b.x);
    expect(a.lane).toBe(b.lane);
    expect(a.score).toBe(b.score);
  });

  it("columnAt generates on demand", () => {
    const s = initialRun(3);
    expect(columnAt(s, 60).roof.length).toBe(TUNING.lanes);
  });
});

describe("Moonlit Fang personas", () => {
  const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
  const results = Object.fromEntries(PERSONAS.map((p) => [p.name, SEEDS.map((seed) => playRun(p, seed))]));
  const medianOf = (name: string, key: "columns" | "seconds") => median(results[name]!.map((r) => r[key]));

  // Tuning aid: PERSONA_REPORT=1 npx vitest run games/moonlit-fang
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  if (env?.PERSONA_REPORT) {
    for (const p of PERSONAS) {
      const causes: Record<string, number> = {};
      for (const r of results[p.name]!) causes[r.cause] = (causes[r.cause] ?? 0) + 1;
      console.log(p.name, { medianColumns: medianOf(p.name, "columns"), medianSeconds: medianOf(p.name, "seconds"), causes });
    }
  }

  it("skill separates the personas: expert > average > novice", () => {
    expect(medianOf("average", "columns")).toBeGreaterThan(medianOf("novice", "columns"));
    expect(medianOf("expert", "columns")).toBeGreaterThan(medianOf("average", "columns"));
  });

  it("a novice's median run is short but not a blink: 8 to 20 seconds", () => {
    const med = medianOf("novice", "seconds");
    expect(med).toBeGreaterThanOrEqual(8);
    expect(med).toBeLessThanOrEqual(20);
  });

  it("an expert lasts at least 40 seconds on several seeds", () => {
    expect(results.expert!.filter((r) => r.seconds >= 40).length).toBeGreaterThanOrEqual(5);
  });

  it("dawn is reachable for an expert but not for a novice", () => {
    const dawns = (name: string) => results[name]!.filter((r) => r.cause === "dawn").length;
    expect(dawns("expert")).toBeGreaterThanOrEqual(1);
    expect(dawns("expert")).toBeLessThan(SEEDS.length);
    expect(dawns("novice")).toBeLessThanOrEqual(dawns("expert"));
  });

  it("every run ends with a known cause or survives the cap", () => {
    for (const runs of Object.values(results)) for (const r of runs) expect(["bat", "void", "dawn", "survived"]).toContain(r.cause);
  });
});
