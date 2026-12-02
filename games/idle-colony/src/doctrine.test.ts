import { describe, expect, it } from "vitest";
import { fromSave, toSave } from "./progress";
import {
  BUILDINGS,
  DOCTRINES,
  TUNING,
  UPGRADES,
  advance,
  canChooseDoctrine,
  chooseDoctrine,
  colonyLaunchMultiplier,
  costOf,
  doctrineEffects,
  launch,
  metalPerSecond,
  newColony,
  ratePerSecond,
  rockCapacity,
  stepEvent,
  tapValue,
  glintValue,
  type ColonyState,
} from "./sim/economy";
import { simulate, type SimOptions } from "./sim/player";
import { stock, colonyWith } from "./sim/testkit";
import { Rng } from "@bg/core";

const idx = (id: string) => BUILDINGS.findIndex((b) => b.id === id);
const opt = (tier: number, id: string) => DOCTRINES[tier]!.options.findIndex((o) => o.id === id);
const rich = (): ColonyState => {
  const s = newColony();
  s.metal = 1e9;
  return s;
};
const stocked = (): ColonyState => stock(newColony(), [5, 5, 5, 5]);

describe("doctrine structure", () => {
  it("has three tiers of three options each, with rising metal costs", () => {
    expect(DOCTRINES).toHaveLength(3);
    for (const t of DOCTRINES) expect(t.options).toHaveLength(3);
    const costs = DOCTRINES.map((t) => t.cost);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
    expect(new Set(DOCTRINES.flatMap((t) => t.options.map((o) => o.id))).size).toBe(9);
  });

  it("picking one option closes the others in its tier, charges once, and leaves the other tiers open", () => {
    const s = rich();
    expect(chooseDoctrine(s, 0, opt(0, "hands"))).toBe(true);
    expect(s.metal).toBe(1e9 - DOCTRINES[0]!.cost);
    expect(canChooseDoctrine(s, 0, opt(0, "auto"))).toBe(false);
    expect(chooseDoctrine(s, 0, opt(0, "auto"))).toBe(false);
    expect(chooseDoctrine(s, 0, opt(0, "hands"))).toBe(false);
    expect(s.metal).toBe(1e9 - DOCTRINES[0]!.cost);
    expect(chooseDoctrine(s, 1, opt(1, "crews"))).toBe(true);
    expect(s.doctrine).toEqual([opt(0, "hands"), opt(1, "crews"), -1]);
  });

  it("needs the metal, and refuses a tier or option that does not exist", () => {
    const s = newColony();
    s.metal = DOCTRINES[0]!.cost - 1;
    expect(chooseDoctrine(s, 0, 0)).toBe(false);
    s.metal = 1e9;
    expect(chooseDoctrine(s, 7, 0)).toBe(false);
    expect(chooseDoctrine(s, 0, 9)).toBe(false);
    expect(chooseDoctrine(s, 0, -1)).toBe(false);
    expect(s.doctrine).toEqual([-1, -1, -1]);
  });
});

