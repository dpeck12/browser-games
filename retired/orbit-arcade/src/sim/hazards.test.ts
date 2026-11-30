import { describe, expect, it } from "vitest";
import { WORLDS } from "../worlds";
import { botCommand } from "./bot";
import { HOME_RULES, TUNING, angleDiff, gateBlockedRings, initialState, score, shipSpeedFactor, slowFactor, stepOrbit, touches, type Hazard, type HazardKind, type OrbitState } from "./orbit";

const DT = 1 / 60;
const live = (kind: HazardKind, ring: number, angle: number, extra: Partial<Hazard> = {}): Hazard => ({ kind, ring, angle, speed: 0, age: TUNING.telegraph + 0.1, life: 12, ...extra });

describe("laser gate", () => {
  it("blocks every ring except its open one", () => {
    const gate = live("gate", 1, 1);
    expect(gateBlockedRings(gate)).toEqual([0, 2]);
    expect(touches(TUNING.ringRadii[0], 1, gate)).toBe(true);
    expect(touches(TUNING.ringRadii[2], 1, gate)).toBe(true);
    expect(touches(TUNING.ringRadii[1], 1, gate)).toBe(false); // the open ring
  });

  it("is harmless while only a warning, once it fades, and away from its angle", () => {
    expect(touches(TUNING.ringRadii[0], 1, live("gate", 1, 1, { age: 0.1 }))).toBe(false);
    expect(touches(TUNING.ringRadii[0], 1, live("gate", 1, 1, { age: 12 - TUNING.fadeOut + 0.05 }))).toBe(false);
    expect(touches(TUNING.ringRadii[0], 1.6, live("gate", 1, 1))).toBe(false);
  });
});

describe("black hole", () => {
  it("slows the ship inside its well, on any ring, and not outside it or while only a warning", () => {
    const hole = live("hole", 0, 2);
    expect(slowFactor(2 + 0.3, hole)).toBe(TUNING.holeSlow);
    expect(slowFactor(2 - 0.3, hole)).toBe(TUNING.holeSlow);
    expect(slowFactor(2 + TUNING.holePullArc + 0.1, hole)).toBe(1);
    expect(slowFactor(2.3, live("hole", 0, 2, { age: 0.1 }))).toBe(1);
    expect(slowFactor(2.3, live("debris", 0, 2))).toBe(1);
  });

  it("uses the strongest well when wells overlap", () => {
    expect(shipSpeedFactor(2, [live("hole", 0, 2), live("debris", 1, 2)])).toBe(TUNING.holeSlow);
    expect(shipSpeedFactor(5, [live("hole", 0, 2)])).toBe(1);
  });

  it("makes the ship cover less angle per step inside the well, and never changes its ring", () => {
    const run = (withHole: boolean) => {
      const s = initialState(1);
      s.angle = 2 - 0.3;
      s.nextSpawn = 999;
      s.nextDust = 999;
      s.hazards = withHole ? [live("hole", 2, 2)] : [];
      stepOrbit(s, 0, DT);
      return s;
    };
    const slowed = run(true);
    const free = run(false);
    expect(slowed.angle - (2 - 0.3)).toBeCloseTo((free.angle - (2 - 0.3)) * TUNING.holeSlow, 6);
    expect(slowed.ring).toBe(0);
  });

  it("kills a ship that reaches its centre, but not one on another ring", () => {
    const hole = live("hole", 1, 3);
    expect(touches(TUNING.ringRadii[1], 3, hole)).toBe(true);
    expect(touches(TUNING.ringRadii[2], 3, hole)).toBe(false);
  });
});

describe("satellite", () => {
  it("is bigger than debris", () => {
    const sat = live("satellite", 1, 3);
    const deb = live("debris", 1, 3);
    const off = 0.14; // radians off-centre at ring 1 (about 28 px)
    expect(touches(TUNING.ringRadii[1], 3 + off, sat)).toBe(true);
    expect(touches(TUNING.ringRadii[1], 3 + off, deb)).toBe(false);
  });
});

/** Runs a bot-flown run and records the score at which each new kind first appeared. */
function firstSeen(seed: number, rules = HOME_RULES, seconds = 120) {
  const s: OrbitState = initialState(seed, rules);
  const seen = new Map<HazardKind, number>();
  for (let f = 0; f < seconds * 60 && s.status === "playing"; f++) {
    stepOrbit(s, botCommand(s), DT);
    for (const h of s.hazards) if (!seen.has(h.kind)) seen.set(h.kind, score(s));
  }
  return { seen, s };
}

describe("introduction by score", () => {
  it("never shows a new hazard before its score threshold, and shows all three in a long run", () => {
    const all = new Set<HazardKind>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { seen } = firstSeen(seed);
      if (seen.has("satellite")) expect(seen.get("satellite")!).toBeGreaterThanOrEqual(HOME_RULES.satelliteAt);
      if (seen.has("gate")) expect(seen.get("gate")!).toBeGreaterThanOrEqual(HOME_RULES.gateAt);
      if (seen.has("hole")) expect(seen.get("hole")!).toBeGreaterThanOrEqual(HOME_RULES.holeAt);
      for (const k of seen.keys()) all.add(k);
    }
    expect(all.has("satellite")).toBe(true);
    expect(all.has("gate")).toBe(true);
    expect(all.has("hole")).toBe(true);
  }, 300_000);

  it("keeps at most one gate and one hole on screen", () => {
    const s = initialState(3, WORLDS[2]!.rules);
    for (let f = 0; f < 90 * 60 && s.status === "playing"; f++) {
      stepOrbit(s, botCommand(s), DT);
      expect(s.hazards.filter((h) => h.kind === "gate").length).toBeLessThanOrEqual(1);
      expect(s.hazards.filter((h) => h.kind === "hole").length).toBeLessThanOrEqual(1);
    }
  });

  it("is deterministic for a seed in every world", () => {
    for (const w of WORLDS) {
      const a = firstSeen(7, w.rules, 40).s;
      const b = firstSeen(7, w.rules, 40).s;
      expect([a.time, a.hops, a.dustCollected, a.hazards.length]).toEqual([b.time, b.hops, b.dustCollected, b.hazards.length]);
    }
  });
});

describe("fairness: the look-ahead bot finds a way through in every world", () => {
  for (const w of WORLDS) {
    it(`${w.name}: survives 60 s on at least 11 of 12 seeds`, () => {
      let survived = 0;
      const causes: string[] = [];
      for (let seed = 1; seed <= 12; seed++) {
        const { s } = firstSeen(seed, w.rules, 60);
        if (s.status === "playing") survived++;
        else causes.push(`${seed}:${s.cause}@${s.time.toFixed(0)}`);
      }
      expect(survived, causes.join(" ")).toBeGreaterThanOrEqual(11);
    }, 300_000);
  }
});

it("angleDiff stays in range (sanity for the gate arc maths)", () => {
  expect(Math.abs(angleDiff(0.1, 6.2))).toBeLessThan(Math.PI);
});
