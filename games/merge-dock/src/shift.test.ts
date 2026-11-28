import { describe, expect, it } from "vitest";
import { SHIFT_SHIPS, shiftDay, shiftOrders, shiftShip } from "./shift";
import { carelessPolicy, noMergePolicy, sensiblePolicy, type Policy } from "./sim/bots";
import { filledCount, initialState, stepDay, merge, deliver } from "./sim/dock";
import { FixedStep, Rng } from "@bg/core";

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;

/** Plays a shift with a policy until it ends; returns ships filled, seconds and coins. */
function playShift(policy: Policy, reaction: number, seed = 1, maxSeconds = 3600) {
  const s = initialState(shiftDay(), shiftOrders(seed));
  const rng = new Rng(seed);
  const fixed = new FixedStep();
  let cooldown = reaction;
  while (s.status === "playing" && s.time < maxSeconds) {
    fixed.advance(fixed.dt, (dt) => {
      stepDay(s, dt);
      cooldown -= dt;
      if (cooldown <= 0 && s.status === "playing") {
        const a = policy(s, rng);
        if (a) {
          if (a.kind === "merge") merge(s, a.from, a.to);
          else deliver(s, a.slot);
          cooldown = reaction;
        }
      }
    });
  }
  return { ships: s.shipsDone, seconds: s.time, coins: s.coins, reason: s.lossReason, fill: filledCount(s) };
}

describe("harbour shift orders", () => {
  it("are the same for the same seed and differ between seeds", () => {
    expect(shiftOrders(1)).toEqual(shiftOrders(1));
    expect(shiftOrders(1)).not.toEqual(shiftOrders(2));
    expect(shiftOrders(1)).toHaveLength(SHIFT_SHIPS);
  });

  it("ships get no easier: tide never rises and order size never shrinks along the ramp", () => {
    let tide = Infinity;
    let min = 0;
    for (let n = 0; n < 120; n++) {
      const s = shiftShip(n);
      expect(s.tide).toBeLessThanOrEqual(tide);
      expect(s.units[0]).toBeGreaterThanOrEqual(min);
      tide = s.tide;
      min = s.units[0];
    }
  });

  it("every order carries its own tide", () => {
    for (const o of shiftOrders(1).slice(0, 50)) expect(o.tide).toBeGreaterThan(0);
  });
});

describe("harbour shift tuning (bots)", () => {
  it("prints what each bot gets with SHIFT_REPORT=1", () => {
    if (!env?.SHIFT_REPORT) return;
    for (const [name, policy, reaction] of [["sensible 0.8", sensiblePolicy, 0.8], ["sensible 1.0", sensiblePolicy, 1.0], ["sensible 1.4", sensiblePolicy, 1.4], ["careless", carelessPolicy, 3.0], ["no merge", noMergePolicy, 1.0]] as const) {
      const rows = [1, 2, 3].map((seed) => playShift(policy, reaction, seed));
      console.log(`${name}: ${rows.map((r) => `${r.ships} ships ${r.seconds.toFixed(0)}s ${r.coins}c (${r.reason})`).join(" | ")}`);
    }
  });

  it("a sensible player lasts beyond 9 minutes and 40 ships, on three seeds", () => {
    for (const seed of [1, 2, 3]) {
      const r = playShift(sensiblePolicy, 1.0, seed);
      expect(r.ships, `seed ${seed}`).toBeGreaterThanOrEqual(40);
      expect(r.seconds, `seed ${seed}`).toBeGreaterThanOrEqual(540);
    }
  });

  it("a slower sensible player still reaches 9 minutes", () => {
    for (const seed of [1, 2, 3]) expect(playShift(sensiblePolicy, 1.4, seed).seconds, `seed ${seed}`).toBeGreaterThanOrEqual(540);
  });

  it("careless and no-merge players lose early", () => {
    for (const seed of [1, 2, 3]) {
      expect(playShift(carelessPolicy, 3.0, seed).ships).toBeLessThan(10);
      expect(playShift(noMergePolicy, 1.0, seed).ships).toBeLessThan(3);
    }
  });

  it("pays between 150 and 300 coins a minute, so it neither out-farms the days (302 a minute on day 10) nor pays nothing", () => {
    const r = playShift(sensiblePolicy, 1.0, 1);
    const perMinute = (r.coins / r.seconds) * 60;
    expect(perMinute).toBeGreaterThanOrEqual(150);
    expect(perMinute).toBeLessThanOrEqual(300);
  });
});
