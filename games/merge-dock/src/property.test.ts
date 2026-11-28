import { SafeStorage } from "@bg/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { balance, buyUpgrade, UPGRADES, type UpgradeId } from "./upgrades";
import { loadProgress, recordRush, recordWin, type Progress } from "./progress";
import { CODE_COUNT, SLOT_COUNT, canMerge, deliver, initialState, merge, move, stepDay, tierOf, tierUnits, type DayState } from "./sim/dock";
import { NO_UPGRADES, type Upgrades } from "./sim/types";

/**
 * Property tests for Merge Dock (issue #205, fast-check). A failure prints the seed and a shrunk counterexample; replay with
 * FC_SEED=<seed>.
 *
 *  - random play never breaks the dock: slots hold valid crates, blocked slots stay empty, the status only ends once
 *  - merging and moving conserve crate units; only arrivals add units and only deliveries remove them
 *  - coins never go down or NaN within a day; a refused action changes nothing
 *  - the coin economy: balance never negative, upgrades stay within their levels, unlock stays in range
 *  - a corrupt save of any shape loads as a valid Progress
 */
const seed = process.env.FC_SEED ? Number(process.env.FC_SEED) : undefined;

const upgrades = fc.record({ slots: fc.nat(2), tide: fc.nat(3), crane: fc.nat(3), lucky: fc.nat(3) }) as fc.Arbitrary<Upgrades>;
const action = fc.oneof(
  fc.record({ k: fc.constant("merge" as const), a: fc.integer({ min: -2, max: SLOT_COUNT + 2 }), b: fc.integer({ min: -2, max: SLOT_COUNT + 2 }) }),
  fc.record({ k: fc.constant("move" as const), a: fc.integer({ min: -2, max: SLOT_COUNT + 2 }), b: fc.integer({ min: -2, max: SLOT_COUNT + 2 }) }),
  fc.record({ k: fc.constant("deliver" as const), a: fc.integer({ min: -2, max: SLOT_COUNT + 2 }), b: fc.constant(0) }),
  fc.record({ k: fc.constant("wait" as const), a: fc.double({ min: 0, max: 4, noNaN: true }), b: fc.constant(0) }),
);

const units = (s: DayState): number => s.slots.reduce((n, c) => n + (c > 0 ? tierUnits(tierOf(c)) : 0), 0);
const snapshot = (s: DayState): string => JSON.stringify({ slots: s.slots, coins: s.coins, ship: s.ship?.needs, status: s.status, fog: s.fog });

function problem(s: DayState): string | null {
  if (s.slots.length !== SLOT_COUNT) return `${s.slots.length} slots`;
  for (const [i, c] of s.slots.entries()) {
    if (!Number.isInteger(c) || c < 0 || c >= CODE_COUNT) return `slot ${i} holds ${c}`;
    if (c > 0 && s.blocked[i]) return `blocked slot ${i} holds a crate`;
    if (!(s.fog[i]! >= 0)) return `fog ${s.fog[i]}`;
  }
  if (!Number.isFinite(s.coins) || s.coins < 0) return `coins ${s.coins}`;
  if (!Number.isFinite(s.time) || s.time < 0) return `time ${s.time}`;
  if (s.ship) for (const n of s.ship.needs) if (!Number.isInteger(n) || n < 0) return `ship needs ${n}`;
  return null;
}

describe("dock day (property)", () => {
  it("stays valid, conserves crate units and never loses coins under random play", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: DAYS.length - 1 }), upgrades, fc.array(action, { minLength: 1, maxLength: 120 }), (di, up, actions) => {
        const s = initialState(DAYS[di]!, undefined, up);
        expect(problem(s)).toBeNull();
        let ended = false;
        for (const a of actions) {
          const before = snapshot(s);
          const u0 = units(s);
          const coins0 = s.coins;
          let did = false;
          if (a.k === "merge") {
            const legal = canMerge(s, a.a, a.b);
            did = merge(s, a.a, a.b);
            expect(did, "merge result disagrees with canMerge").toBe(legal);
            if (did) expect(units(s), "merge changed total units").toBe(u0);
          } else if (a.k === "move") {
            did = move(s, a.a, a.b);
            if (did) expect(units(s), "move changed total units").toBe(u0);
          } else if (a.k === "deliver") {
            did = deliver(s, a.a);
            if (did) expect(units(s)).toBeLessThan(u0);
          } else {
            const t = s.time;
            // Advance in small fixed steps, as the game does.
            for (let left = a.a; left > 0; left -= 0.05) stepDay(s, Math.min(0.05, left));
            expect(s.time).toBeGreaterThanOrEqual(t);
          }
          if (!did && a.k !== "wait") expect(snapshot(s), `a refused ${a.k} changed the state`).toBe(before);
          expect(problem(s)).toBeNull();
          expect(s.coins, "coins went down").toBeGreaterThanOrEqual(coins0);
          if (ended) expect(s.status, "a finished day came back to life").not.toBe("playing");
          if (s.status !== "playing") ended = true;
        }
      }),
      { numRuns: 300, seed },
    );
  });

  it("a finished day ignores every action", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: DAYS.length - 1 }), (di) => {
        const s = initialState(DAYS[di]!);
        // A day with nobody tidying it always ends: crates arrive until the dock is full or a ship is missed.
        for (let i = 0; i < 60 * 60 * 20 && s.status === "playing"; i++) stepDay(s, 1 / 20);
        expect(s.status).not.toBe("playing");
        const snap = snapshot(s);
        for (let a = 0; a < SLOT_COUNT; a++) {
          expect(deliver(s, a)).toBe(false);
          for (let b = 0; b < SLOT_COUNT; b++) expect(merge(s, a, b) || move(s, a, b)).toBe(false);
        }
        stepDay(s, 1);
        expect(snapshot(s)).toBe(snap);
      }),
      { numRuns: DAYS.length, seed },
    );
  });
});

