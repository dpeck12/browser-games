import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { aimBot, randomBot } from "./bots";
import { JAR_W, TIDE_MAX, TIERS, canDrop, clampDropX, drop, mergePoints, newJar, step } from "./jar";

// Property tests (#205): the jar's invariants over random drop sequences. The jar runs a real physics step, so the
// run counts are small; each run is a few hundred drops' worth of rules.

const SEED = fc.integer({ min: 1, max: 1_000_000 });

/** Drop at `xs` in turn (as soon as a drop is allowed), stepping the jar, checking the invariants after every step. */
function drive(seed: number, xs: number[], check: (j: ReturnType<typeof newJar>) => void): ReturnType<typeof newJar> {
  const j = newJar(seed);
  let i = 0;
  let steps = 0;
  while (!j.over && i < xs.length && steps < 60 * 120) {
    if (canDrop(j)) drop(j, xs[i++] as number);
    step(j);
    j.events.length = 0;
    j.merged.length = 0;
    check(j);
    steps++;
  }
  return j;
}

describe("tidal-merge properties", () => {
  it("whatever is dropped, the score never falls, the tide stays in range, and every piece is a real tier at a finite position", () => {
    fc.assert(
      fc.property(SEED, fc.array(fc.double({ min: -2, max: JAR_W + 2, noNaN: true }), { minLength: 1, maxLength: 40 }), (seed, xs) => {
        let lastScore = 0;
        const j = drive(seed, xs, (jar) => {
          expect(jar.score).toBeGreaterThanOrEqual(lastScore);
          lastScore = jar.score;
          expect(jar.tideTarget).toBeGreaterThanOrEqual(0);
          expect(jar.tideTarget).toBeLessThanOrEqual(TIDE_MAX);
          expect(Number.isFinite(jar.tide)).toBe(true);
          expect(jar.combo).toBeGreaterThanOrEqual(0);
          expect(jar.current).toBeGreaterThanOrEqual(0);
          expect(jar.current).toBeLessThan(TIERS);
          expect(jar.next).toBeLessThan(TIERS);
        });
        for (const p of j.pieces.values()) {
          const pos = p.body.getPosition();
          expect(Number.isFinite(pos.x) && Number.isFinite(pos.y)).toBe(true);
          expect(p.tier).toBeGreaterThanOrEqual(0);
          expect(p.tier).toBeLessThan(TIERS);
          // Walls keep everything inside the jar sideways.
          expect(pos.x).toBeGreaterThan(-0.5);
          expect(pos.x).toBeLessThan(JAR_W + 0.5);
        }
      }),
      { numRuns: 12, interruptAfterTimeLimit: 20_000 },
    );
  });

  it("pieces are conserved: each merge turns two into one, so pieces never outnumber drops minus merges", () => {
    fc.assert(
      fc.property(SEED, fc.array(fc.double({ min: 0, max: JAR_W, noNaN: true }), { minLength: 5, maxLength: 40 }), (seed, xs) => {
        const j = drive(seed, xs, () => {});
        expect(j.pieces.size).toBeLessThanOrEqual(j.drops - j.merges);
        expect(j.pieces.size).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 12, interruptAfterTimeLimit: 20_000 },
    );
  });

  it("a drop is always clamped inside the jar", () => {
    fc.assert(
      fc.property(SEED, fc.double({ min: -1000, max: 1000, noNaN: true }), (seed, x) => {
        const j = newJar(seed);
        const c = clampDropX(j, x);
        expect(c).toBeGreaterThan(0);
        expect(c).toBeLessThan(JAR_W);
      }),
      { numRuns: 100 },
    );
  });

  it("the same seed and the same drops always give the same game", () => {
    fc.assert(
      fc.property(SEED, fc.array(fc.double({ min: 0, max: JAR_W, noNaN: true }), { minLength: 3, maxLength: 25 }), (seed, xs) => {
        const a = drive(seed, xs, () => {});
        const b = drive(seed, xs, () => {});
        expect(a.score).toBe(b.score);
        expect(a.merges).toBe(b.merges);
        expect(a.pieces.size).toBe(b.pieces.size);
        expect(a.tide).toBe(b.tide);
      }),
      { numRuns: 6, interruptAfterTimeLimit: 20_000 },
    );
  });

  it("merge points grow with the tier", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: TIERS - 2 }), (t) => {
        expect(mergePoints(t + 1)).toBeGreaterThan(mergePoints(t));
      }),
    );
  });

  it("the bots only ever ask for a drop inside the jar", () => {
    fc.assert(
      fc.property(SEED, (seed) => {
        const j = newJar(seed);
        const x = randomBot(seed)(j);
        expect(x === null || (x >= 0 && x <= JAR_W)).toBe(true);
        const y = aimBot(j);
        expect(y === null || Number.isFinite(y)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
