import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Meta, SafeStorage } from "@bg/core";
import { sanitise } from "../../../packages/core/src/meta";
import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { ACHIEVEMENTS, COLLECTION, createMeta, dailyLine, dailyShare, dailyStreakLine, recordSolveMeta } from "./meta";
import { loadProgress, recordSolve } from "./progress";
import { totalStars } from "./stars";

/**
 * Golden file for the Unity port's Meta layer (#310, docs/unity-port-beam-blend.md): the streak with grace days,
 * achievements, world badges, the daily lines and the share text. Writes only when PARITY_OUT is set:
 *
 *   PARITY_OUT=<path-to>/android-games/beam-blend/Assets/Tests/Golden npx vitest run games/light-puzzle/src/parity-export-meta.test.ts
 */
const OUT = process.env.PARITY_OUT;

function write(name: string, data: unknown): void {
  const file = resolve(OUT!, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data)}\n`);
}

/** A small fixed generator so the script is the same every run. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe.skipIf(!OUT)("Beam Blend meta parity export", () => {
  it("writes a scripted run of solves and dailies on a moving clock", () => {
    const start = new Date(2026, 11, 1, 12);
    let offset = 0;
    const at = (n: number): Date => new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 12);
    const storage = new SafeStorage("bb-meta-export", null);
    const meta = new Meta({ gameId: "light-puzzle", storage, now: () => at(offset), collection: COLLECTION, achievements: ACHIEVEMENTS });
    const p = loadProgress(new SafeStorage("bb-progress-export", null));
    const rnd = lcg(310);
    const jumps = [0, 0, 1, 1, 1, 1, 1, 1, 2, 3, 9, -1];
    const steps: unknown[] = [];
    let next = 0;
    for (let i = 0; i < 260; i++) {
      offset = Math.max(0, offset + jumps[Math.floor(rnd() * jumps.length)]!);
      // Climb through the levels in order, sometimes replaying an earlier one, so worlds and stars fill up.
      const daily = rnd() < 0.3;
      let li = Math.floor(rnd() * Math.min(LEVELS.length, next + 1));
      if (rnd() < 0.5) li = Math.min(next, LEVELS.length - 1);
      const lv = LEVELS[li]!;
      const par = daily ? 3 + Math.floor(rnd() * 6) : lv.par;
      const moves = par + (rnd() < 0.6 ? 0 : Math.floor(rnd() * 4)) - (rnd() < 0.1 && par > 1 ? 1 : 0);
      const assisted = rnd() < 0.2;
      let rec: ReturnType<typeof recordSolveMeta>;
      if (daily) {
        rec = recordSolveMeta(meta, p, LEVELS, { daily: true, moves, par, prevBest: undefined, assisted });
      } else {
        const prevBest = p.best[lv.id];
        recordSolve(p, lv.id, moves, li, LEVELS.length, assisted);
        rec = recordSolveMeta(meta, p, LEVELS, { daily: false, moves, par, prevBest, assisted });
        if (li === next && next < LEVELS.length - 1) next++;
      }
      const st = meta.streak();
      steps.push({
        offset,
        today: meta.today(),
        daily,
        level: li,
        moves,
        par,
        assisted,
        lines: rec.lines,
        change: rec.streak,
        streak: st,
        dailyDone: meta.daily().done,
        dailyBest: meta.daily().best,
        dailyLine: dailyLine(meta),
        streakLine: daily ? dailyStreakLine(meta, rec.streak) : null,
        share: daily ? dailyShare(meta, moves, par, assisted) : null,
        stats: { solves: meta.stat("solves"), perfects: meta.stat("perfects"), stars: meta.stat("stars"), dailies: meta.stat("dailies") },
        stars: totalStars(p, LEVELS),
        collected: [...meta.collected()],
        achievements: meta.achievements().map((a) => [a.def.id, a.unlocked, a.progress]),
        history: meta.history().map((h) => [h.day, h.score]),
      });
    }
    // A clock that has gone quiet for a long time: the streak reads as broken without any new play.
    offset += 40;
    const idle = { streak: meta.streak(), dailyLine: dailyLine(meta), daily: meta.daily().done };
    write("meta.json", { gameId: "light-puzzle", start: "2026-12-01", steps, idle });
    expect(steps.length).toBe(260);
    expect(ACHIEVEMENTS.length).toBeGreaterThan(0);
  });

  it("writes how damaged saves are read", () => {
    const raws: unknown[] = [
      null,
      "text",
      [],
      {},
      { streak: { count: 5, best: 3, last: "2026-12-01", grace: 1 } },
      { streak: { count: 5, best: 9, last: "nope", grace: -4 } },
      { streak: { count: "x", best: null, last: "2026-02-30" } },
      { daily: { day: "2026-12-01", done: true, best: 4 }, reward: { last: "2026-12-01", total: 12.7 } },
      { daily: { day: "", done: true, best: "no" } },
      { collected: ["world-1", "world-1", 3, "world-9"], unlocked: ["stars-10", "ghost", 7], stats: { solves: 3, perfects: "a", stars: Number.POSITIVE_INFINITY } },
      { history: [{ day: "2026-12-01", score: 4 }, { day: "bad", score: 1 }, { day: "2026-12-02", score: "x" }, { day: "2026-12-03", score: 6 }] },
      { history: Array.from({ length: 40 }, (_, i) => ({ day: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`, score: i })) },
    ];
    const cases = raws.map((raw) => {
      const s = sanitise(raw);
      // What the game shows from it: Meta drops unknown badges and achievements on load.
      const storage = new SafeStorage("bb-meta-damaged", null);
      storage.set("meta", raw);
      const m = createMeta(storage);
      return { raw, sanitised: s, collected: [...m.collected()], unlocked: m.achievements().filter((a) => a.unlocked).map((a) => a.def.id), stats: { solves: m.stat("solves"), perfects: m.stat("perfects"), stars: m.stat("stars") } };
    });
    write("meta-damaged.json", { cases });
    expect(cases.length).toBe(raws.length);
  });
});
