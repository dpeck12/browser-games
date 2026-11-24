import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadColony, saveColony, SAVE_KEY, toSave } from "./progress";
import { newColony } from "./sim/economy";
import { simulate } from "./sim/player";

describe("saves", () => {
  it("starts a new colony when there is no save", () => {
    const { state, lastSeen } = loadColony(new SafeStorage("rc-test", null));
    expect(state).toEqual(newColony());
    expect(lastSeen).toBeNull();
  });

  it("round-trips through storage", () => {
    const storage = new SafeStorage("rc-test", null);
    const s = newColony();
    simulate(s, { maxSeconds: 300 });
    saveColony(storage, s, 1_700_000_000_000);
    const loaded = loadColony(storage);
    expect(loaded.state).toEqual(s);
    expect(loaded.lastSeen).toBe(1_700_000_000_000);
  });

  it("loads a version 1 save", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, { v: 1, ore: 420, counts: { drone: 7, smelter: 2 }, lastSeen: 1_690_000_000_000 });
    const { state, lastSeen } = loadColony(storage);
    expect(state.ore).toBe(420);
    expect(state.counts).toEqual([7, 2, 0, 0]);
    expect(state.launches).toBe(0);
    expect(state.mined).toBe(420);
    expect(lastSeen).toBe(1_690_000_000_000);
  });

  it("loads a version 2 save written by an earlier build", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, {
      v: 2,
      ore: 5,
      mined: 900,
      counts: { drill: 3, drone: 1 },
      launches: 1,
      totalMined: 5000,
      taps: 12,
      lastSeen: 1,
    });
    const { state } = loadColony(storage);
    expect(state.counts).toEqual([1, 0, 0, 3]);
    expect(state).toMatchObject({ ore: 5, mined: 900, launches: 1, totalMined: 5000, taps: 12 });
  });

  it("survives corrupt data", () => {
    const storage = new SafeStorage("rc-test", null);
    storage.set(SAVE_KEY, { v: 99, ore: "lots", counts: { drone: -4, habitat: null }, launches: "x" });
    const { state, lastSeen } = loadColony(storage);
    expect(state.ore).toBe(0);
    expect(state.counts).toEqual([0, 0, 0, 0]);
    expect(state.launches).toBe(0);
    expect(lastSeen).toBeNull();
    storage.set(SAVE_KEY, "not an object");
    expect(loadColony(storage).state).toEqual(newColony());
  });

  it("stays well under the 1 MB portal limit", () => {
    const s = newColony();
    simulate(s);
    s.ore = Number.MAX_VALUE;
    s.totalMined = Number.MAX_VALUE;
    s.taps = 1e12;
    const bytes = new TextEncoder().encode(JSON.stringify(toSave(s, Date.now()))).length;
    expect(bytes).toBeLessThan(1024);
  });
});
