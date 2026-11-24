import { describe, expect, it } from "vitest";
import {
  TUNING,
  angleDiff,
  build,
  canUpgrade,
  grantReward,
  initialState,
  levelDamage,
  towerLevelLabel,
  upgrade,
  upgradeCost,
  inArc,
  startWave,
  stepBattle,
  waveQueue,
  type MapDef,
} from "./battle";

const DT = 1 / 60;
const oneLane = (kind: "grunt" | "runner" | "brute", count: number, laneDeg = 0): MapDef => ({
  id: "test",
  name: "Test",
  lanes: [laneDeg],
  waves: [[{ kind, count, lane: 0, at: 0, gap: 1 }]],
});

function runWave(map: MapDef, s = initialState(), turn = 0): ReturnType<typeof initialState> {
  startWave(map, s);
  for (let i = 0; i < 60 * 120 && s.phase === "wave"; i++) stepBattle(map, s, turn, DT);
  return s;
}

describe("battle", () => {
  it("starts with one cannon, the starting gold and a full keep", () => {
    const s = initialState();
    expect(s.towers.filter(Boolean)).toEqual(["cannon"]);
    expect(s.gold).toBe(TUNING.startGold);
    expect(s.keep).toBe(TUNING.keepHp);
  });

  it("builds only between waves, on empty slots, with enough gold", () => {
    const s = initialState();
    expect(build(s, 0, "frost")).toBe(false); // occupied
    expect(build(s, 1, "bolt")).toBe(false); // 70 > 60
    expect(build(s, 1, "cannon")).toBe(true);
    expect(s.gold).toBe(10);
    s.gold = 500;
    startWave(oneLane("grunt", 1), s);
    expect(build(s, 2, "frost")).toBe(false); // mid-wave
  });

  it("lets the ring spin while building, but nothing else moves", () => {
    const s = initialState();
    stepBattle(oneLane("grunt", 1), s, 0.2, DT);
    expect(s.ring).toBeCloseTo(0.2);
    expect(s.enemies).toHaveLength(0);
    stepBattle(oneLane("grunt", 1), s, 5, DT);
    expect(s.ring).toBeCloseTo(0.2 + TUNING.maxTurnPerStep);
  });

  it("the cannon kills enemies walking into its arc and earns gold", () => {
    const map = oneLane("grunt", 3, 0);
    const s = runWave(map);
    expect(s.phase).toBe("won"); // a one-wave map
    expect(s.keep).toBe(TUNING.keepHp);
    expect(s.gold).toBe(TUNING.startGold + 3 * TUNING.enemies.grunt.bounty + TUNING.waveBonusBase + TUNING.waveBonusPerWave);
  });

  it("enemies outside every arc reach the keep and hurt it, without bounty", () => {
    const map = oneLane("brute", 2, 180);
    const s = runWave(map);
    expect(s.keep).toBe(TUNING.keepHp - 2 * TUNING.enemies.brute.damage);
    expect(s.gold).toBe(TUNING.startGold + TUNING.waveBonusBase + TUNING.waveBonusPerWave);
  });

  it("spinning the ring turns the arc onto the enemies", () => {
    const s = initialState();
    s.ring = Math.PI; // slot 0 now faces left
    const s2 = runWave(oneLane("grunt", 3, 180), s);
    expect(s2.keep).toBe(TUNING.keepHp);
  });

  it("frost slows, bolt chains, armour reduces damage", () => {
    const map: MapDef = { id: "t", name: "t", lanes: [0], waves: [[{ kind: "grunt", count: 3, lane: 0, at: 0, gap: 0.2 }]] };
    const s = initialState();
    s.towers = ["frost", null, null, null, null, null];
    startWave(map, s);
    for (let i = 0; i < 60 * 3; i++) stepBattle(map, s, 0, DT);
    expect(s.enemies.some((e) => e.slow > 0)).toBe(true);

    const b = initialState();
    b.towers = ["bolt", null, null, null, null, null];
    startWave(map, b);
    let chained = false;
    for (let i = 0; i < 60 * 8 && !chained; i++) {
      stepBattle(map, b, 0, DT);
      chained = b.effects.filter((fx) => fx.kind === "bolt" && fx.age === 0).length >= 2;
    }
    expect(chained).toBe(true);

    const c = initialState();
    startWave(oneLane("brute", 1), c);
    let firstHit = 0;
    for (let i = 0; i < 60 * 15 && !firstHit; i++) {
      stepBattle(oneLane("brute", 1), c, 0, DT);
      const e = c.enemies[0];
      if (e && e.hp < e.maxHp) firstHit = e.maxHp - e.hp;
    }
    expect(firstHit).toBe(TUNING.towers.cannon.damage - TUNING.enemies.brute.armor);
  });

  it("arcs are limited by angle and range", () => {
    const s = initialState();
    const e = { id: 1, kind: "grunt" as const, angle: 0, r: 200, hp: 1, maxHp: 1, slow: 0 };
    expect(inArc(s, 0, e)).toBe(true);
    expect(inArc(s, 0, { ...e, angle: Math.PI / 2 })).toBe(false);
    expect(inArc(s, 0, { ...e, r: TUNING.spawnRadius })).toBe(false);
  });

  it("waves replay exactly from the same seed", () => {
    const map = oneLane("runner", 5);
    expect(waveQueue(map, 0)).toEqual(waveQueue(map, 0));
    const a = runWave(map);
    const b = runWave(map);
    expect(a).toEqual(b);
  });

  it("the reward gold is granted once per map, between waves only", () => {
    const s = initialState();
    expect(grantReward(s)).toBe(true);
    expect(grantReward(s)).toBe(false);
    expect(s.gold).toBe(TUNING.startGold + TUNING.rewardGold);
  });

  it("the keep falling ends the map", () => {
    const s = initialState();
    s.keep = 1;
    s.towers = [null, null, null, null, null, null];
    const end = runWave(oneLane("grunt", 3), s);
    expect(end.phase).toBe("lost");
    expect(end.keep).toBe(0);
  });

  it("angleDiff wraps", () => {
    expect(angleDiff(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(0.2);
    expect(angleDiff(-3, 3)).toBeCloseTo(Math.PI * 2 - 6);
  });

  it("upgrades a standing tower between waves, paying gold and raising its level", () => {
    const s = initialState();
    s.gold = 500;
    const cost = upgradeCost(s, 0);
    expect(upgrade(s, 0)).toBe(true);
    expect(s.levels[0]).toBe(2);
    expect(s.gold).toBe(500 - cost);
    expect(s.goldSpent).toBe(cost);
  });

  it("does not upgrade an empty slot, a maxed tower, or anything during a wave", () => {
    const s = initialState();
    s.gold = 10_000;
    expect(upgrade(s, 1)).toBe(false); // empty slot
    while (upgrade(s, 0)) { /* raise to the cap */ }
    expect(s.levels[0]).toBe(TUNING.upgrade.maxLevel);
    expect(canUpgrade(s, 0)).toBe(false);
    s.phase = "wave";
    s.levels[0] = 1;
    expect(canUpgrade(s, 0)).toBe(false);
  });

  it("scales damage with level", () => {
    expect(levelDamage(1)).toBe(1);
    expect(levelDamage(TUNING.upgrade.maxLevel)).toBeCloseTo(1 + (TUNING.upgrade.maxLevel - 1) * TUNING.upgrade.damagePerLevel);
  });

  it("a newly built tower starts at level 1", () => {
    const s = initialState();
    s.gold = 500;
    s.levels[2] = 3;
    expect(build(s, 2, "frost")).toBe(true);
    expect(s.levels[2]).toBe(1);
  });

  it("labels a tower's level and next upgrade cost, and nothing for an empty slot", () => {
    const s = initialState();
    s.gold = 10_000;
    expect(towerLevelLabel(s, 1)).toBe(""); // slot 1 starts empty
    build(s, 1, "cannon");
    expect(towerLevelLabel(s, 1)).toBe(`Lv 1 · next ${upgradeCost(s, 1)}g`);
    upgrade(s, 1);
    expect(towerLevelLabel(s, 1)).toBe(`Lv 2 · next ${upgradeCost(s, 1)}g`);
    while (upgrade(s, 1)) { /* raise to the cap */ }
    expect(towerLevelLabel(s, 1)).toBe(`Lv ${TUNING.upgrade.maxLevel} · max`);
  });
});
