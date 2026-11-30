import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { loadProgress, type Progress } from "./progress";
import { WORLDS, activeWorld, isWorldOpen, nextWorld, selectWorld, worldById } from "./worlds";

const fresh = (): Progress => loadProgress(new SafeStorage("worlds-test", null));

describe("worlds", () => {
  it("has 3 worlds, the first open from the start, unique ids, unlock scores rising", () => {
    expect(WORLDS).toHaveLength(3);
    expect(new Set(WORLDS.map((w) => w.id)).size).toBe(3);
    expect(WORLDS[0]!.unlockBest).toBe(0);
    for (let i = 1; i < WORLDS.length; i++) expect(WORLDS[i]!.unlockBest).toBeGreaterThan(WORLDS[i - 1]!.unlockBest);
  });

  it("harder worlds bring every new hazard in earlier", () => {
    for (let i = 1; i < WORLDS.length; i++) {
      const a = WORLDS[i - 1]!.rules;
      const b = WORLDS[i]!.rules;
      expect(b.satelliteAt).toBeLessThan(a.satelliteAt);
      expect(b.gateAt).toBeLessThan(a.gateAt);
      expect(b.holeAt).toBeLessThan(a.holeAt);
    }
  });

  it("opens worlds by best score and only selects open ones", () => {
    const p = fresh();
    expect(isWorldOpen(p, "home")).toBe(true);
    expect(isWorldOpen(p, "ember")).toBe(false);
    expect(selectWorld(p, "ember")).toBe(false);
    expect(p.world).toBe("home");
    p.best = WORLDS[1]!.unlockBest;
    expect(selectWorld(p, "ember")).toBe(true);
    expect(activeWorld(p).id).toBe("ember");
    expect(selectWorld(p, "ember")).toBe(false);
    expect(nextWorld(p)!.id).toBe("void");
    p.best = 99999;
    expect(nextWorld(p)).toBeUndefined();
  });

  it("falls back to home for an unknown or still-closed saved world", () => {
    const p = fresh();
    p.world = "void";
    expect(activeWorld(p).id).toBe("home");
    p.world = "nope";
    expect(activeWorld(p).id).toBe("home");
    expect(worldById("nope").id).toBe("home");
  });
});
