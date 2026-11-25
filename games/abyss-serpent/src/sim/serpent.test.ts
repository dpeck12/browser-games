import { describe, expect, it } from "vitest";
import { advance, floorGoal, floorSize, newRun, relicOnDeath, RELICS, tick, tickSeconds, turn, type SerpentState } from "./serpent";
import { chooseDir, noviceDriver, playRun, type Driver } from "./bot";

/** A run with no spikes and food placed where the test wants it. */
function clearRun(seed = 1, relics: SerpentState["relics"] = []): SerpentState {
  const s = newRun(seed, relics);
  s.spikes = [];
  return s;
}

describe("Abyss Serpent", () => {
  it("starts in the middle of a floor, facing right", () => {
    const s = clearRun();
    expect(s.body).toHaveLength(3);
    expect(s.dir).toBe("right");
    expect(s.body[0]!.x).toBeLessThan(s.size);
    expect(s.status).toBe("playing");
  });

  it("moves one cell per tick in its direction", () => {
    const s = clearRun();
    s.food = { x: 0, y: 0 };
    const head = { ...s.body[0]! };
    tick(s);
    expect(s.body[0]!).toEqual({ x: head.x + 1, y: head.y });
    expect(s.body).toHaveLength(3);
  });

  it("can't reverse onto its own neck", () => {
    const s = clearRun();
    turn(s, "left");
    tick(s);
    expect(s.dir).toBe("right");
    expect(s.status).toBe("playing");
  });

  it("a turn takes effect on the next tick", () => {
    const s = clearRun();
    turn(s, "up");
    expect(s.dir).toBe("right");
    tick(s);
    expect(s.dir).toBe("up");
  });

  it("eating food grows you and counts towards the floor goal", () => {
    const s = clearRun();
    const next = { x: s.body[0]!.x + 1, y: s.body[0]!.y };
    s.food = next;
    const before = s.body.length;
    tick(s);
    expect(s.foodEaten).toBe(1);
    expect(s.floorFood).toBe(1);
    expect(s.score).toBeGreaterThan(0);
    tick(s);
    expect(s.body.length).toBe(before + 1);
  });

  it("hitting a wall ends the run", () => {
    const s = clearRun();
    s.body = [{ x: s.size - 1, y: 0 }, { x: s.size - 2, y: 0 }];
    s.dir = "right";
    tick(s);
    expect(s.status).toBe("over");
    expect(s.cause).toBe("wall");
  });

  it("hitting your own body ends the run", () => {
    const s = clearRun();
    s.body = [
      { x: 4, y: 4 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
      { x: 3, y: 4 },
      { x: 3, y: 3 },
    ];
    s.dir = "left";
    s.growPending = 2;
    s.food = { x: 0, y: 0 };
    turn(s, "down");
    tick(s);
    expect(s.status).toBe("over");
    expect(s.cause).toBe("body");
  });

  it("a spike ends the run", () => {
    const s = clearRun();
    const head = s.body[0]!;
    s.spikes = [{ x: head.x + 1, y: head.y }];
    tick(s);
    expect(s.status).toBe("over");
    expect(s.cause).toBe("spike");
  });

  it("glide saves you once from a wall hit, then the run ends", () => {
    const s = clearRun(1, ["glide"]);
    s.body = [{ x: s.size - 1, y: 0 }, { x: s.size - 2, y: 0 }];
    s.dir = "right";
    tick(s);
    expect(s.status).toBe("playing");
    expect(s.saved).toBe(true);
    tick(s);
    expect(s.status).toBe("over");
  });

  it("ballast starts you one cell longer", () => {
    expect(clearRun(1, ["ballast"]).body).toHaveLength(4);
  });

  it("greed grows you by two per food", () => {
    const s = clearRun(1, ["greed"]);
    s.food = { x: s.body[0]!.x + 1, y: s.body[0]!.y };
    const before = s.body.length;
    tick(s);
    tick(s);
    tick(s);
    expect(s.body.length).toBe(before + 2);
  });

  it("clearing the goal starts the next, bigger floor", () => {
    const s = clearRun();
    s.floorFood = floorGoal(0) - 1;
    s.food = { x: s.body[0]!.x + 1, y: s.body[0]!.y };
    tick(s);
    expect(s.floor).toBe(1);
    expect(s.floorCleared).toBe(true);
    expect(s.size).toBe(floorSize(1));
  });

  it("advance ticks at the floor's pace", () => {
    const s = clearRun();
    s.food = { x: 0, y: 0 };
    const head = s.body[0]!.x;
    advance(s, tickSeconds(0) * 3.5);
    expect(s.body[0]!.x).toBe(head + 3);
  });

  it("the board and the tick both get faster as floors go on, within limits", () => {
    expect(floorSize(100)).toBeLessThanOrEqual(14);
    expect(tickSeconds(100)).toBeGreaterThanOrEqual(0.09);
    expect(tickSeconds(1)).toBeLessThan(tickSeconds(0));
  });

  it("a dead run keeps a relic chosen from the ones not yet owned", () => {
    const s = clearRun(7, ["ballast"]);
    const r = relicOnDeath(s);
    expect(r).not.toBeNull();
    expect(["glide", "greed"]).toContain(r);
  });

  it("with every relic owned, a death keeps none", () => {
    const s = clearRun(7, [...RELICS]);
    expect(relicOnDeath(s)).toBeNull();
  });

  it("the run is deterministic for a seed (bot-driven, full state)", () => {
    const drive = (seed: number) => {
      const s = newRun(seed);
      for (let frame = 0; frame < 60 * 120 && s.status === "playing"; frame++) {
        const d = chooseDir(s);
        if (d) turn(s, d);
        advance(s, 1 / 60);
      }
      const { rng: _rng, ...rest } = s;
      return rest;
    };
    const a = drive(42);
    expect(a.floor).toBeGreaterThanOrEqual(2);
    expect(a.foodEaten).toBeGreaterThan(5);
    expect(drive(42)).toEqual(a);
    expect(drive(43)).not.toEqual(a);
  });

  const HEADINGS = [
    ["left", [{ x: 4, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 4 }], { x: 3, y: 4 }],
    ["up", [{ x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 }], { x: 4, y: 3 }],
    ["down", [{ x: 4, y: 2 }, { x: 4, y: 1 }, { x: 4, y: 0 }], { x: 4, y: 3 }],
  ] as const;
  for (const [dir, cells, food] of HEADINGS) {
    it(`clearing a floor while heading ${dir} keeps the heading and survives the next ticks`, () => {
      const s = clearRun();
      s.body = cells.map((c) => ({ ...c }));
      s.dir = dir;
      s.food = { ...food };
      s.floorFood = floorGoal(0) - 1;
      tick(s);
      expect(s.floor).toBe(1);
      expect(s.dir).toBe(dir);
      s.spikes = [];
      s.pickup = null;
      for (let i = 0; i < 2; i++) {
        s.food = { x: 0, y: 0 };
        tick(s);
        expect(s.status).toBe("playing");
      }
    });
  }

  describe("relic pickups", () => {
    /** A run that has just cleared floor `floor - 1` and entered `floor`. */
    function enterFloor(seed: number, floor: number, relics: SerpentState["relics"] = []): SerpentState {
      const s = newRun(seed, relics);
      s.floor = floor - 1;
      s.spikes = [];
      s.body = [{ x: 4, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 4 }];
      s.dir = "right";
      s.food = { x: 5, y: 4 };
      s.floorFood = floorGoal(s.floor) - 1;
      tick(s);
      expect(s.floor).toBe(floor);
      return s;
    }
    const withPickup = () => {
      for (let seed = 1; seed < 200; seed++) {
        const s = enterFloor(seed, 1);
        if (s.pickup) return s;
      }
      throw new Error("no seed with a pickup");
    };

    it("never appears on the first floor", () => {
      for (let seed = 1; seed < 100; seed++) expect(newRun(seed).pickup).toBeNull();
    });

    it("appears on some later floors, deterministically from the seed", () => {
      const key = (seed: number) => {
        const p = enterFloor(seed, 1).pickup;
        return p ? `${p.x},${p.y},${p.relic}` : null;
      };
      const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
      const first = seeds.map(key);
      expect(first.some((r) => r !== null)).toBe(true);
      expect(first.some((r) => r === null)).toBe(true);
      expect(seeds.map(key)).toEqual(first);
    });

    it("picking it up grants the relic for the rest of the run, with a counter for the chime", () => {
      const s = withPickup();
      const pickup = s.pickup!;
      expect(s.relics).not.toContain(pickup.relic);
      s.spikes = [];
      s.body = [{ x: pickup.x - 1, y: pickup.y }, { x: pickup.x - 2, y: pickup.y }, { x: pickup.x - 3, y: pickup.y }];
      s.dir = "right";
      s.food = { x: pickup.x, y: pickup.y === 0 ? 1 : 0 };
      s.nextDir = null;
      tick(s);
      expect(s.status).toBe("playing");
      expect(s.gotRelic).toBe(true);
      expect(s.pickedUp).toBe(1);
      expect(s.relics).toContain(pickup.relic);
      expect(s.pickup).toBeNull();
      tick(s);
      expect(s.gotRelic).toBe(false);
    });

    it("glide picked up in a run saves a wall hit, and doesn't touch the kept relics", () => {
      const s = clearRun(1);
      s.pickup = { x: 5, y: 4, relic: "glide" };
      s.body = [{ x: 4, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 4 }];
      s.food = { x: 0, y: 0 };
      tick(s);
      expect(s.glideLeft).toBe(1);
      s.body = [{ x: s.size - 1, y: 0 }, { x: s.size - 2, y: 0 }];
      s.dir = "right";
      tick(s);
      expect(s.status).toBe("playing");
      expect(s.saved).toBe(true);
      expect(s.kept).toEqual([]);
    });

    it("the saved relic list passed in is not mutated, and death still keeps one relic", () => {
      const kept: SerpentState["relics"] = ["ballast"];
      const s = newRun(3, kept);
      s.relics.push("glide");
      expect(kept).toEqual(["ballast"]);
      const r = relicOnDeath(s);
      expect(r).not.toBeNull();
      expect(r).not.toBe("ballast");
    });

    it("no pickup spawns when every relic is already owned", () => {
      for (let seed = 1; seed < 60; seed++) expect(enterFloor(seed, 1, [...RELICS]).pickup).toBeNull();
    });
  });
});

describe("Abyss Serpent bot", () => {
  const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
  const results = SEEDS.map((seed) => playRun(seed));

  it("the bot clears at least one floor on most seeds", () => {
    expect(results.filter((r) => r.floor >= 1).length).toBeGreaterThanOrEqual(14);
  });

  it("difficulty band: expert bot median floors and run length over 30 seeds, well above a novice", () => {
    const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
    const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
    const run = (driver?: (seed: number) => Driver) => seeds.map((seed) => playRun(seed, [], driver?.(seed)));
    const expert = run();
    const novice = run(noviceDriver);
    const eFloors = median(expert.map((r) => r.floor));
    const eSecs = median(expert.map((r) => r.seconds));
    const nFloors = median(novice.map((r) => r.floor));
    const nSecs = median(novice.map((r) => r.seconds));
    // Measured: expert median 5 floors / ~51 s; novice median 1 floor / ~5 s.
    expect(eFloors).toBeGreaterThanOrEqual(4);
    expect(eFloors).toBeLessThanOrEqual(8);
    expect(eSecs).toBeGreaterThanOrEqual(30);
    expect(eSecs).toBeLessThanOrEqual(120);
    expect(nFloors).toBeLessThanOrEqual(2);
    expect(nSecs).toBeLessThanOrEqual(20);
    expect(eFloors).toBeGreaterThan(nFloors);
    expect(eSecs).toBeGreaterThan(nSecs);
  });

  it("the bot gets further on some seeds (so floors are reachable)", () => {
    expect(Math.max(...results.map((r) => r.floor))).toBeGreaterThanOrEqual(3);
  });
});
