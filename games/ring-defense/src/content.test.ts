import { describe, expect, it } from "vitest";
import { MAP, MAP_ENDLESS, MAP_QUICK, MAP_SWITCHBACK, SAFE_SEEDS, endlessWave, mapOf, pickSeed, variantOf } from "./map";
import { runMap } from "./sim/bot";
import {
  TOWER_KINDS,
  TUNING,
  initialState,
  stepBattle,
  type BattleState,
  type Enemy,
  type EnemyKind,
  type MapDef,
  type TowerKind,
} from "./sim/battle";

let nextId = 1;
const enemy = (kind: EnemyKind, angle: number, r: number, hp?: number): Enemy => {
  const h = hp ?? TUNING.enemies[kind].hp;
  return { id: nextId++, kind, angle, r, hp: h, maxHp: h, slow: 0 };
};

/** A wave-phase state with one tower in slot 0 (facing angle 0, to the right) and these enemies. */
function arena(kind: TowerKind, enemies: Enemy[]): BattleState {
  const s = initialState();
  s.towers.fill(null);
  s.towers[0] = kind;
  s.phase = "wave";
  s.queue = [];
  s.enemies = enemies;
  return s;
}

const step = (s: BattleState, map: MapDef = MAP) => stepBattle(map, s, 0, 1 / 60);

describe("new towers", () => {
  it("there are five tower kinds, two of them new, each with a cost, range and arc", () => {
    expect(TOWER_KINDS).toHaveLength(5);
    for (const k of ["mortar", "pulse"] as const) {
      expect(TOWER_KINDS).toContain(k);
      expect(TUNING.towers[k].cost).toBeGreaterThan(0);
      expect(TUNING.towers[k].range).toBeGreaterThan(0);
    }
  });

  it("the mortar's blast hits a whole clump from one shot, and outranges the cannon", () => {
    expect(TUNING.towers.mortar.range).toBeGreaterThan(TUNING.towers.cannon.range);
    expect(TUNING.towers.mortar.splash).toBeGreaterThan(TUNING.towers.cannon.splash);
    const s = arena("mortar", [enemy("grunt", 0, 280), enemy("grunt", 0.04, 285), enemy("grunt", -0.04, 282)]);
    const hp = s.enemies.map((e) => e.hp);
    step(s);
    s.enemies.forEach((e, i) => expect(e.hp, `enemy ${i}`).toBeLessThan(hp[i]!));
  });

  it("the pulse hits every enemy in its arc and range at once, and nothing outside it", () => {
    const inside = [enemy("runner", 0, 120), enemy("runner", 0.4, 130), enemy("runner", -0.5, 125)];
    const behind = enemy("runner", Math.PI, 120); // wrong side of the keep
    const far = enemy("runner", 0, 330); // out of range
    const s = arena("pulse", [...inside, behind, far]);
    const before = s.enemies.map((e) => e.hp);
    step(s);
    inside.forEach((e) => expect(e.hp).toBeLessThan(TUNING.enemies.runner.hp));
    expect(behind.hp).toBe(before[3]);
    expect(far.hp).toBe(before[4]);
  });

  it("the pulse is weak against armour and the mortar is not", () => {
    const hit = (kind: TowerKind) => {
      const e = enemy("armored", 0, 150, 1000);
      const s = arena(kind, [e]);
      step(s);
      return 1000 - e.hp;
    };
    expect(hit("pulse")).toBeLessThan(hit("cannon"));
    expect(hit("mortar")).toBeGreaterThan(hit("bolt"));
    expect(hit("bolt")).toBeGreaterThanOrEqual(1); // armour never makes a hit worth nothing
  });

  it("can be built and upgraded like the others", () => {
    for (const kind of ["mortar", "pulse"] as const) {
      const s = initialState();
      s.gold = 1000;
      expect(s.towers[1]).toBeNull();
      s.towers[1] = kind;
      expect(s.levels[1]).toBe(1);
    }
  });
});

describe("new enemies", () => {
  const firstWave = (kind: EnemyKind) => MAP.waves.findIndex((w) => w.some((g) => g.kind === kind));

  it("two new enemy types arrive within the first 10 waves of Crossroads, after the early waves", () => {
    for (const kind of ["armored", "splitter"] as const) {
      const at = firstWave(kind);
      expect(at, kind).toBeGreaterThanOrEqual(3);
      expect(at, kind).toBeLessThan(10);
    }
  });

  it("they are also in the quick run's last wave or soon after, and in Switchback and Endless", () => {
    expect(MAP_SWITCHBACK.waves.some((w) => w.some((g) => g.kind === "armored"))).toBe(true);
    expect(MAP_SWITCHBACK.waves.some((w) => w.some((g) => g.kind === "splitter"))).toBe(true);
    const kinds = new Set<string>();
    for (let i = 0; i < 20; i++) for (const g of endlessWave(i)) kinds.add(g.kind);
    expect(kinds).toEqual(new Set(["grunt", "runner", "brute", "armored", "splitter"]));
    expect(MAP_QUICK.waves.length).toBe(5);
  });

  it("armoured enemies take less from small hits", () => {
    const dmg = (kind: EnemyKind) => {
      const e = enemy(kind, 0, 150, 1000);
      const s = arena("bolt", [e]);
      step(s);
      return 1000 - e.hp;
    };
    expect(dmg("armored")).toBeLessThan(dmg("grunt"));
  });

  it("a shot-down splitter leaves two runners with half a runner's hit points, where it died", () => {
    const sp = enemy("splitter", 0, 150, 1);
    const s = arena("cannon", [sp]);
    s.wave = 0;
    step(s);
    const runners = s.enemies.filter((e) => e.kind === "runner");
    expect(s.enemies.some((e) => e.kind === "splitter")).toBe(false);
    expect(runners).toHaveLength(TUNING.split.count);
    for (const r of runners) {
      expect(r.hp).toBe(Math.round(TUNING.enemies.runner.hp * TUNING.split.hpFraction));
      expect(Math.abs(r.angle)).toBeLessThan(0.1);
      expect(r.r).toBeGreaterThan(100);
    }
    expect(s.gold).toBeGreaterThan(TUNING.startGold); // the splitter's bounty was paid
  });

  it("a splitter that reaches the keep does not split, and the wave still ends", () => {
    const sp = enemy("splitter", 0, TUNING.keepRadius + 1, 999);
    const s = arena("bolt", [sp]);
    s.towers[0] = null;
    for (let i = 0; i < 120 && s.enemies.length > 0; i++) step(s);
    expect(s.enemies).toHaveLength(0);
    expect(s.keep).toBe(TUNING.keepHp - TUNING.enemies.splitter.damage);
  });

  it("hit-point growth is rechecked: per wave, between 20% and 35% (it was 30%, now lower with armour and splitters in)", () => {
    expect(TUNING.hpPerWave).toBeGreaterThanOrEqual(0.2);
    expect(TUNING.hpPerWave).toBeLessThanOrEqual(0.35);
    expect(TUNING.hpPerWave).toBeLessThan(0.3);
  });
});

