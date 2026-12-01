import { SafeStorage } from "@bg/core";
import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, awardNew } from "./achievements";
import { fromSave, loadColony, saveColony, toSave } from "./progress";
import {
  BUILDINGS,
  TUNING,
  UPGRADES,
  advance,
  buy,
  buyUpgrade,
  canAffordUpgrade,
  collectVein,
  launch,
  metalPerSecond,
  newColony,
  ratePerSecond,
  stepEvent,
  tap,
  tapValue,
  upgradeMultiplier,
  veinValue,
  type ColonyState,
} from "./sim/economy";
import { simulate } from "./sim/player";

const idx = (id: string) => BUILDINGS.findIndex((b) => b.id === id);
const withBuildings = (counts: Record<string, number>): ColonyState => {
  const s = newColony();
  for (const [id, n] of Object.entries(counts)) s.counts[idx(id)] = n;
  return s;
};

describe("metal, the second resource", () => {
  it("drones make none; smelters, habitats and drills each make some, more for the later ones", () => {
    expect(metalPerSecond(withBuildings({ drone: 20 }))).toBe(0);
    const m = (id: string) => metalPerSecond(withBuildings({ [id]: 1 }));
    expect(m("smelter")).toBeGreaterThan(0);
    expect(m("habitat")).toBeGreaterThan(m("smelter"));
    expect(m("drill")).toBeGreaterThan(m("habitat"));
  });

  it("builds up with time, the same live and offline, and is not touched by taps", () => {
    const s = withBuildings({ smelter: 4, habitat: 2 });
    advance(s, 100);
    expect(s.metal).toBeCloseTo(100 * metalPerSecond(s), 6);
    expect(s.metalTotal).toBe(s.metal);
    const t = withBuildings({ smelter: 4, habitat: 2 });
    for (let i = 0; i < 1000; i++) advance(t, 0.1);
    expect(t.metal).toBeCloseTo(s.metal, 4);
    const before = s.metal;
    tap(s);
    expect(s.metal).toBe(before);
  });

  it("is not made without smelters, so it starts with the first Smelter", () => {
    const s = newColony();
    s.ore = 1e6;
    buy(s, idx("drone"));
    advance(s, 1000);
    expect(s.metal).toBe(0);
    buy(s, idx("smelter"));
    advance(s, 1000);
    expect(s.metal).toBeGreaterThan(0);
  });

  it("keeps metal and upgrades through a launch", () => {
    const s = withBuildings({ smelter: 3 });
    s.metal = 500;
    s.upgrades[0] = 1;
    s.mined = 1e12;
    expect(launch(s)).toBe(true);
    expect([s.metal, s.upgrades[0], s.counts.every((c) => c === 0)]).toEqual([500, 1, true]);
  });
});

describe("upgrades", () => {
  it("there are at least 4, each bought once with metal, priced on a rising curve", () => {
    expect(UPGRADES.length).toBeGreaterThanOrEqual(4);
    const costs = UPGRADES.map((u) => u.cost);
    expect(costs).toEqual([...costs].sort((a, b) => a - b)); // listed cheapest first
    expect(costs[costs.length - 1]! / costs[0]!).toBeGreaterThan(20); // a real curve, not a flat price
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    const s = newColony();
    s.metal = UPGRADES[0]!.cost - 1;
    expect(buyUpgrade(s, 0)).toBe(false);
    s.metal += 1;
    expect(canAffordUpgrade(s, 0)).toBe(true);
    expect(buyUpgrade(s, 0)).toBe(true);
    expect(s.metal).toBe(0);
    s.metal = 1e9;
    expect(buyUpgrade(s, 0)).toBe(false); // already bought: no double charge
    expect(s.metal).toBe(1e9);
  });

  it("raise the output they name and nothing else", () => {
    const s = withBuildings({ drone: 10, smelter: 5 });
    const base = ratePerSecond(s);
    s.upgrades[UPGRADES.findIndex((u) => u.id === "bits")] = 1; // drones
    const dronePart = 10 * BUILDINGS[idx("drone")]!.rate;
    expect(ratePerSecond(s)).toBeCloseTo(base + dronePart * 0.25, 6);
    expect(upgradeMultiplier(s, "smelter")).toBe(1);
    const t = newColony();
    const before = tapValue(t);
    t.upgrades[UPGRADES.findIndex((u) => u.id === "pick")] = 1;
    expect(tapValue(t)).toBeCloseTo(before * 1.5, 6);
  });

  it("pacing: the first is affordable within 6 minutes, all within 20, and they speed the first rock up without trivialising it", () => {
    for (const tps of [3, 1]) {
      const base = simulate(newColony(), { tapsPerSecond: tps });
      const up = simulate(newColony(), { tapsPerSecond: tps, upgrades: true });
      expect(Math.min(...up.upgradeTimes) / 60, `${tps} taps/s`).toBeLessThan(6);
      expect(Math.max(...up.upgradeTimes) / 60, `${tps} taps/s`).toBeLessThan(21);
      expect(up.launchAt, `${tps} taps/s`).toBeLessThan(base.launchAt);
      expect(up.launchAt / 60, `${tps} taps/s`).toBeGreaterThan(18);
      expect(up.longestWait, `${tps} taps/s`).toBeLessThan(120);
    }
  });
});