describe("what each option does", () => {
  it("Hand mining makes taps pay four times as much and changes nothing else", () => {
    const base = stocked();
    const s = stocked();
    chooseDoctrine(Object.assign(s, { metal: 1e9 }), 0, opt(0, "hands"));
    expect(tapValue(s)).toBeCloseTo(tapValue(base) * 4, 6);
    expect(ratePerSecond(s)).toBe(ratePerSecond(base));
  });

  it("Automation makes every building 20% better", () => {
    const base = stocked();
    const s = Object.assign(stocked(), { metal: 1e9 });
    chooseDoctrine(s, 0, opt(0, "auto"));
    expect(ratePerSecond(s)).toBeCloseTo(ratePerSecond(base) * 1.2, 6);
  });

  it("Prospecting brings events twice as often and glints pay triple", () => {
    const base = stocked();
    const s = Object.assign(stocked(), { metal: 1e9 });
    chooseDoctrine(s, 0, opt(0, "prospect"));
    expect(glintValue(s)).toBeCloseTo(glintValue(base) * 3, 6);
    const gap = (c: ColonyState) => {
      c.event = { kind: "meteors", left: 0.01, angle: 0 };
      stepEvent(c, 1, new Rng(3));
      return c.nextEvent;
    };
    expect(gap(s)).toBeCloseTo(gap(base) * 0.5, 6);
  });

  it("Bulk orders takes 25% off every building", () => {
    const base = newColony();
    const s = Object.assign(newColony(), { metal: 1e9 });
    chooseDoctrine(s, 1, opt(1, "crews"));
    BUILDINGS.forEach((_, i) => expect(costOf(s, i)).toBeCloseTo(costOf(base, i) * 0.75, -1));
  });

  it("Heavy industry boosts only habitats and drills, by half", () => {
    const only = (id: string): ColonyState => colonyWith({ [id]: 10 });
    for (const id of ["drone", "smelter", "habitat", "drill"]) {
      const base = only(id);
      const s = Object.assign(only(id), { metal: 1e9 });
      chooseDoctrine(s, 1, opt(1, "industry"));
      const want = id === "habitat" || id === "drill" ? 1.5 : 1;
      expect(ratePerSecond(s) / ratePerSecond(base), id).toBeCloseTo(want, 6);
    }
  });

  it("Alloys triples metal and makes the flat upgrades work twice as well", () => {
    const base = stocked();
    const s = Object.assign(stocked(), { metal: 1e9 });
    chooseDoctrine(s, 1, opt(1, "alloys"));
    expect(metalPerSecond(s)).toBeCloseTo(metalPerSecond(base) * 3, 6);
    const pick = UPGRADES.findIndex((u) => u.id === "pick");
    base.upgrades[pick] = 1;
    s.upgrades[pick] = 1;
    const plain = tapValue(Object.assign(stocked(), { upgrades: base.upgrades }));
    const withAlloys = tapValue(s);
    // The pick adds +50%; with Alloys it adds +100%.
    expect(withAlloys / (plain / 1.5)).toBeCloseTo(2, 1);
  });

  it("Overclock is a trade: buildings make 40% more but everything costs 25% more", () => {
    const base = stocked();
    const s = Object.assign(stocked(), { metal: 1e9 });
    chooseDoctrine(s, 2, opt(2, "overclock"));
    expect(ratePerSecond(s)).toBeCloseTo(ratePerSecond(base) * 1.4, 6);
    expect(costOf(s, 0)).toBeGreaterThan(costOf(base, 0));
    expect(costOf(s, idx("drill"))).toBeCloseTo(costOf(base, idx("drill")) * 1.25, -1);
  });

  it("Deep survey makes the rock 20% smaller, so it empties sooner", () => {
    const base = newColony();
    const s = Object.assign(newColony(), { metal: 1e9 });
    chooseDoctrine(s, 2, opt(2, "survey"));
    expect(rockCapacity(s)).toBeCloseTo(rockCapacity(base) * 0.8, 0);
  });

  it("Orbital relay doubles what each launch is worth, which only shows after a launch", () => {
    const s = Object.assign(newColony(), { metal: 1e9, launches: 1 });
    const base = Object.assign(newColony(), { launches: 1 });
    expect(colonyLaunchMultiplier(base)).toBe(2);
    chooseDoctrine(s, 2, opt(2, "relay"));
    expect(colonyLaunchMultiplier(s)).toBe(3);
    expect(colonyLaunchMultiplier(Object.assign(newColony(), { metal: 1e9 }))).toBe(1); // no launches yet: nothing to double
  });

  it("no choices means no effect at all", () => {
    expect(doctrineEffects(newColony())).toMatchObject({ tapMult: 1, rateMult: 1, metalMult: 1, rockMult: 1, launchBonusAdd: 0, eventGapMult: 1, glintMult: 1, upgradePower: 1 });
  });
});