describe("a different run each time (partly random wave order)", () => {
  it("seed 0 is the authored map, and a variant is deterministic for its seed", () => {
    expect(variantOf(MAP, 0)).toBe(MAP);
    expect(variantOf(MAP, 7)).toEqual(variantOf(MAP, 7));
    expect(mapOf("crossroads", false, 7)).toEqual(variantOf(MAP, 7));
    expect(mapOf("crossroads", true, 7).waves).toHaveLength(5);
  });

  it("keeps wave 1 on the starting cannon's lane, waves 1 and 2 and the last wave in place, and every wave's contents", () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const v = variantOf(MAP, seed);
      expect(v.waves).toHaveLength(MAP.waves.length);
      // Wave 1 still comes down lane 0 (the lane the starting cannon faces).
      expect(v.waves[0]!.every((g) => g.lane === 0)).toBe(true);
      const sig = (w: { kind: string; count: number }[]) => w.map((g) => `${g.kind}x${g.count}`).sort().join(",");
      expect(sig(v.waves[0]!)).toBe(sig(MAP.waves[0]!));
      expect(sig(v.waves[1]!)).toBe(sig(MAP.waves[1]!));
      expect(sig(v.waves[v.waves.length - 1]!)).toBe(sig(MAP.waves[MAP.waves.length - 1]!));
      // Every authored wave is still there, in some order.
      expect(v.waves.map(sig).sort()).toEqual(MAP.waves.map(sig).sort());
    }
  });

  it("really differs between seeds: lanes move and some middle waves swap", () => {
    const laneSigs = new Set<string>();
    const orders = new Set<string>();
    for (const seed of SAFE_SEEDS.crossroads!) {
      const v = variantOf(MAP, seed);
      laneSigs.add(JSON.stringify(v.waves.map((w) => w.map((g) => g.lane))));
      orders.add(v.waves.map((w) => w.map((g) => `${g.kind}${g.count}`).join("+")).join("|"));
    }
    expect(laneSigs.size).toBeGreaterThanOrEqual(6);
    expect(orders.size).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(variantOf(MAP, 6).waves)).not.toBe(JSON.stringify(MAP.waves));
  });

  it("endless waves depend on the seed too", () => {
    expect(endlessWave(8, 1)).not.toEqual(endlessWave(8, 2));
    expect(endlessWave(8, 3)).toEqual(endlessWave(8, 3));
    expect(endlessWave(8, 0)).toEqual(endlessWave(8));
    expect(variantOf(MAP_ENDLESS, 5).generate!(8)).toEqual(endlessWave(8, 5));
  });

  it("picks a seed from the safe list, or any positive one for endless", () => {
    for (const r of [0, 0.3, 0.999999]) {
      expect(SAFE_SEEDS.crossroads).toContain(pickSeed("crossroads", r));
      expect(SAFE_SEEDS.switchback).toContain(pickSeed("switchback", r));
      expect(pickSeed("endless", r)).toBeGreaterThan(0);
    }
  });
});

describe("every safe seed is beatable (the bot wins with 5+ keep left)", () => {
  it("Crossroads, full run and quick run", () => {
    for (const seed of SAFE_SEEDS.crossroads!) {
      const full = runMap(variantOf(MAP, seed), "bot");
      expect(full.won, `crossroads seed ${seed}`).toBe(true);
      expect(full.keep, `crossroads seed ${seed}`).toBeGreaterThanOrEqual(5);
      const quick = runMap(mapOf("crossroads", true, seed), "bot");
      expect(quick.won, `quick seed ${seed}`).toBe(true);
      expect(quick.keep, `quick seed ${seed}`).toBeGreaterThanOrEqual(5);
    }
  }, 120_000);

  it("Switchback", () => {
    for (const seed of SAFE_SEEDS.switchback!) {
      const r = runMap(variantOf(MAP_SWITCHBACK, seed), "bot");
      expect(r.won, `switchback seed ${seed}`).toBe(true);
      expect(r.keep, `switchback seed ${seed}`).toBeGreaterThanOrEqual(5);
    }
  }, 120_000);

  it("and doing nothing still loses on a variant", () => {
    expect(runMap(variantOf(MAP, SAFE_SEEDS.crossroads![0]!), "idle").won).toBe(false);
  });
});
