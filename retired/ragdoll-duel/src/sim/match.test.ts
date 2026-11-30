import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACTIONS, RIVALS, SWING_RANGE, createRivalAI, observe } from "./ai";
import { GROUND_Y } from "./fighter";
import { Match, type Action } from "./match";

const DT = 1 / 60;

function play(m: Match, seconds: number, policy: (m: Match) => [Action, Action]): number {
  let t = 0;
  while (t < seconds && m.result === null) {
    m.step(DT, policy(m));
    t += DT;
  }
  return t;
}

const gap = (m: Match) => Math.abs(m.fighters[0].position.x - m.fighters[1].position.x);
const swingInRange = (m: Match, i: 0 | 1): Action => (m.fighters[i].canSwing && gap(m) < SWING_RANGE ? "swing" : "idle");

describe("knights", () => {
  it("stand on their own and hop into range", () => {
    const m = new Match();
    let maxTilt = 0;
    for (let i = 0; i < 5 * 60; i++) {
      m.step(DT, ["idle", "idle"]);
      maxTilt = Math.max(maxTilt, Math.abs(m.fighters[0].tilt), Math.abs(m.fighters[1].tilt));
    }
    expect(m.result).toBeNull();
    expect(maxTilt).toBeLessThan(0.8);
    expect(gap(m)).toBeLessThan(SWING_RANGE);
    expect(m.fighters[0].bodies.head.getPosition().y).toBeLessThan(GROUND_Y - 1.8);
  });

  it("a knight that never fights back gets knocked over", () => {
    const m = new Match();
    const t = play(m, 20, (m) => [swingInRange(m, 0), "idle"]);
    expect(m.result?.winner).toBe(0);
    expect(t).toBeLessThan(15);
  });

  it("bracing makes a knight much harder to topple", () => {
    const open = new Match();
    const tOpen = play(open, 30, (m) => [swingInRange(m, 0), "idle"]);
    const braced = new Match();
    const tBraced = play(braced, 30, (m) => [swingInRange(m, 0), "brace"]);
    expect(tBraced).toBeGreaterThan(tOpen * 1.5);
  });

  it("is deterministic", () => {
    const run = () => {
      const m = new Match();
      play(m, 10, (m) => [swingInRange(m, 0), swingInRange(m, 1)]);
      return [m.fighters[0].position.x, m.fighters[1].position.y, m.fighters[0].hitsLanded, m.result?.winner];
    };
    expect(run()).toEqual(run());
  });

  it("plays out full best-of-three matches", () => {
    const m = new Match();
    let guard = 0;
    while (m.winner === null && guard++ < 10) {
      play(m, 40, (m) => [swingInRange(m, 0), swingInRange(m, 1)]);
      for (let i = 0; i < 200 && !m.roundFinished; i++) m.step(DT, ["idle", "idle"]);
      if (m.winner === null) m.nextRound();
    }
    expect(m.winner).not.toBeNull();
    expect(Math.max(...m.score)).toBe(2);
  });
});

describe("rival AI", () => {
  it("produces valid observations", () => {
    const o = observe(new Match(), 0);
    expect(o).toHaveLength(6);
    expect(o[0]).toBeCloseTo(4.4, 1);
  });

  /** Fraction of rounds the stronger rival wins against the weaker one. */
  function winRate(strong: number, weak: number, rounds: number): number {
    let wins = 0;
    for (let r = 0; r < rounds; r++) {
      const rng = new Rng(1000 + r);
      const a = createRivalAI(RIVALS[strong]!, rng.fork());
      const b = createRivalAI(RIVALS[weak]!, rng.fork());
      const m = new Match();
      play(m, 40, (m) => [ACTIONS[a.act(observe(m, 0))]!, ACTIONS[b.act(observe(m, 1))]!]);
      if (m.result?.winner === 0) wins++;
    }
    return wins / rounds;
  }

  it("harder rivals beat easier ones most of the time", () => {
    const hardVsEasy = winRate(2, 0, 16);
    const mediumVsEasy = winRate(1, 0, 16);
    const hardVsMedium = winRate(2, 1, 16);
    console.log("round win rates", { hardVsEasy, mediumVsEasy, hardVsMedium });
    expect(hardVsEasy).toBeGreaterThanOrEqual(0.65);
    expect(mediumVsEasy).toBeGreaterThanOrEqual(0.55);
    expect(hardVsMedium).toBeGreaterThanOrEqual(0.5);
  });
});
