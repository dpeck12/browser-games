import { describe, expect, it } from "vitest";
import { Presenter, type PresenterEvent } from "./presenter";
import { LEVELS } from "./levels";
import { applySwap, newLevel, type State } from "./sim/board";
import { greedy, random } from "./sim/bots";
import { Rng } from "@bg/core";

/**
 * The refresh-rate audit for a turn-based game: the sim has no clock, so what must not depend on the display rate is the
 * animation. The same game is replayed through the presenter at 60, 144 and 240 Hz, exact and jittered (and once with one
 * huge frame). The events it reports, and the picture it ends on, must be the same every time.
 */
const RATES: Array<[number, number]> = [[60, 0], [144, 0], [240, 0], [60, 0.4], [144, 0.4], [240, 0.4]];

function noise(k: number): number {
  let x = (k * 1103515245 + 12345) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  x = Math.imul(x, 2246822519) >>> 0;
  return ((x >>> 8) / 8388608) * 2 - 1;
}

interface Trace {
  events: string[];
  consistent: boolean[];
  finalKinds: number[];
  score: number;
}

function replay(levelId: number, hz: number, jitter: number, bigFrame = false): Trace {
  const def = LEVELS[levelId - 1]!;
  const st: State = newLevel(def, def.seed + 7);
  const pres = new Presenter();
  pres.sync(st);
  const events: string[] = [];
  const consistent: boolean[] = [];
  const rng = new Rng(3);
  let frame = 0;
  const log = (e: PresenterEvent): void => {
    events.push(e.type === "pop" ? `pop${e.step.cascade}:${e.step.cleared.length}` : e.type === "fall" ? `fall${e.step.moves.length}/${e.step.spawns.length}` : e.type);
  };
  for (let move = 0; move < 12 && st.status === "playing"; move++) {
    const m = (move % 3 === 2 ? random : greedy)(st, rng);
    if (!m) break;
    const r = applySwap(st, m[0], m[1]);
    pres.play(r, st);
    for (let guard = 0; pres.busy && guard < 100000; guard++) {
      const dt = bigFrame ? 5 : (1 / hz) * (1 + jitter * noise(frame++));
      for (const e of pres.update(dt)) log(e);
    }
    expect(pres.busy).toBe(false);
    consistent.push(pres.consistent);
  }
  return { events, consistent, finalKinds: pres.vis.map((v) => (v ? v.kind : -1)), score: st.score };
}

describe("presenter", () => {
  for (const level of [1, 7, 13, 17, 25]) {
    it(`level ${level}: the picture built from the steps equals the sim board after every move`, () => {
      const t = replay(level, 60, 0);
      expect(t.consistent.length).toBeGreaterThan(0);
      expect(t.consistent.every(Boolean)).toBe(true);
    });

    it(`level ${level}: same events and same end at 60, 144 and 240 Hz, with and without jitter, and with one huge frame`, () => {
      const base = replay(level, 60, 0);
      for (const [hz, jitter] of RATES) {
        const r = replay(level, hz, jitter);
        expect(r.events, `${hz} Hz +/-${jitter * 100}%`).toEqual(base.events);
        expect(r.finalKinds).toEqual(base.finalKinds);
        expect(r.score).toBe(base.score);
      }
      const big = replay(level, 60, 0, true);
      expect(big.events).toEqual(base.events);
      expect(big.finalKinds).toEqual(base.finalKinds);
    });
  }

  it("reduced motion plays every step in one update and ends on the same picture", () => {
    const def = LEVELS[0]!;
    const a = newLevel(def);
    const b = newLevel(def);
    const slow = new Presenter();
    const fast = new Presenter();
    fast.instant = true;
    slow.sync(a);
    fast.sync(b);
    const m = greedy(a, new Rng(1))!;
    slow.play(applySwap(a, m[0], m[1]), a);
    fast.play(applySwap(b, m[0], m[1]), b);
    while (slow.busy) slow.update(0.05);
    fast.update(0);
    expect(fast.busy).toBe(false);
    expect(fast.vis.map((v) => v?.kind ?? -1)).toEqual(slow.vis.map((v) => v?.kind ?? -1));
  });

  it("a refused swap bounces and ends with nothing changed", () => {
    const st = newLevel(LEVELS[0]!);
    const pres = new Presenter();
    pres.sync(st);
    const before = pres.vis.map((v) => v?.kind ?? -1);
    pres.bounce(0, 1);
    const events: string[] = [];
    for (let g = 0; g < 1000 && pres.busy; g++) for (const e of pres.update(1 / 60)) events.push(e.type);
    expect(events).toContain("invalid");
    expect(pres.vis.map((v) => v?.kind ?? -1)).toEqual(before);
    for (const v of pres.vis) expect(v && (v.dx !== 0 || v.dy !== 0)).toBeFalsy();
  });
});
