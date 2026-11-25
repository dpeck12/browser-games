import { describe, expect, it } from "vitest";
import { advance, floorGoal, floorSize, newRun, relicOnDeath, RELICS, tick, tickSeconds, turn, type SerpentState } from "./serpent";
import { playRun } from "./bot";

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

  it("the run is deterministic for a seed", () => {
    const a = newRun(42);
    const b = newRun(42);
    for (let i = 0; i < 300; i++) {
      tick(a);
      tick(b);
    }
    expect(a.body).toEqual(b.body);
    expect(a.food).toEqual(b.food);
  });
});

describe("Abyss Serpent bot", () => {
  const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
  const results = SEEDS.map((seed) => playRun(seed));

  it("the bot clears at least one floor on most seeds", () => {
    expect(results.filter((r) => r.floor >= 1).length).toBeGreaterThanOrEqual(14);
  });

  it("the bot gets further on some seeds (so floors are reachable)", () => {
    expect(Math.max(...results.map((r) => r.floor))).toBeGreaterThanOrEqual(3);
  });
});