describe("ore events", () => {
  const seeded = () => new Rng(11);

  it("none happens before the first gap, then one starts, lasts its time, and the next comes after a gap", () => {
    const s = newColony();
    const rng = seeded();
    for (let t = 0; t < TUNING.events.firstGap - 1; t++) expect(stepEvent(s, 1, rng)).toBeNull();
    let started = null;
    for (let t = 0; t < 5 && !started; t++) started = stepEvent(s, 1, rng);
    expect(started).not.toBeNull();
    expect(s.event).toBe(started);
    const life = TUNING.events.life[started!.kind];
    expect(started!.left).toBe(life);
    for (let t = 0; t < life + 1; t++) stepEvent(s, 1, rng);
    expect(s.event).toBeNull();
    expect(s.nextEvent).toBeGreaterThanOrEqual(TUNING.events.gap[0]);
    expect(s.nextEvent).toBeLessThanOrEqual(TUNING.events.gap[1]);
  });

  it("is deterministic for a seed and uses all three kinds over a long session", () => {
    const run = (seed: number) => {
      const s = newColony();
      s.counts = BUILDINGS.map(() => 1); // a rich seam needs a line to boost
      const rng = new Rng(seed);
      const kinds: string[] = [];
      for (let t = 0; t < 3 * 3600; t++) {
        const ev = stepEvent(s, 1, rng);
        if (ev) kinds.push(ev.kind);
      }
      return kinds;
    };
    expect(run(5)).toEqual(run(5));
    const kinds = run(5);
    expect(new Set(kinds)).toEqual(new Set(["vein", "meteors", "seam"]));
    // About one event a minute and a half, so a three-hour session has well over 60.
    expect(kinds.length).toBeGreaterThan(60);
    expect(kinds.length).toBeLessThan(200);
  });

  it("a vein pays at least 25 taps or 90 s of production, once, and ends", () => {
    const s = withBuildings({ drone: 20, smelter: 10 });
    s.event = { kind: "vein", left: 5, angle: -1 };
    const expected = Math.max(ratePerSecond(s) * TUNING.events.veinSeconds, tapValue(s) * TUNING.events.veinMinTaps);
    expect(veinValue(s)).toBeCloseTo(expected, 6);
    const ore = s.ore;
    expect(collectVein(s)).toBeCloseTo(expected, 6);
    expect(s.ore).toBeCloseTo(ore + expected, 6);
    expect(s.event).toBeNull();
    expect(s.veins).toBe(1);
    expect(collectVein(s)).toBe(0); // nothing left to tap
    const fresh = newColony();
    fresh.event = { kind: "vein", left: 5, angle: -1 };
    expect(collectVein(fresh)).toBeGreaterThan(0); // a new colony still gets something worth tapping
  });

  it("a meteor shower multiplies taps and a rich seam needs crew on its line, only while they last", () => {
    const s = withBuildings({ drone: 20 });
    const rate = ratePerSecond(s);
    const tapV = tapValue(s);
    s.event = { kind: "meteors", left: 5, angle: 0 };
    expect(tapValue(s)).toBeGreaterThan(tapV * 3);
    expect(ratePerSecond(s)).toBe(rate);
    s.event = { kind: "seam", left: 5, angle: 0, line: 0 };
    expect(ratePerSecond(s)).toBe(rate); // a rich seam pays only with crew on its line (crew.test.ts)
    s.event = null;
    expect(ratePerSecond(s)).toBe(rate);
  });

  it("is never rolled by offline time: advance() does not touch events", () => {
    const s = withBuildings({ drone: 5 });
    const next = s.nextEvent;
    advance(s, 8 * 3600);
    expect(s.event).toBeNull();
    expect(s.nextEvent).toBe(next);
  });

  it("ends with the rock when the colony launches", () => {
    const s = newColony();
    s.event = { kind: "seam", left: 9, angle: 0, line: 0 };
    s.mined = 1e12;
    launch(s);
    expect(s.event).toBeNull();
  });
});

