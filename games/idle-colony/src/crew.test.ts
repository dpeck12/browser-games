import { describe, expect, it } from "vitest";
import { fromSave, toSave } from "./progress";
import {
  BUILDINGS,
  TUNING,
  advance,
  assignCrew,
  crewAssigned,
  crewFree,
  crewCostMultiplier,
  crewMetalMultiplier,
  crewMultiplier,
  crewTapMultiplier,
  crewTotal,
  costOf,
  tapValue,
  crewWorking,
  launch,
  metalPerSecond,
  newColony,
  ratePerSecond,
  stepEvent,
  type ColonyState,
} from "./sim/economy";
import { Rng } from "@bg/core";

const idx = (id: string) => BUILDINGS.findIndex((b) => b.id === id);
const withBuildings = (counts: Record<string, number>): ColonyState => {
  const s = newColony();
  for (const [id, n] of Object.entries(counts)) s.counts[idx(id)] = n;
  return s;
};

describe("crew pool", () => {
  it("starts at 1, gains one per 15 machines (up to 6), one per launch, and never passes 8", () => {
    expect(crewTotal(newColony())).toBe(1);
    expect(crewTotal(withBuildings({ drone: 14 }))).toBe(1);
    expect(crewTotal(withBuildings({ drone: 15 }))).toBe(2);
    expect(crewTotal(withBuildings({ drone: 20, smelter: 25 }))).toBe(4);
    expect(crewTotal(withBuildings({ drone: 500 }))).toBe(1 + TUNING.crew.machineCap);
    const s = withBuildings({ drone: 500 });
    s.launches = 1;
    expect(crewTotal(s)).toBe(8);
    s.launches = 9;
    expect(crewTotal(s)).toBe(TUNING.crew.hardCap);
    const fresh = newColony();
    fresh.launches = 3;
    expect(crewTotal(fresh)).toBe(4);
  });

  it("assigning needs a free crew member, and taking one off frees them at once", () => {
    const s = withBuildings({ drone: 3 });
    expect(crewFree(s)).toBe(1);
    expect(assignCrew(s, 0, 1)).toBe(true);
    expect(crewFree(s)).toBe(0);
    expect(assignCrew(s, 1, 1)).toBe(false); // none left
    expect(assignCrew(s, 2, -1)).toBe(false); // none on that line
    expect(assignCrew(s, 99, 1)).toBe(false);
    expect(assignCrew(s, 0, -1)).toBe(true);
    expect(crewFree(s)).toBe(1);
    expect(crewAssigned(s)).toBe(0);
  });
});

describe("what crew does", () => {
  it("a working crew multiplies its own line only, with diminishing returns", () => {
    const s = withBuildings({ drone: 40, smelter: 10 });
    s.crew[idx("drone")] = 1;
    const m1 = crewMultiplier(s, idx("drone"));
    s.crew[idx("drone")] = 2;
    const m2 = crewMultiplier(s, idx("drone"));
    s.crew[idx("drone")] = 4;
    const m4 = crewMultiplier(s, idx("drone"));
    expect(m1).toBeCloseTo(1 + TUNING.crew.lines[idx("drone")]!.ore, 6);
    expect(m2 - m1).toBeLessThan(m1 - 1);
    expect(m4 - m2).toBeLessThan((m2 - m1) * 2);
    expect(crewMultiplier(s, idx("smelter"))).toBe(1);
  });

  it("Smelter crew also speeds up all metal, Drone crew lifts taps, Habitat crew cuts prices (never below the floor)", () => {
    const base = withBuildings({ drone: 20, smelter: 10, habitat: 5 });
    const s = withBuildings({ drone: 20, smelter: 10, habitat: 5 });
    s.crew[idx("smelter")] = 2;
    expect(ratePerSecond(s)).toBeCloseTo(ratePerSecond(base) + 10 * BUILDINGS[idx("smelter")]!.rate * (crewMultiplier(s, idx("smelter")) - 1), 6);
    expect(metalPerSecond(s)).toBeCloseTo(metalPerSecond(base) * crewMetalMultiplier(s), 9);
    expect(crewMetalMultiplier(s)).toBeGreaterThan(1.5);
    expect(crewTapMultiplier(s)).toBe(1);
    const d = withBuildings({ drone: 20 });
    d.crew[idx("drone")] = 3;
    expect(crewTapMultiplier(d)).toBeGreaterThan(1.5);
    expect(tapValue(d)).toBeGreaterThan(tapValue(withBuildings({ drone: 20 })) * 1.5);
    const h = withBuildings({ habitat: 10 });
    h.crew[idx("habitat")] = 2;
    expect(crewCostMultiplier(h)).toBeLessThan(1);
    expect(costOf(h, idx("drone"))).toBeLessThan(costOf(withBuildings({ habitat: 10 }), idx("drone")));
    h.crew[idx("habitat")] = 8;
    expect(crewCostMultiplier(h)).toBeGreaterThanOrEqual(TUNING.crew.costFloor);
  });

  it("different lines give different returns: smelters tilt towards metal, drills towards ore", () => {
    const owned = { drone: 20, smelter: 20, habitat: 5, drill: 2 };
    const gain = (id: string) => {
      const base = withBuildings(owned);
      const s = withBuildings(owned);
      s.crew[idx(id)] = 1;
      return { ore: ratePerSecond(s) / ratePerSecond(base), metal: metalPerSecond(s) / metalPerSecond(base) };
    };
    expect(gain("smelter").metal).toBeGreaterThan(gain("drone").metal);
    expect(gain("drone").metal).toBe(1); // only Smelter crew speeds metal
    expect(gain("drill").ore).toBeGreaterThan(gain("smelter").ore);
  });
});