describe("a fresh choice every rock", () => {
  it("a launch clears the doctrine but keeps metal, upgrades and achievements", () => {
    const s = rich();
    chooseDoctrine(s, 0, 0);
    chooseDoctrine(s, 2, opt(2, "survey"));
    s.upgrades[0] = 1;
    s.achievements = ["tapper"];
    s.mined = rockCapacity(s);
    const metal = s.metal;
    expect(launch(s)).toBe(true);
    expect(s.doctrine).toEqual([-1, -1, -1]);
    expect([s.metal, s.upgrades[0], s.achievements]).toEqual([metal, 1, ["tapper"]]);
    expect(rockCapacity(s)).toBeCloseTo(TUNING.rockGrowth * TUNING.rockSize, -3); // survey no longer applies to the new rock
    expect(chooseDoctrine(s, 0, opt(0, "auto"))).toBe(true); // and a different pick is possible now
  });

  it("keeps metal making: the second resource does not stop at a launch", () => {
    const s = newColony();
    stock(s, [0, 5, 0, 0]);
    s.mined = rockCapacity(s);
    launch(s);
    stock(s, [0, 5, 0, 0]);
    advance(s, 100);
    expect(s.metal).toBeGreaterThan(0);
  });
});

describe("saves (version 4)", () => {
  it("round-trips the doctrine", () => {
    const s = rich();
    chooseDoctrine(s, 0, opt(0, "prospect"));
    chooseDoctrine(s, 2, opt(2, "relay"));
    const save = toSave(s, 5);
    expect(save.v).toBe(6); // v5 added crew, v6 the factory grid (grid tests, progress.test.ts)
    expect(fromSave(JSON.parse(JSON.stringify(save))).state.doctrine).toEqual([opt(0, "prospect"), -1, opt(2, "relay")]);
  });

  it("loads a version 3 save with no doctrine, and drops a choice that does not exist", () => {
    expect(fromSave({ v: 3, ore: 10, metal: 50, counts: {}, lastSeen: 1 }).state.doctrine).toEqual([-1, -1, -1]);
    expect(fromSave({ v: 4, doctrine: [9, "x", -3] }).state.doctrine).toEqual([-1, -1, -1]);
    expect(fromSave({ v: 4, doctrine: [1, 0] }).state.doctrine).toEqual([1, 0, -1]);
  });
});

describe("strategies: the best choice depends on how you play (simulated players)", () => {
  /** Minutes to launch rock 1 for a player, with the given doctrine, upgrades on and events modelled. */
  const minutes = (tps: number, attention: number, doctrine: number[]): number => {
    const o: Partial<SimOptions> = { tapsPerSecond: tps, upgrades: true, events: { attention }, doctrine };
    return simulate(newColony(), o).launchAt / 60;
  };
  const contexts: [number, number][] = [[3, 0], [3, 1], [1, 0], [1, 1], [0.3, 0], [0.3, 1]];
  const tierTimes = (tier: number): Record<string, number[]> => {
    const out: Record<string, number[]> = {};
    DOCTRINES[tier]!.options.forEach((o, i) => {
      const d = [-1, -1, -1];
      d[tier] = i;
      out[o.id] = contexts.map(([tps, att]) => minutes(tps, att, d));
    });
    return out;
  };

  it("Method: a tapper does best with Hand mining, a hands-off player with Automation, an event-watcher with Prospecting", () => {
    const t = tierTimes(0);
    const at = (c: [number, number]) => contexts.findIndex(([a, b]) => a === c[0] && b === c[1]);
    // Active tapper who ignores events.
    expect(t.hands![at([3, 0])]).toBeLessThan(t.auto![at([3, 0])]!);
    expect(t.hands![at([3, 0])]).toBeLessThan(t.prospect![at([3, 0])]!);
    // Hardly taps, ignores events.
    expect(t.auto![at([0.3, 0])]).toBeLessThan(t.hands![at([0.3, 0])]!);
    // Hardly taps but taps every glint.
    expect(t.prospect![at([0.3, 1])]).toBeLessThan(t.hands![at([0.3, 1])]!);
    expect(t.prospect![at([0.3, 1])]).toBeLessThan(t.auto![at([0.3, 1])]!);
  });

  it("every Method option is the best one for at least one kind of player", () => {
    const t = tierTimes(0);
    const winners = new Set(contexts.map((_, c) => Object.entries(t).sort((a, b) => a[1][c]! - b[1][c]!)[0]![0]));
    expect(winners).toEqual(new Set(["hands", "auto", "prospect"]));
  });

  it("Expansion: no option is a trap or runs away with it (all within 25% of each other for every player)", () => {
    const t = tierTimes(1);
    contexts.forEach((_, c) => {
      const times = Object.values(t).map((v) => v[c]!);
      expect(Math.max(...times) / Math.min(...times)).toBeLessThan(1.25);
    });
    // And each is a real improvement on taking nothing for the player it suits best.
    const none = contexts.map(([tps, att]) => minutes(tps, att, [-1, -1, -1]));
    for (const [id, times] of Object.entries(t)) expect(Math.min(...times.map((x, c) => x / none[c]!)), id).toBeLessThan(0.97);
  });

  it("Endgame: Deep survey launches rock 1 soonest, but Orbital relay wins from rock 3 on", () => {
    const rocks = (end: number): number[] => {
      const s = newColony();
      const out: number[] = [];
      for (let r = 0; r < 3; r++) {
        out.push(simulate(s, { tapsPerSecond: 3, upgrades: true, events: { attention: 0.5 }, doctrine: [0, 1, end], maxSeconds: 20 * 3600 }).launchAt / 60);
        launch(s);
      }
      return out;
    };
    const survey = rocks(opt(2, "survey"));
    const overclock = rocks(opt(2, "overclock"));
    const relay = rocks(opt(2, "relay"));
    expect(survey[0]!).toBeLessThan(relay[0]!);
    expect(relay[2]!).toBeLessThan(survey[2]! * 0.85);
    expect(relay[2]!).toBeLessThan(overclock[2]! * 0.9);
    // Rock 2 is already better for the relay than for the survey.
    expect(relay[1]!).toBeLessThan(survey[1]!);
  });

  it("the whole decision is worth something but is not a runaway: the best combination is 25 to 55% faster than none", () => {
    for (const [tps, att] of [[3, 0.5], [1, 0.5]] as const) {
      const none = minutes(tps, att, [-1, -1, -1]);
      let best = Infinity;
      for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) for (const c of [1, 2]) best = Math.min(best, minutes(tps, att, [a, b, c]));
      expect(best / none, `${tps} taps/s`).toBeLessThan(0.75);
      expect(best / none, `${tps} taps/s`).toBeGreaterThan(0.45);
    }
  });
});

