import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAILY_POOL } from "./daily-pool";
import { dailyLevel, dayNumber, recordDaily } from "./daily";
import { LEVELS, TEXT } from "./levels";
import { loadProgress, markHintSeen, recordAttempt, recordHint, recordSolve, recordTime, hasSeenHint } from "./progress";
import { applyMove, boardKey, initialBoard, legalMoves, trace } from "./sim/board";
import { solve } from "./sim/solver";
import type { Board, Level, Move } from "./sim/types";
import { HINTED_MAX_STARS, gateFor, levelStars, maxStars, nextGate, starsFor, totalStars, worldOf, worldOpen } from "./stars";

/**
 * Golden files for the Unity port of Beam Blend (#310, docs/unity-port-beam-blend.md). The C# sim and rules replay these and
 * must match exactly. Writes only when PARITY_OUT is set:
 *
 *   PARITY_OUT=<path-to>/android-games/beam-blend/Assets/Tests/Golden npx vitest run games/light-puzzle/src/parity-export.test.ts
 *
 * The same run writes the level data the Unity game loads (`levels-data.json`, `daily-pool.json`).
 */
const OUT = process.env.PARITY_OUT;

function write(name: string, data: unknown): void {
  const file = resolve(OUT!, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data)}\n`);
}

function summary(l: Level) {
  return {
    id: l.id,
    name: l.name,
    width: l.width,
    height: l.height,
    par: l.par,
    tip: l.tip ?? null,
    walls: l.walls.map((w) => (w ? 1 : 0)),
    sources: l.sources,
    lanterns: l.lanterns,
    filters: l.filters,
    pieces: l.pieces,
  };
}

function traceSummary(level: Level, board: Board) {
  const t = trace(level, board);
  const segs = t.segments.map((s) => [s.x1, s.y1, s.x2, s.y2, s.color]).sort((a, b) => a.join(",").localeCompare(b.join(",")));
  return { segments: segs, received: t.received, lit: t.lit, solved: t.solved };
}

describe.skipIf(!OUT)("Beam Blend parity export", () => {
  const dailyLevels = Array.from({ length: 60 }, (_, i) => dailyLevel(new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)));

  it("writes the level data and parsed summaries", () => {
    write("levels-data.json", TEXT.map((t) => ({ id: t.id, name: t.name, par: t.par, tip: t.tip ?? null, map: t.map })));
    write("daily-pool.json", DAILY_POOL.map((e) => ({ seed: e.seed, par: e.par, map: e.map })));
    write("levels.json", { levels: LEVELS.map(summary), daily: dailyLevels.map(summary) });
    expect(LEVELS.length).toBe(TEXT.length);
  });

  it("writes random-walk trace goldens", () => {
    const all = [...LEVELS, ...dailyLevels.slice(0, 12)];
    const out = all.map((level, li) => {
      const rng = new Rng(1000 + li);
      let board = initialBoard(level);
      const steps = [{ move: null as Move | null, key: boardKey(board), ...traceSummary(level, board) }];
      for (let i = 0; i < 40; i++) {
        const moves = legalMoves(level, board);
        const move = rng.pick(moves);
        board = applyMove(board, move);
        steps.push({ move, key: boardKey(board), ...traceSummary(level, board) });
      }
      return { id: level.id, legalAtStart: legalMoves(level, initialBoard(level)).length, steps };
    });
    write("traces.json", out);
    expect(out.length).toBe(all.length);
  });

  it("writes solver goldens (par proofs and hints from scrambled boards)", () => {
    const all = [...LEVELS, ...dailyLevels.slice(0, 12)];
    const out = all.map((level, li) => {
      const s = solve(level);
      const rng = new Rng(7000 + li);
      let board = initialBoard(level);
      const hints = [];
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 4; k++) board = applyMove(board, rng.pick(legalMoves(level, board)));
        const h = solve(level, board);
        hints.push({ key: boardKey(board), solvable: h.solvable, minMoves: h.minMoves, path: h.path, states: h.states });
      }
      return { id: level.id, solvable: s.solvable, minMoves: s.minMoves, path: s.path, states: s.states, branching: s.branching, hints };
    });
    write("solves.json", out);
  });

  it("writes stars, progress and daily goldens", () => {
    const grid: unknown[] = [];
    for (const par of [1, 2, 3, 4, 5, 6, 7, 8, 9]) for (const moves of [undefined, 0, 1, par, par + 1, par + 2, par + 3, par + 5, par * 3]) for (const assisted of [false, true]) grid.push({ par, moves: moves ?? null, assisted, stars: starsFor(moves, par, assisted) });
    write("stars.json", { hintedMax: HINTED_MAX_STARS, grid });

    const p = loadProgress({ get: () => ({}) } as never);
    const log: unknown[] = [];
    const run = (op: Record<string, unknown>, fn: () => unknown) => {
      const result = fn();
      log.push({ op, result: result ?? null, progress: JSON.parse(JSON.stringify(p)), stars: totalStars(p, LEVELS), next: nextGate(p, LEVELS) });
    };
    const lv = (i: number) => LEVELS[i]!;
    run({ op: "attempt", id: lv(0).id }, () => recordAttempt(p, lv(0).id));
    run({ op: "hint", id: lv(0).id }, () => recordHint(p, lv(0).id));
    run({ op: "time", id: lv(0).id, s: 12.4 }, () => recordTime(p, lv(0).id, 12.4));
    run({ op: "time", id: lv(0).id, s: 3.3 }, () => recordTime(p, lv(0).id, 3.3));
    run({ op: "solve", i: 0, moves: 3, assisted: true }, () => recordSolve(p, lv(0).id, 3, 0, LEVELS.length, true));
    run({ op: "solve", i: 0, moves: 2, assisted: false }, () => recordSolve(p, lv(0).id, 2, 0, LEVELS.length, false));
    run({ op: "solve", i: 0, moves: 2, assisted: true }, () => recordSolve(p, lv(0).id, 2, 0, LEVELS.length, true));
    run({ op: "solve", i: 0, moves: 1, assisted: false }, () => recordSolve(p, lv(0).id, 1, 0, LEVELS.length, false));
    run({ op: "solve", i: 0, moves: 5, assisted: false }, () => recordSolve(p, lv(0).id, 5, 0, LEVELS.length, false));
    for (let i = 1; i < 12; i++) run({ op: "solve", i, moves: lv(i).par, assisted: false }, () => recordSolve(p, lv(i).id, lv(i).par, i, LEVELS.length, false));
    run({ op: "solve", i: 12, moves: lv(12).par + 1, assisted: false }, () => recordSolve(p, lv(12).id, lv(12).par + 1, 12, LEVELS.length, false));
    run({ op: "solve", i: 39, moves: lv(39).par + 9, assisted: true }, () => recordSolve(p, lv(39).id, lv(39).par + 9, 39, LEVELS.length, true));
    run({ op: "seen", id: "goal" }, () => markHintSeen(p, "goal"));
    run({ op: "seen", id: "goal" }, () => markHintSeen(p, "goal"));
    run({ op: "hasSeen", id: "goal" }, () => hasSeenHint(p, "goal"));
    run({ op: "hasSeen", id: "undo" }, () => hasSeenHint(p, "undo"));
    for (let i = 0; i < 35; i++) {
      const key = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
      run({ op: "daily", key, moves: 7 + (i % 3) }, () => recordDaily(p, key, 7 + (i % 3)));
    }
    run({ op: "daily", key: "2027-02-03", moves: 5 }, () => recordDaily(p, "2027-02-03", 5));
    run({ op: "daily", key: "2027-02-03", moves: 9 }, () => recordDaily(p, "2027-02-03", 9));
    const gates = LEVELS.map((_, i) => ({ i, world: worldOf(i), gate: gateFor(i), open: worldOpen(p, LEVELS, i) }));
    const stars = LEVELS.map((l) => ({ id: l.id, stars: levelStars(p, l) }));
    const loads = [
      {},
      { unlocked: 4, best: { "first-light": 2 } },
      { unlocked: "x", seenHints: ["goal", 5, "undo"], assisted: { a: true }, dailyDone: { "2026-12-01": 7 } },
      { best: null, attempts: { x: 2 }, assisted: 7 },
    ].map((input) => ({ input, output: loadProgress({ get: () => input } as never) }));
    write("progress.json", { log, gates, stars, maxStars: maxStars(LEVELS), loads });

    const keys = ["1970-01-01", "1970-01-02", "2026-12-02", "2027-03-01", "2028-02-29"];
    write("daily.json", { dayNumbers: keys.map((key) => ({ key, n: dayNumber(key) })), poolSize: DAILY_POOL.length });
    expect(log.length).toBeGreaterThan(40);
  });
});
