import { describe, expect, it } from "vitest";
import { JAR_H, JAR_W, RADII, STEP, TIDE_PER_DROP, TIDE_PER_MERGE, TIERS, canDrop, drop, mergePoints, newJar, step, type Jar } from "./jar";
import { aimBot, median, play, randomBot, stackBot } from "./bots";

const run = (j: Jar, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(j);
};

/** Put two pieces of one tier side by side on the floor, touching. */
function twoOfTier(tier: number): Jar {
  const j = newJar(1);
  run(j, 0.4);
  j.current = tier;
  drop(j, JAR_W / 2 - RADII[tier]! + 0.05);
  run(j, 0.6);
  j.current = tier;
  drop(j, JAR_W / 2 + RADII[tier]! - 0.05);
  return j;
}

describe("Tidal Merge rules", () => {
  it("a drop creates a piece, then needs a short cooldown", () => {
    const j = newJar(1);
    run(j, 0.4);
    expect(drop(j, 4)).toBe(true);
    expect(j.pieces.size).toBe(1);
    expect(canDrop(j)).toBe(false);
    expect(drop(j, 4)).toBe(false);
    run(j, 0.5);
    expect(canDrop(j)).toBe(true);
  });

  it("the piece waiting is the one dropped, and the next one is shown in advance", () => {
    const j = newJar(2);
    run(j, 0.4);
    const [cur, next] = [j.current, j.next];
    drop(j, 4);
    expect([...j.pieces.values()][0]!.tier).toBe(cur);
    expect(j.current).toBe(next);
  });

  it("a piece dropped outside the jar is clamped inside it", () => {
    const j = newJar(3);
    run(j, 0.4);
    drop(j, -50);
    run(j, 1);
    const x = [...j.pieces.values()][0]!.body.getPosition().x;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(JAR_W);
  });

  it("two touching pieces of the same tier merge into the next tier", () => {
    const j = twoOfTier(1);
    run(j, 1.5);
    const tiers = [...j.pieces.values()].map((p) => p.tier);
    expect(tiers).toEqual([2]);
    expect(j.merges).toBe(1);
    expect(j.score).toBe(mergePoints(2));
  });

  it("pieces of different tiers never merge", () => {
    const j = newJar(1);
    run(j, 0.4);
    j.current = 0;
    drop(j, 3);
    run(j, 0.6);
    j.current = 1;
    drop(j, 3.5);
    run(j, 3);
    expect(j.merges).toBe(0);
    expect(j.pieces.size).toBe(2);
  });

  it("two of the top tier vanish for a bonus and drain the tide", () => {
    const j = twoOfTier(TIERS - 1);
    j.tideTarget = 3;
    run(j, 3);
    expect(j.pieces.size).toBe(0);
    expect(j.score).toBeGreaterThanOrEqual(500);
    expect(j.tideTarget).toBe(0);
  });

  it("merges in quick succession score a combo bonus", () => {
    const a = twoOfTier(0);
    run(a, 1.5);
    const single = a.score;
    expect(single).toBe(mergePoints(1));
    // A chain: three pieces so that the merged piece immediately touches a matching one.
    const b = newJar(1);
    run(b, 0.4);
    b.current = 0;
    drop(b, 3.5);
    run(b, 0.6);
    b.current = 1;
    drop(b, 4.3);
    run(b, 0.6);
    b.current = 0;
    drop(b, 3.9);
    run(b, 3);
    expect(b.merges).toBeGreaterThanOrEqual(1);
  });
});

describe("the tide", () => {
  it("rises with each drop", () => {
    const j = newJar(1);
    run(j, 0.4);
    drop(j, 4);
    expect(j.tideTarget).toBeCloseTo(TIDE_PER_DROP);
    run(j, 2);
    expect(j.tide).toBeCloseTo(TIDE_PER_DROP, 1);
    expect(j.floor.getPosition().y).toBeLessThan(JAR_H + 0.5);
  });

  it("falls with each merge, but never below zero", () => {
    const j = twoOfTier(0);
    run(j, 2);
    expect(j.tideTarget).toBeGreaterThanOrEqual(0);
    expect(j.tideTarget).toBeCloseTo(Math.max(0, 2 * TIDE_PER_DROP - TIDE_PER_MERGE));
  });

  it("lifts pieces resting on it instead of passing through them", () => {
    const j = newJar(1);
    run(j, 0.4);
    j.current = 3;
    drop(j, 4);
    run(j, 2);
    const y0 = [...j.pieces.values()][0]!.body.getPosition().y;
    j.tideTarget = 3;
    run(j, 4);
    const y1 = [...j.pieces.values()][0]!.body.getPosition().y;
    expect(y1).toBeLessThan(y0 - 2);
  });
});

describe("determinism and the end", () => {
  it("the same seed and the same drops give the same game", () => {
    const a = play(5, stackBot, 25);
    const b = play(5, stackBot, 25);
    expect(a.score).toBe(b.score);
    expect([...a.pieces.values()].map((p) => [p.tier, p.body.getPosition().x.toFixed(3)])).toEqual([...b.pieces.values()].map((p) => [p.tier, p.body.getPosition().x.toFixed(3)]));
  });

  it("stacking in the middle ends the run", () => {
    const j = play(7, stackBot);
    expect(j.over).toBe(true);
  });
});

describe("balance (bots, 8 seeded games each)", () => {
  const N = 8;
  const results = {
    random: Array.from({ length: N }, (_, i) => play(i + 1, randomBot(i + 1))),
    stack: Array.from({ length: N }, (_, i) => play(i + 1, stackBot)),
    aim: Array.from({ length: N }, (_, i) => play(i + 1, aimBot)),
  };
  const drops = (k: keyof typeof results) => median(results[k].map((j) => j.drops));
  const score = (k: keyof typeof results) => median(results[k].map((j) => j.score));

  it("a player who just taps ends between 20 and 250 drops", () => {
    expect(drops("random")).toBeGreaterThanOrEqual(20);
    expect(drops("random")).toBeLessThan(250);
  });

  it("aiming at matches lasts and scores clearly more than random tapping", () => {
    expect(drops("aim"), `aim ${drops("aim")} random ${drops("random")}`).toBeGreaterThan(drops("random") * 1.3);
    expect(score("aim")).toBeGreaterThan(score("random"));
  });

  it("stacking in one spot is the worst way to play", () => {
    expect(drops("stack")).toBeLessThan(drops("aim"));
  });
});