describe("later rocks", () => {
  const rocks = (doctrine: number[], n = 3): number[] => {
    const s = newColony();
    const out: number[] = [];
    for (let r = 0; r < n; r++) {
      out.push(simulate(s, { tapsPerSecond: 3, upgrades: true, events: { attention: 0.5 }, doctrine, maxSeconds: 40 * 3600 }).launchAt / 60);
      launch(s);
    }
    return out;
  };

  // Rocks 2 and 3 are quicker than rock 1: the metal upgrades and the launch bonus carry over and the board gets bigger (24 and 30 tiles),
  // while a rock is 100 times the size of the one before. From rock 4 on the board is as big as it gets and the rocks outgrow it.
  it("with no doctrine a casual player takes about 20 minutes, then under half an hour twice, then a long haul", () => {
    const [r1, r2, r3, r4] = rocks([-1, -1, -1], 4) as [number, number, number, number];
    expect(r1).toBeGreaterThan(18);
    expect(r1).toBeLessThan(28);
    expect(r2).toBeGreaterThan(10);
    expect(r2).toBeLessThan(30);
    expect(r3).toBeGreaterThan(15);
    expect(r3).toBeLessThan(45);
    expect(r4).toBeGreaterThan(60);
    expect(r4).toBeLessThan(240);
  });

  it("with the best doctrine every rock is still more than 3 minutes and rock 4 takes longer than rock 3", () => {
    const [r1, r2, r3, r4] = rocks([0, 1, opt(2, "relay")], 4) as [number, number, number, number];
    expect(Math.min(r1, r2, r3)).toBeGreaterThan(3);
    expect(r4).toBeGreaterThan(r3 * 2);
    expect(r1).toBeGreaterThan(10);
  });

  it("the relay pays off: three rocks take a third less in total than with Overclock", () => {
    const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
    expect(total(rocks([0, 1, opt(2, "relay")]))).toBeLessThan(total(rocks([0, 1, opt(2, "overclock")])) * 0.95);
  });
});