describe("retooling", () => {
  it("newly assigned crew does nothing until the retool time has passed", () => {
    const s = withBuildings({ drone: 40 });
    const base = ratePerSecond(s);
    assignCrew(s, idx("drone"), 1);
    expect(crewWorking(s, idx("drone"))).toBe(0);
    expect(ratePerSecond(s)).toBe(base);
    const ore = s.ore;
    advance(s, TUNING.crew.retool + 6);
    const boosted = base * crewMultiplier(s, idx("drone"));
    expect(crewWorking(s, idx("drone"))).toBe(1);
    // 4 s at the base rate, then 6 s boosted (the pieces are exact, not an average).
    expect(s.ore - ore).toBeCloseTo(base * TUNING.crew.retool + boosted * 6, 4);
  });

  it("moving crew to another line costs: the old line loses it at once, the new one gains after the wait", () => {
    const s = withBuildings({ drone: 40, smelter: 20 });
    assignCrew(s, idx("drone"), 1);
    advance(s, 10);
    const withDrone = ratePerSecond(s);
    assignCrew(s, idx("drone"), -1);
    assignCrew(s, idx("smelter"), 1);
    const moved = ratePerSecond(s);
    expect(moved).toBeLessThan(withDrone); // the drones lost their crew right away
    advance(s, TUNING.crew.retool);
    expect(crewWorking(s, idx("smelter"))).toBe(1);
  });

  it("is the same whether the time comes in one big step or many small ones (offline earnings use the big step)", () => {
    const make = () => {
      const s = withBuildings({ drone: 40, smelter: 10 });
      assignCrew(s, idx("drone"), 1);
      return s;
    };
    const a = make();
    advance(a, 3600);
    const b = make();
    for (let i = 0; i < 3600 * 10; i++) advance(b, 0.1);
    expect(a.ore).toBeCloseTo(b.ore, -1);
    expect(a.ore / b.ore).toBeGreaterThan(0.9999);
    expect(a.ore / b.ore).toBeLessThan(1.0001);
  });
});

