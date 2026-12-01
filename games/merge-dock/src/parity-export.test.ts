import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { FixedStep, Rng, hashSeed } from "@bg/core";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { sensiblePolicy, type Action } from "./sim/bots";
import { SLOT_COUNT, daySeed, deliver, generateOrders, initialState, merge, stepDay, type DayState } from "./sim/dock";

/**
 * Golden files for the Unity port (#310, docs/unity-port-merge-dock.md section 4). The C# sim replays these
 * and must match exactly. Writes only when PARITY_OUT is set to an output folder, so a normal test run
 * writes nothing:
 *
 *   PARITY_OUT=C:/path/to/android-games/merge-dock/Assets/Tests/Golden npx vitest run games/merge-dock/src/parity-export.test.ts
 *
 * Contents: `rng.json` (first outputs of Rng and hashSeed), `orders.json` (generated orders per day) and
 * `day-<n>-seed-<s>.json` (a scripted run of the sensible bot: every action with the step it was applied on,
 * the event log, and snapshots).
 */
const OUT = process.env.PARITY_OUT;
const REACTIONS = [1.0, 1.4];
const SEEDS = [1, 2, 3, 4];
const SNAPSHOT_EVERY = 300;

function write(name: string, data: unknown): void {
  const file = resolve(OUT!, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data)}\n`);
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
    shipNeeds: s.ship ? [...s.ship.needs] : null,
    arrivalTimer: s.arrivalTimer,
    shipTimer: s.shipTimer,
  };
}

function apply(s: DayState, a: Action): void {
  if (a.kind === "merge") merge(s, a.from, a.to);
  else if (a.kind === "deliver") deliver(s, a.slot);
}

describe.skipIf(!OUT)("Unity parity export", () => {
  it("writes the RNG and order goldens", () => {
    const seeds = [0, 1, 42, 123456789, 4294967295];
    write("rng.json", {
      rng: seeds.map((seed) => {
        const r = new Rng(seed);
        return { seed, next: Array.from({ length: 2000 }, () => r.next()) };
      }),
      ints: seeds.map((seed) => {
        const r = new Rng(seed);
        return { seed, values: Array.from({ length: 500 }, () => r.int(1, 12)) };
      }),
      hashSeed: ["merge-dock:d01", "merge-dock:d10", "", "abc"].map((text) => ({ text, value: hashSeed(text) })),
    });
    write(
      "orders.json",
      DAYS.map((day) => ({ id: day.id, seed: daySeed(day), orders: generateOrders(day) })),
    );
    expect(DAYS.length).toBe(10);
  });

  for (const day of DAYS) {
    for (const reaction of REACTIONS) {
      for (const seed of SEEDS) {
        it(`${day.id} reaction ${reaction} seed ${seed}`, () => {
          const s = initialState(day);
          const bot = new Rng(seed);
          const fixed = new FixedStep();
          const actions: { step: number; kind: string; from?: number; to?: number; slot?: number }[] = [];
          const snaps = [snapshot(s, 0)];
          let cooldown = reaction;
          let step = 0;
          let eventsSeen = 0;
          const events: unknown[] = [];
          while (s.status === "playing" && s.time < 900) {
            fixed.advance(fixed.dt, (dt) => {
              step++;
              stepDay(s, dt);
              cooldown -= dt;
              if (cooldown <= 0 && s.status === "playing") {
                const a = sensiblePolicy(s, bot);
                if (a) {
                  apply(s, a);
                  actions.push(a.kind === "merge" ? { step, kind: "merge", from: a.from, to: a.to } : { step, kind: "deliver", slot: (a as { slot: number }).slot });
                  cooldown = reaction;
                }
              }
              while (eventsSeen < s.events.length) events.push({ step, ...s.events[eventsSeen++]! });
              if (step % SNAPSHOT_EVERY === 0) snaps.push(snapshot(s, step));
            });
          }
          snaps.push(snapshot(s, step));
          write(`day-${day.id}-r${reaction}-seed${seed}.json`, {
            day: day.id,
            reaction,
            seed,
            steps: step,
            slotCount: SLOT_COUNT,
            actions,
            events,
            snapshots: snaps,
            final: { status: s.status, lossReason: s.lossReason, coins: s.coins, shipsDone: s.shipsDone, time: s.time },
          });
          expect(["won", "lost"]).toContain(s.status);
        });
      }
    }
  }
});