const emptyProgress = (): Progress => ({
  unlocked: 0,
  coins: 0,
  spent: 0,
  bestRush: {},
  rushOn: false,
  dailyDone: {},
  dailyStreak: 0,
  dailyLast: "",
  upgrades: { ...NO_UPGRADES },
  bestCoins: {},
  plays: {},
  losses: {},
  bestShift: 0,
});

describe("coin economy (property)", () => {
  const ids = UPGRADES.map((u) => u.id) as UpgradeId[];
  const step = fc.oneof(
    fc.record({ k: fc.constant("win" as const), day: fc.nat(DAYS.length - 1), coins: fc.integer({ min: 0, max: 5000 }) }),
    fc.record({ k: fc.constant("rush" as const), day: fc.nat(DAYS.length - 1), coins: fc.integer({ min: 0, max: 5000 }) }),
    fc.record({ k: fc.constant("buy" as const), id: fc.constantFrom(...ids) }),
  );

  it("never has a negative or NaN balance, or an upgrade past its last level", () => {
    fc.assert(
      fc.property(fc.array(step, { minLength: 1, maxLength: 80 }), (steps) => {
        const p = emptyProgress();
        for (const st of steps) {
          const bal = balance(p);
          if (st.k === "win") recordWin(p, DAYS[st.day]!.id, st.day, DAYS.length, st.coins);
          else if (st.k === "rush") recordRush(p, DAYS[st.day]!.id, st.coins);
          else {
            const bought = buyUpgrade(p, st.id);
            if (!bought) expect(balance(p), "a refused purchase spent coins").toBe(bal);
          }
          expect(Number.isFinite(p.coins) && Number.isFinite(p.spent)).toBe(true);
          expect(balance(p), "balance went negative").toBeGreaterThanOrEqual(0);
          expect(p.spent).toBeLessThanOrEqual(p.coins);
          expect(p.unlocked).toBeGreaterThanOrEqual(0);
          expect(p.unlocked).toBeLessThan(DAYS.length);
          for (const u of UPGRADES) expect(p.upgrades[u.id]).toBeLessThanOrEqual(u.levels.length);
        }
      }),
      { numRuns: 300, seed },
    );
  });

  it("loads any stored value as a valid Progress (corrupt, old or hostile saves)", () => {
    fc.assert(
      fc.property(fc.anything({ maxDepth: 3 }), (value) => {
        const store = new Map<string, string>([["merge-dock:progress-v1", JSON.stringify(value) ?? "null"]]);
        const storage = new SafeStorage("merge-dock", { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) });
        const p = loadProgress(storage);
        for (const n of [p.unlocked, p.coins, p.spent, p.dailyStreak]) expect(Number.isFinite(n), `bad number ${n}`).toBe(true);
        expect(p.unlocked).toBeGreaterThanOrEqual(0);
        expect(p.coins).toBeGreaterThanOrEqual(0);
        expect(balance(p), "balance negative from a corrupt save").toBeGreaterThanOrEqual(0);
        for (const u of UPGRADES) {
          expect(Number.isInteger(p.upgrades[u.id])).toBe(true);
          expect(p.upgrades[u.id]).toBeGreaterThanOrEqual(0);
          expect(p.upgrades[u.id]).toBeLessThanOrEqual(u.levels.length);
        }
        expect(typeof p.bestCoins).toBe("object");
      }),
      { numRuns: 500, seed },
    );
  });
});
