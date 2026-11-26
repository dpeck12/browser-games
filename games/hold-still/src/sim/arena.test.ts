import { describe, expect, it } from "vitest";
import { BOSS_AT, BOSS_GEMS, BOSS_HP, DURATION, H, STEP, UPGRADES, W, choose, newRun, rollChoices, runCoins, spawnInterval, step, xpNeeded, type State } from "./arena";
import { median, playRun, PLAYERS } from "./bots";

const tick = (s: State, mx: number, my: number, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(s, mx, my);
};

function withEnemy(s: State, x: number, y: number, hp = 2): void {
  s.enemies.push({ id: s.nextId++, kind: "bat", x, y, hp, speed: 0, r: 15, hit: 0 });
}

describe("Hold Still rules", () => {
  it("fires only while standing still", () => {
    const s = newRun(1);
    withEnemy(s, s.player.x + 200, s.player.y, 99);
    tick(s, 1, 0, 1); // moving
    expect(s.shots.length).toBe(0);
    expect(s.events).not.toContain("shoot");
    const t = newRun(1);
    withEnemy(t, t.player.x + 200, t.player.y, 99);
    tick(t, 0, 0, 1);
    expect(t.events).toContain("shoot");
  });

  it("a shot hurts the target, and a kill drops a gem", () => {
    const s = newRun(2);
    s.spawnTimer = 999;
    withEnemy(s, s.player.x + 150, s.player.y, 1);
    s.enemies[0]!.speed = 0;
    tick(s, 0, 0, 1);
    expect(s.kills).toBe(1);
    expect(s.enemies).toHaveLength(0);
    expect(s.gems.length + s.xp).toBeGreaterThan(0);
  });

  it("contact costs one health, then a short grace period", () => {
    const s = newRun(3);
    withEnemy(s, s.player.x, s.player.y, 999);
    tick(s, 1, 0, 0.3);
    expect(s.player.hp).toBe(s.stats.maxHp - 1);
    tick(s, 0, 0, 0.3);
    expect(s.player.hp).toBe(s.stats.maxHp - 1); // still invulnerable
  });

  it("the player stays inside the arena", () => {
    const s = newRun(4);
    tick(s, -1, -1, 5);
    expect(s.player.x).toBeGreaterThanOrEqual(0);
    expect(s.player.y).toBeGreaterThanOrEqual(0);
    tick(s, 1, 1, 10);
    expect(s.player.x).toBeLessThanOrEqual(W);
    expect(s.player.y).toBeLessThanOrEqual(H);
  });

  it("diagonal movement is not faster than straight", () => {
    const a = newRun(5);
    const b = newRun(5);
    tick(a, 1, 0, 0.5);
    tick(b, 1, 1, 0.5);
    expect(Math.hypot(b.player.x - W / 2, b.player.y - H / 2)).toBeCloseTo(a.player.x - W / 2, 0);
  });

  it("levelling up pauses the sim and offers three distinct upgrades; choosing resumes", () => {
    const s = newRun(6);
    s.xp = xpNeeded(1);
    s.gems.push({ x: s.player.x, y: s.player.y });
    step(s, 0, 0);
    expect(s.choices).toHaveLength(3);
    expect(new Set(s.choices).size).toBe(3);
    const t = s.t;
    step(s, 0, 0);
    expect(s.t).toBe(t); // paused
    expect(choose(s, "rate")).toBe(false); // may not be offered
    const pick = s.choices[0]!;
    expect(choose(s, pick)).toBe(true);
    expect(s.choices).toEqual([]);
    step(s, 0, 0);
    expect(s.t).toBeGreaterThan(t);
  });

  it("upgrades change the stats and stop being offered at their maximum", () => {
    const s = newRun(7);
    s.choices = ["damage"];
    choose(s, "damage");
    expect(s.stats.damage).toBeCloseTo(1.4);
    s.taken.shots = UPGRADES.find((u) => u.id === "shots")!.max;
    for (let i = 0; i < 30; i++) expect(rollChoices(s)).not.toContain("shots");
  });

  it("nova hits enemies around you even while you move", () => {
    const s = newRun(8);
    s.stats.nova = 1;
    s.player.novaTimer = 0.05;
    withEnemy(s, s.player.x + 40, s.player.y, 1);
    s.enemies[0]!.speed = 0;
    tick(s, 1, 0, 0.3);
    expect(s.kills).toBe(1);
  });

  it("spawns get faster over time but never below the floor", () => {
    expect(spawnInterval(0)).toBeGreaterThan(spawnInterval(60));
    expect(spawnInterval(1000)).toBeCloseTo(0.22);
  });

  it("is deterministic from a seed", () => {
    const a = newRun(9);
    const b = newRun(9);
    for (let i = 0; i < 600; i++) {
      step(a, Math.sin(i / 30), 0);
      step(b, Math.sin(i / 30), 0);
    }
    expect(a.enemies.map((e) => [e.x, e.y])).toEqual(b.enemies.map((e) => [e.x, e.y]));
  });

  it("coins reward time, kills and winning", () => {
    const s = newRun(1);
    s.t = 80;
    s.kills = 60;
    expect(runCoins(s)).toBe(10 + 10);
    s.won = true;
    expect(runCoins(s)).toBe(35);
  });
});

