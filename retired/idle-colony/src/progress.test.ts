import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadColony, migrateCounts, saveColony, SAVE_KEY, SAVE_VERSION, toSave } from "./progress";
import { BUILDINGS, buyMark, newColony, place, rockCapacity, TUNING, veinTiles } from "./sim/economy";
import { simulate } from "./sim/player";

/** Ore in the first rock before the factory grid, and how much bigger each next rock was (the scale old saves are in). */
const OLD_ROCK = 460_000_000;
const OLD_GROWTH = 6;

describe("saves", () => {
  it("starts a new colony when there is no save", () => {
    const { state, lastSeen } = loadColony(new SafeStorage("rc-test", null));
    expect(state).toEqual(newColony());
    expect(lastSeen).toBeNull();
  });

  it("round-trips through storage, board, Marks and all", () => {
    const storage = new SafeStorage("rc-test", null);
    const s = newColony();
    simulate(s, { maxSeconds: 300 });
    s.ore = 1e15;
    buyMark(s, 0);
    s.undo = null; // the undo window is not saved
    saveColony(storage, s, 1_700_000_000_000);
    const loaded = loadColony(storage);
    expect(loaded.state).toEqual(s);
    expect(loaded.state.grid.some((k) => k >= 0)).toBe(true);
    expect(loaded.state.mk[0]).toBe(s.mk[0]);
    expect(loaded.state.mk[0]).toBeGreaterThan(0);
    expect(loaded.lastSeen).toBe(1_700_000_000_000);
  });

  it("is version 6, with the board keyed by building id", () => {
    const s = newColony();
    s.ore = 1e9;
    place(s, 1, 4);
    const save = toSave(s, 5);
    expect(save.v).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(6);
    expect(save.grid).toHaveLength(20);
    expect(save.grid[4]).toBe("smelter");
    expect(save.grid[0]).toBe("");
    expect(save.built).toEqual(["smelter"]);
  });

  it("loads a version 1 save: a tenth as many machines, ore and rock progress on the new scale", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, { v: 1, ore: 420, counts: { drone: 7, smelter: 2 }, lastSeen: 1_690_000_000_000 });
    const { state, lastSeen } = loadColony(storage);
    const scale = TUNING.rockSize / OLD_ROCK;
    expect(state.counts).toEqual([1, 1, 0, 0]);
    expect(state.ore).toBeCloseTo(420 * scale, 6);
    expect(state.launches).toBe(0);
    expect(state.mined).toBeCloseTo(420 * scale, 6);
    expect(lastSeen).toBe(1_690_000_000_000);
  });

  it("loads a version 2 save written by an earlier build, keeping the share of the rock that was mined", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, {
      v: 2,
      ore: 5,
      mined: 1.38e9,
      counts: { drill: 3, drone: 1 },
      launches: 1,
      totalMined: 5e9,
      taps: 12,
      lastSeen: 1,
    });
    const { state } = loadColony(storage);
    expect(state.counts).toEqual([1, 0, 0, 1]);
    expect(state.launches).toBe(1);
    expect(state.taps).toBe(12);
    const shareBefore = 1.38e9 / (OLD_ROCK * OLD_GROWTH);
    expect(state.mined / rockCapacity(state)).toBeCloseTo(shareBefore, 6);
  });

  it("loads a version 5 save with crew, dropping the crew and converting a late-game colony onto the board", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, {
      v: 5,
      ore: 1e8,
      mined: 2e8,
      counts: { drone: 60, smelter: 25, habitat: 70, drill: 100 },
      launches: 0,
      totalMined: 2e8,
      taps: 900,
      lastSeen: 2,
      metal: 321,
      metalTotal: 999,
      upgrades: { pick: 1 },
      veins: 4,
      achievements: ["tapper"],
      doctrine: [0, -1, -1],
      crew: { drone: 1, drill: 1 },
    });
    const { state } = loadColony(storage);
    // 10 drills, 7 habitats, 3 smelters fill 20 tiles; the drones do not fit and are dropped (cheapest first).
    expect(state.counts).toEqual([0, 3, 7, 10]);
    expect(state.grid).toHaveLength(20);
    // Vein tiles are filled first, with the dearest machines.
    for (const v of veinTiles(0)) expect(state.grid[v]).toBe(3);
    expect([state.metal, state.upgrades[0], state.glints, state.achievements, state.doctrine]).toEqual([321, 1, 4, ["tapper"], [0, -1, -1]]);
    expect(Object.keys(state)).not.toContain("crew");
    expect(state.mk).toEqual([0, 0, 0, 0]);
  });

  it("migrates counts to a board for any rock without overflowing it, with every kind present kept in order", () => {
    for (const launches of [0, 1, 4, 9]) {
      const grid = migrateCounts([500, 400, 300, 200], launches);
      expect(grid.length).toBeGreaterThanOrEqual(20);
      expect(grid.every((k) => k >= -1 && k < BUILDINGS.length)).toBe(true);
      expect(grid.filter((k) => k === 3).length).toBe(Math.min(20, grid.length));
    }
    expect(migrateCounts([3, 0, 0, 0], 0).filter((k) => k === 0).length).toBe(1);
    expect(migrateCounts([0, 0, 0, 0], 0).every((k) => k === -1)).toBe(true);
  });

  it("survives corrupt data", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, { v: 99, ore: "lots", counts: { drone: -4, habitat: null }, launches: "x", grid: [7, "nope", null, "drone"], mk: { drone: 1e9, smelter: -3 } });
    const { state, lastSeen } = loadColony(storage);
    expect(state.ore).toBe(0);
    expect(state.counts).toEqual([1, 0, 0, 0]); // the one valid tile in the junk grid
    expect(state.grid[3]).toBe(0);
    expect(state.launches).toBe(0);
    expect(state.mk[0]).toBeLessThanOrEqual(TUNING.marks.max);
    expect(state.mk[1]).toBe(0);
    expect(lastSeen).toBeNull();
    storage.set(SAVE_KEY, "not an object");
    expect(loadColony(storage).state).toEqual(newColony());
  });

  it("reads a board that is the wrong size for its rock as far as it goes", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, { v: 6, launches: 0, grid: Array.from({ length: 60 }, () => "drill") });
    const { state } = loadColony(storage);
    expect(state.grid).toHaveLength(20);
    expect(state.counts[3]).toBe(20);
  });

  it("stays well under the 1 MB portal limit", () => {
    const s = newColony();
    simulate(s);
    s.ore = Number.MAX_VALUE;
    s.totalMined = Number.MAX_VALUE;
    s.taps = 1e12;
    const bytes = new TextEncoder().encode(JSON.stringify(toSave(s, Date.now()))).length;
    expect(bytes).toBeLessThan(1536);
  });
});
