import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { FixedStep, Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { DAILY_STREAK_CAP, addBonusCoins, dayCleared, liveDailyStreak, loadProgress, recordDailyWin, recordLoss, recordPlay, recordRush, recordShift, recordWin, shiftUnlocked } from "./progress";
import { dailyConfig, rushOf } from "./modes";
import { shiftDay, shiftOrders, shiftShip } from "./shift";
import { sensiblePolicy, type Action } from "./sim/bots";
import { daySeed, deliver, generateOrders, initialState, merge, stepDay, type DayState } from "./sim/dock";
import type { DayConfig, Upgrades } from "./sim/types";
import { UPGRADES, anyAffordable, balance, buyUpgrade, canAfford, firstBuyOffer, nextCost } from "./upgrades";
import { dayNumber } from "./date";

/**
 * Golden files for the Unity port, milestone M2 (#310, docs/unity-port-merge-dock.md section 5): upgrades,
 * Rush, daily harbour, harbour shift and the progress rules. Writes only when PARITY_OUT is set:
 *
 *   PARITY_OUT=<path-to>/android-games/merge-dock/Assets/Tests/Golden npx vitest run games/merge-dock/src/parity-export-modes.test.ts
 */
const OUT = process.env.PARITY_OUT;
const SNAPSHOT_EVERY = 300;

function write(name: string, data: unknown): void {
  const file = resolve(OUT!, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data)}\n`);
}

/** The fields the C# DayConfig carries, so the builders can be compared field by field. */
function summary(c: DayConfig) {
  return {
    id: c.id,
    name: c.name,
    ships: c.ships,
    maxOrderTier: c.maxOrderTier,
    minUnits: c.orderUnits[0],
    maxUnits: c.orderUnits[1],
    maxLines: c.maxLines,
    arrivalInterval: c.arrivalInterval,
    tier2Chance: c.tier2Chance,
    tideSeconds: c.tideSeconds,
    startCrates: c.startCrates,
    coinMult: c.coinMult ?? 1,
    harbour: c.harbour ?? 0,
    fog: c.fog ?? 0,
    second: c.second ?? null,
    rush: c.rush ?? null,
  };
}

function snapshot(s: DayState, step: number) {
  return {
    step,
    time: s.time,
    status: s.status,
    coins: s.coins,
    shipsDone: s.shipsDone,
    slots: [...s.slots],
    fog: [...s.fog],
    shipTide: s.ship ? s.ship.tide : null,
    arrivalTimer: s.arrivalTimer,
    shipTimer: s.shipTimer,
    craneTimer: s.craneTimer === Infinity ? null : s.craneTimer,
    blocked: [...s.blocked],
  };
}

function apply(s: DayState, a: Action): void {
  if (a.kind === "merge") merge(s, a.from, a.to);
  else if (a.kind === "deliver") deliver(s, a.slot);
}

type Spec = { mode: "rush"; base: string } | { mode: "daily"; key: string } | { mode: "shift"; seed: number };

function resolveSpec(spec: Spec): { config: DayConfig; orders?: ReturnType<typeof generateOrders> } {
  if (spec.mode === "rush") return { config: rushOf(DAYS.find((d) => d.id === spec.base)!)! };
  if (spec.mode === "daily") return { config: dailyConfig(spec.key) };
  return { config: shiftDay(), orders: shiftOrders(spec.seed) };
}

describe.skipIf(!OUT)("Unity parity export (modes)", () => {
  it("writes the Rush, daily and shift goldens", () => {
    const rush = DAYS.filter((d) => d.rush).map((d) => {
      const c = rushOf(d)!;
      return { base: d.id, config: summary(c), seed: daySeed(c), orders: generateOrders(c) };
    });
    const dailyKeys: string[] = [];
    for (let i = 0; i < 60; i++) {
      const t = Date.UTC(2026, 11, 1) + i * 86_400_000;
      dailyKeys.push(new Date(t).toISOString().slice(0, 10));
    }
    const daily = dailyKeys.map((key) => {
      const c = dailyConfig(key);
      return { key, config: summary(c), orders: generateOrders(c) };
    });
    const sd = shiftDay();
    write("modes.json", {
      rush,
      daily,
      shift: {
        config: summary(sd),
        ships: Array.from({ length: 120 }, (_, n) => ({ n, ...shiftShip(n) })),
        orders: { "1": shiftOrders(1), "7": shiftOrders(7) },
      },
    });
    expect(rush.length).toBe(DAYS.length);
  });

  it("writes the upgrade goldens", () => {
    write("upgrades.json", {
      defs: UPGRADES.map((u) => ({ id: u.id, costs: u.levels.map((l) => l.cost) })),
    });
    // A scripted shopping trip: (coins earned so far, buy attempts), recording each answer.
    const p = loadProgress({ get: () => ({}) } as never);
    const steps: unknown[] = [];
    const script: Array<{ earn: number; buy: string }> = [
      { earn: 50, buy: "tide" }, { earn: 40, buy: "tide" }, { earn: 100, buy: "slots" }, { earn: 0, buy: "lucky" },
      { earn: 600, buy: "slots" }, { earn: 0, buy: "crane" }, { earn: 2000, buy: "crane" }, { earn: 0, buy: "crane" },
      { earn: 0, buy: "crane" }, { earn: 0, buy: "crane" }, { earn: 3000, buy: "tide" }, { earn: 0, buy: "tide" },
      { earn: 0, buy: "tide" }, { earn: 0, buy: "lucky" }, { earn: 0, buy: "lucky" }, { earn: 0, buy: "lucky" }, { earn: 0, buy: "lucky" },
    ];
    for (const { earn, buy } of script) {
      p.coins += earn;
      const id = buy as keyof Upgrades;
      const before = { affordable: canAfford(p, id), cost: nextCost(p, id), offer: firstBuyOffer(p), any: anyAffordable(p) };
      const bought = buyUpgrade(p, id);
      steps.push({ earn, buy, ...before, bought, balance: balance(p), upgrades: { ...p.upgrades } });
    }
    write("upgrades-trip.json", steps);
  });

  it("writes the progress goldens", () => {
    // Loading: partial and damaged saves become a clean progress.
    const loads = [
      {},
      { unlocked: 3, coins: 50 },
      { unlocked: "x", coins: null, spent: 9, bestShift: 3.9 },
      { upgrades: { slots: 9, tide: -1, crane: 1.7, lucky: "x" }, bestShift: -4 },
      { dailyStreak: 4, dailyLast: "2026-12-01", dailyDone: { "2026-12-01": 55 }, rushOn: true, bestRush: { d01: 90 }, plays: { d01: 3 }, losses: { d02: { "dock-full": 1, "ship-missed": 2 } } },
      { bestShift: Infinity, rushOn: "yes" },
    ].map((input) => ({ input, output: loadProgress({ get: () => input } as never) }));

    // Recording: a script of operations and the full progress after each one.
    const p = loadProgress({ get: () => ({}) } as never);
    const log: unknown[] = [];
    const run = (op: Record<string, unknown>, fn: () => unknown) => {
      const result = fn();
      log.push({ op, result: result ?? null, progress: JSON.parse(JSON.stringify(p)) });
    };
    run({ op: "play", day: "d01" }, () => recordPlay(p, "d01"));
    run({ op: "loss", day: "d01", reason: "dock-full" }, () => recordLoss(p, "d01", "dock-full"));
    run({ op: "loss", day: "d01", reason: "ship-missed" }, () => recordLoss(p, "d01", "ship-missed"));
    run({ op: "win", day: "d01", index: 0, count: 10, coins: 40 }, () => recordWin(p, "d01", 0, 10, 40));
    run({ op: "win", day: "d01", index: 0, count: 10, coins: 30 }, () => recordWin(p, "d01", 0, 10, 30));
    run({ op: "win", day: "d02", index: 1, count: 10, coins: 60 }, () => recordWin(p, "d02", 1, 10, 60));
    run({ op: "win", day: "d10", index: 9, count: 10, coins: 200 }, () => recordWin(p, "d10", 9, 10, 200));
    run({ op: "cleared", day: "d01" }, () => dayCleared(p, "d01"));
    run({ op: "cleared", day: "d05" }, () => dayCleared(p, "d05"));
    run({ op: "rush", day: "d01", coins: 80 }, () => recordRush(p, "d01", 80));
    run({ op: "rush", day: "d01", coins: 50 }, () => recordRush(p, "d01", 50));
    run({ op: "shiftUnlocked" }, () => shiftUnlocked(p));
    run({ op: "shift", ships: 7, coins: 120 }, () => recordShift(p, 7, 120));
    run({ op: "shift", ships: 5, coins: 90 }, () => recordShift(p, 5, 90));
    // Daily: a streak, a gap, a replay, more than 30 dates.
    run({ op: "daily", key: "2026-12-01", coins: 70 }, () => recordDailyWin(p, "2026-12-01", 70));
    run({ op: "daily", key: "2026-12-02", coins: 80 }, () => recordDailyWin(p, "2026-12-02", 80));
    run({ op: "daily", key: "2026-12-02", coins: 95 }, () => recordDailyWin(p, "2026-12-02", 95));
    run({ op: "liveStreak", today: "2026-12-03" }, () => liveDailyStreak(p, "2026-12-03"));
    run({ op: "liveStreak", today: "2026-12-04" }, () => liveDailyStreak(p, "2026-12-04"));
    run({ op: "daily", key: "2026-12-05", coins: 60 }, () => recordDailyWin(p, "2026-12-05", 60));
    for (let i = 0; i < DAILY_STREAK_CAP + 3; i++) {
      const key = new Date(Date.UTC(2026, 11, 6 + i)).toISOString().slice(0, 10);
      run({ op: "daily", key, coins: 50 + i }, () => recordDailyWin(p, key, 50 + i));
    }
    for (let i = 0; i < 40; i++) {
      const key = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
      run({ op: "daily", key, coins: 10 }, () => recordDailyWin(p, key, 10));
    }
    run({ op: "bonus", day: "d02", coins: 60 }, () => addBonusCoins(p, "d02", 60));
    run({ op: "buy", id: "tide" }, () => buyUpgrade(p, "tide"));
    run({ op: "buy", id: "crane" }, () => buyUpgrade(p, "crane"));
    write("progress.json", { loads, log });
    expect(dayNumber("1970-01-02")).toBe(1);
    write("daynumber.json", ["1970-01-01", "1970-01-02", "2026-12-02", "2027-03-01", "2028-02-29", "2028-03-01"].map((key) => ({ key, n: dayNumber(key) })));
  });

  const upgradeSets: Upgrades[] = [
    { slots: 0, tide: 0, crane: 0, lucky: 0 },
    { slots: 1, tide: 1, crane: 1, lucky: 1 },
    { slots: 2, tide: 3, crane: 3, lucky: 3 },
    { slots: 0, tide: 0, crane: 2, lucky: 0 },
  ];
  const cases: Array<{ name: string; spec: Spec | { mode: "base"; base: string }; u: number; reaction: number; seed: number; maxSeconds: number }> = [
    ...["d03", "d06", "d09"].flatMap((base) => [1, 2].map((u) => ({ name: `base-${base}-u${u}`, spec: { mode: "base" as const, base }, u, reaction: 1.2, seed: 1, maxSeconds: 900 }))),
    { name: "base-d05-u3", spec: { mode: "base", base: "d05" }, u: 3, reaction: 1.0, seed: 2, maxSeconds: 900 },
    { name: "rush-d05", spec: { mode: "rush", base: "d05" }, u: 0, reaction: 1.0, seed: 1, maxSeconds: 900 },
    { name: "rush-d10", spec: { mode: "rush", base: "d10" }, u: 1, reaction: 1.2, seed: 1, maxSeconds: 900 },
    { name: "rush-d02", spec: { mode: "rush", base: "d02" }, u: 0, reaction: 1.4, seed: 3, maxSeconds: 900 },
    { name: "daily-a", spec: { mode: "daily", key: "2026-12-02" }, u: 0, reaction: 1.4, seed: 1, maxSeconds: 900 },
    { name: "daily-b", spec: { mode: "daily", key: "2026-12-17" }, u: 2, reaction: 1.0, seed: 1, maxSeconds: 900 },
    { name: "daily-c", spec: { mode: "daily", key: "2027-01-09" }, u: 1, reaction: 1.2, seed: 2, maxSeconds: 900 },
    { name: "shift-1", spec: { mode: "shift", seed: 1 }, u: 0, reaction: 1.2, seed: 1, maxSeconds: 400 },
    { name: "shift-7", spec: { mode: "shift", seed: 7 }, u: 1, reaction: 1.0, seed: 1, maxSeconds: 240 },
  ];

  for (const c of cases) {
    it(`replay ${c.name}`, () => {
      const upgrades = upgradeSets[c.u]!;
      let config: DayConfig;
      let orders: ReturnType<typeof generateOrders> | undefined;
      if (c.spec.mode === "base") config = DAYS.find((d) => d.id === (c.spec as { base: string }).base)!;
      else ({ config, orders } = resolveSpec(c.spec));
      const s = initialState(config, orders, upgrades);
      const bot = new Rng(c.seed);
      const fixed = new FixedStep();
      const actions: unknown[] = [];
      const snaps = [snapshot(s, 0)];
      const events: unknown[] = [];
      let cooldown = c.reaction;
      let step = 0;
      let seen = 0;
      while (s.status === "playing" && s.time < c.maxSeconds) {
        fixed.advance(fixed.dt, (dt) => {
          step++;
          stepDay(s, dt);
          cooldown -= dt;
          if (cooldown <= 0 && s.status === "playing") {
            const a = sensiblePolicy(s, bot);
            if (a) {
              apply(s, a);
              actions.push(a.kind === "merge" ? { step, kind: "merge", from: a.from, to: a.to } : { step, kind: "deliver", slot: (a as { slot: number }).slot });
              cooldown = c.reaction;
            }
          }
          while (seen < s.events.length) events.push({ step, ...s.events[seen++]! });
          if (step % SNAPSHOT_EVERY === 0) snaps.push(snapshot(s, step));
        });
      }
      snaps.push(snapshot(s, step));
      write(`day-mode-${c.name}.json`, {
        name: c.name,
        spec: c.spec,
        upgrades,
        steps: step,
        actions,
        events,
        snapshots: snaps,
        final: { status: s.status, lossReason: s.lossReason, coins: s.coins, shipsDone: s.shipsDone, time: s.time },
      });
      expect(events.length).toBeGreaterThan(0);
    });
  }
});