describe("rich seam", () => {
  it("multiplies all ore and metal, but only while crew is working the seam's line", () => {
    const s = withBuildings({ drone: 20, smelter: 10 });
    const rate = ratePerSecond(s);
    const metal = metalPerSecond(s);
    s.event = { kind: "seam", left: 10, angle: 0, line: idx("smelter") };
    expect(ratePerSecond(s)).toBe(rate); // nobody there yet
    expect(metalPerSecond(s)).toBe(metal);
    assignCrew(s, idx("smelter"), 1);
    expect(ratePerSecond(s)).toBe(rate); // still retooling
    advance(s, TUNING.crew.retool);
    const staffed = withBuildings({ drone: 20, smelter: 10 });
    staffed.crew[idx("smelter")] = 1;
    expect(ratePerSecond(s)).toBeCloseTo(ratePerSecond(staffed) * TUNING.events.seamMult, 6);
    expect(metalPerSecond(s)).toBeCloseTo(metalPerSecond(staffed) * TUNING.events.seamMult, 9);
    s.event = { kind: "seam", left: 10, angle: 0, line: idx("drone") }; // crew is on the wrong line
    expect(ratePerSecond(s)).toBeCloseTo(ratePerSecond(staffed), 6);
  });

  it("is only rolled on a line the colony owns, and becomes a vein when it owns none", () => {
    const owned = [idx("smelter"), idx("drill")];
    for (let seed = 1; seed <= 30; seed++) {
      const s = withBuildings({ smelter: 4, drill: 1 });
      const rng = new Rng(seed);
      for (let t = 0; t < 3 * 3600; t++) {
        const ev = stepEvent(s, 1, rng);
        if (ev?.kind === "seam") expect(owned).toContain(ev.line);
      }
    }
    const none = newColony();
    const rng = new Rng(2);
    for (let t = 0; t < 3 * 3600; t++) expect(stepEvent(none, 1, rng)?.kind).not.toBe("seam");
  });

  it("moving crew onto a seam pays for itself: the boost beats the retool wait", () => {
    const make = () => {
      const s = withBuildings({ drone: 40, smelter: 20, habitat: 5 });
      s.crew[idx("drone")] = 1;
      s.event = { kind: "seam", left: 15, angle: 0, line: idx("smelter") };
      return s;
    };
    const stay = make();
    const move = make();
    assignCrew(move, idx("drone"), -1);
    assignCrew(move, idx("smelter"), 1);
    const before = stay.ore;
    advance(stay, 15);
    advance(move, 15);
    expect(move.ore - before).toBeGreaterThan(stay.ore - before);
    // ...but it is not free: a seam of only a few seconds is not worth the move.
    const brief = make();
    const briefStay = make();
    assignCrew(brief, idx("drone"), -1);
    assignCrew(brief, idx("smelter"), 1);
    advance(brief, 4);
    advance(briefStay, 4);
    expect(brief.ore).toBeLessThan(briefStay.ore);
  });
});

describe("launch and saves", () => {
  it("a launch clears the assignments and the pool is one bigger", () => {
    const s = withBuildings({ drone: 30 });
    assignCrew(s, 0, 1);
    assignCrew(s, 0, 1);
    expect(crewAssigned(s)).toBe(2);
    s.mined = 1e12;
    expect(launch(s)).toBe(true);
    expect(crewAssigned(s)).toBe(0);
    expect(s.fresh.every((n) => n === 0) && s.retool.every((n) => n === 0)).toBe(true);
    expect(crewTotal(s)).toBe(2); // 1 + 0 machines + 1 launch
  });

  it("saves crew by building id and loads it back", () => {
    const s = withBuildings({ drone: 30, smelter: 5 });
    s.crew[idx("smelter")] = 2;
    const save = toSave(s, 1000);
    expect(save.v).toBe(5);
    expect(save.crew.smelter).toBe(2);
    const back = fromSave(JSON.parse(JSON.stringify(save))).state;
    expect(back.crew).toEqual(s.crew);
    expect(crewWorking(back, idx("smelter"))).toBe(2); // loaded crew works at once
  });

  it("older saves load with every crew member unassigned", () => {
    const v4 = { v: 4, ore: 5, mined: 5, counts: { drone: 40 }, launches: 0, totalMined: 5, taps: 3, lastSeen: 1, metal: 0, metalTotal: 0, upgrades: {}, veins: 0, achievements: [], doctrine: [-1, -1, -1] };
    const s = fromSave(v4).state;
    expect(s.crew).toEqual(BUILDINGS.map(() => 0));
    expect(crewFree(s)).toBe(crewTotal(s));
  });

  it("a saved assignment bigger than the pool is trimmed, and garbage is ignored", () => {
    const save = { ...toSave(withBuildings({ drone: 3 }), 1), crew: { drone: 9, smelter: -2, habitat: "x", drill: 1.7 } };
    const s = fromSave(save).state;
    expect(crewAssigned(s)).toBeLessThanOrEqual(crewTotal(s));
    expect(s.crew.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
  });
});