describe("the finale boss", () => {
  it("arrives once at BOSS_AT, with a warning event", () => {
    const s = newRun(3);
    s.spawnTimer = 9999;
    s.t = BOSS_AT - 0.05;
    s.player.hp = 99;
    tick(s, 1, 0, 0.2);
    expect(s.events.filter((e) => e === "boss")).toHaveLength(1);
    expect(s.enemies.filter((e) => e.kind === "boss")).toHaveLength(1);
    s.events.length = 0;
    tick(s, 1, 0, 1);
    expect(s.enemies.filter((e) => e.kind === "boss")).toHaveLength(1);
    expect(s.events).not.toContain("boss");
  });

  it("is big and tough, and killing it drops a pile of gems and records where it died", () => {
    const s = newRun(4);
    s.spawnTimer = 9999;
    s.t = BOSS_AT - 0.05;
    tick(s, 0, 0, 0.1);
    const boss = s.enemies.find((e) => e.kind === "boss")!;
    expect(boss.hp).toBe(BOSS_HP);
    expect(boss.r).toBeGreaterThan(30);
    boss.hp = 0;
    boss.x = 10;
    s.gems.length = 0;
    tick(s, 0, 0, 0.05);
    expect(s.gems.length + s.xp).toBeGreaterThanOrEqual(BOSS_GEMS - 1);
    expect(s.deaths.some((d) => d.kind === "boss")).toBe(true);
  });
});

describe("deaths", () => {
  it("every kill is recorded with its position for the particles", () => {
    const s = newRun(2);
    s.spawnTimer = 999;
    withEnemy(s, s.player.x + 150, s.player.y, 1);
    s.enemies[0]!.speed = 0;
    tick(s, 0, 0, 1);
    expect(s.deaths).toHaveLength(1);
    expect(Math.abs(s.deaths[0]!.x - (s.player.x + 150))).toBeLessThan(2);
  });
});

describe("Hold Still balance (bots)", () => {
  const N = 12;
  const results = Object.fromEntries(
    Object.entries(PLAYERS).map(([name, p]) => [name, Array.from({ length: N }, (_, i) => playRun(i + 1, p()))]),
  ) as Record<string, State[]>;
  const report = (k: string) => `${k}: median ${median(results[k]!.map((s) => s.t)).toFixed(0)}s, wins ${results[k]!.filter((s) => s.won).length}/${N}, kills ${median(results[k]!.map((s) => s.kills))}`;

  it("standing still the whole run dies early", () => {
    expect(median(results.stander!.map((s) => s.t)), report("stander")).toBeLessThan(35);
  });

  it("never stopping (pure running) does not win: no kills, no upgrades, the arena fills", () => {
    expect(results.runner!.filter((s) => s.won).length, report("runner")).toBeLessThanOrEqual(Math.floor(N * 0.25));
  });

  it("stopping to shoot when it is safe beats both extremes", () => {
    const kiter = median(results.kiter!.map((s) => s.t));
    expect(kiter, report("kiter")).toBeGreaterThan(median(results.stander!.map((s) => s.t)) * 1.5);
    expect(kiter, report("kiter")).toBeGreaterThan(median(results.runner!.map((s) => s.t)));
  });

  it("the kiter can win sometimes but not always (a hard-but-fair target of 15-85%)", () => {
    const wins = results.kiter!.filter((s) => s.won).length / N;
    expect(wins, report("kiter")).toBeGreaterThanOrEqual(0.15);
    expect(wins, report("kiter")).toBeLessThanOrEqual(0.85);
  });

  it("a run lasts at most DURATION seconds", () => {
    for (const s of results.kiter!) expect(s.t).toBeLessThanOrEqual(DURATION + 0.1);
  });
});