describe("achievements", () => {
  it("there are at least 8, with unique ids, names and descriptions", () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.name.length).toBeGreaterThan(2);
      expect(a.desc.length).toBeGreaterThan(5);
    }
  });

  it("none is earned by a brand new colony", () => {
    expect(awardNew(newColony())).toEqual([]);
  });

  it("each can be earned, in a state that does nothing else, and is awarded once", () => {
    const make: Record<string, (s: ColonyState) => void> = {
      "first-drone": (s) => void (s.counts[idx("drone")] = 1),
      tapper: (s) => void (s.taps = 100),
      smelting: (s) => void (s.counts[idx("smelter")] = 1),
      metalworker: (s) => void (s.metalTotal = 50),
      upgraded: (s) => void (s.upgrades[0] = 1),
      vein: (s) => void (s.veins = 1),
      prospector: (s) => void (s.veins = 10),
      halfway: (s) => void (s.mined = TUNING.rockSize / 2),
      "big-colony": (s) => void (s.counts[idx("drone")] = 50),
      "fully-tuned": (s) => void s.upgrades.fill(1),
      thousand: (s) => void (s.taps = 1000),
      liftoff: (s) => void (s.launches = 1),
    };
    for (const a of ACHIEVEMENTS) {
      const s = newColony();
      expect(make[a.id], `test setup for ${a.id}`).toBeDefined();
      make[a.id]!(s);
      const got = awardNew(s).map((x) => x.id);
      expect(got, a.id).toContain(a.id);
      expect(awardNew(s), `${a.id} again`).toEqual([]);
      expect(s.achievements).toContain(a.id);
    }
  });

  it("keeps earned ones after a launch resets the colony", () => {
    const s = newColony();
    s.counts[idx("drone")] = 3;
    awardNew(s);
    s.mined = 1e12;
    launch(s);
    expect(s.achievements).toContain("first-drone");
    expect(awardNew(s).map((a) => a.id)).toContain("liftoff");
  });
});

describe("save version 3 fields", () => {
  it("round-trips metal, upgrades, veins and achievements, and keys upgrades by id", () => {
    const s = withBuildings({ drone: 3, smelter: 2 });
    s.metal = 12.5;
    s.metalTotal = 80;
    s.upgrades[1] = 1;
    s.veins = 4;
    s.achievements = ["first-drone", "vein"];
    const save = toSave(s, 1234);
    expect(save.v).toBe(5); // v5 added crew; v4 added the doctrine (doctrine.test.ts); the v3 fields round-trip unchanged
    expect(save.upgrades.bits).toBe(1);
    const back = fromSave(JSON.parse(JSON.stringify(save))).state;
    expect([back.metal, back.metalTotal, back.upgrades, back.veins, back.achievements]).toEqual([12.5, 80, s.upgrades, 4, ["first-drone", "vein"]]);
    expect(back.event).toBeNull();
  });

  it("loads v1 and v2 saves with no metal, upgrades or achievements", () => {
    const v2 = fromSave({ v: 2, ore: 900, mined: 900, counts: { drone: 5 }, launches: 1, totalMined: 5000, taps: 40, lastSeen: 1 }).state;
    expect([v2.ore, v2.counts[0], v2.launches, v2.metal, v2.upgrades.every((u) => u === 0), v2.achievements]).toEqual([900, 5, 1, 0, true, []]);
    const v1 = fromSave({ v: 1, ore: 50, counts: { drone: 2 }, lastSeen: 1 }).state;
    expect([v1.mined, v1.metal, v1.veins]).toEqual([50, 0, 0]);
  });

  it("ignores unknown or junk achievement ids, upgrade ids and numbers", () => {
    const s = fromSave({ v: 3, metal: -5, upgrades: { pick: 1, bogus: 1 }, achievements: ["tapper", "nope", 7, "tapper"], veins: "x" }).state;
    expect([s.metal, s.upgrades[0], s.achievements, s.veins]).toEqual([0, 1, ["tapper"], 0]);
  });

  it("saves and loads through storage", () => {
    const storage = new SafeStorage("metal-rt", null);
    const s = withBuildings({ smelter: 1 });
    s.metal = 7;
    saveColony(storage, s, 99);
    expect(loadColony(storage).state.metal).toBe(7);
  });
});
