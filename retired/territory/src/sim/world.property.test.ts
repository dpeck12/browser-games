import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAPS } from "./maps";
import { RULES, World } from "./world";

// Property tests (#205): Isle Rivals' rules under random orders. Each command is a send, then time passes.

interface Cmd {
  owner: 0 | 1;
  from: number;
  to: number;
  fraction: number;
  dt: number;
}

const arbCmd = fc.record({
  owner: fc.constantFrom<0 | 1>(0, 1),
  from: fc.nat(40),
  to: fc.nat(40),
  fraction: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
  dt: fc.double({ min: 0, max: 3, noNaN: true }),
});
const arbCmds = fc.array(arbCmd, { minLength: 1, maxLength: 80 });
const arbMap = fc.integer({ min: 0, max: MAPS.length - 1 });

function total(w: World): number {
  let n = 0;
  for (const t of w.towns) n += t.troops;
  for (const s of w.squads) n += s.troops;
  return n;
}

/** Most troops the rules can ever add per second: every town growing at its own rate. */
function growthCeiling(w: World): number {
  return w.towns.reduce((n, t) => n + RULES.growthPerSize * t.size, 0);
}

function run(w: World, cmds: Cmd[], each: (w: World) => void): void {
  for (const c of cmds) {
    w.send(c.owner, c.from % w.towns.length, c.to % w.towns.length, c.fraction);
    w.step(c.dt);
    each(w);
  }
}

describe("territory properties", () => {
  it("troops are never negative or fractional, owners stay valid, squads stay on their bridge", () => {
    fc.assert(
      fc.property(arbMap, arbCmds, (mi, cmds) => {
        const w = new World(MAPS[mi]!);
        run(w, cmds, (world) => {
          for (const t of world.towns) {
            expect(Number.isInteger(t.troops)).toBe(true);
            expect(t.troops).toBeGreaterThanOrEqual(0);
            expect([-1, 0, 1]).toContain(t.owner);
          }
          for (const s of world.squads) {
            expect(s.troops).toBeGreaterThanOrEqual(1);
            expect(s.t).toBeGreaterThanOrEqual(0);
            expect(s.t).toBeLessThan(1);
            expect(world.connected(s.from, s.to)).toBe(true);
          }
        });
      }),
      { numRuns: 40 },
    );
  });

  it("combat only destroys troops: the total never grows faster than the towns can grow them", () => {
    fc.assert(
      fc.property(arbMap, arbCmds, (mi, cmds) => {
        const w = new World(MAPS[mi]!);
        const rate = growthCeiling(w);
        // Each town may be up to one whole troop ahead of its fractional growth, so allow one per town.
        let budget = total(w) + w.towns.length;
        for (const c of cmds) {
          w.send(c.owner, c.from % w.towns.length, c.to % w.towns.length, c.fraction);
          budget += rate * c.dt;
          w.step(c.dt);
          expect(total(w)).toBeLessThanOrEqual(budget + 1e-6);
        }
      }),
      { numRuns: 40 },
    );
  });

  it("a send is refused unless it is your town, over a bridge, with at least one troop to send", () => {
    fc.assert(
      fc.property(arbMap, fc.constantFrom<0 | 1>(0, 1), fc.nat(40), fc.nat(40), fc.double({ min: -1, max: 2, noNaN: true }), (mi, owner, a, b, fraction) => {
        const w = new World(MAPS[mi]!);
        const from = a % w.towns.length;
        const to = b % w.towns.length;
        const src = w.towns[from]!;
        const before = total(w);
        const expected = src.owner === owner && w.connected(from, to) && Math.floor(src.troops * Math.max(0, Math.min(1, fraction))) >= 1;
        const ok = w.send(owner, from, to, fraction);
        expect(ok).toBe(expected);
        // Sending moves troops onto a bridge; it neither creates nor loses any, and a refusal changes nothing.
        expect(total(w)).toBe(before);
        expect(w.squads.length).toBe(ok ? 1 : 0);
      }),
      { numRuns: 200 },
    );
  });

  it("time never runs backwards, and once there is a winner nothing changes", () => {
    fc.assert(
      fc.property(arbMap, arbCmds, (mi, cmds) => {
        const w = new World(MAPS[mi]!);
        let time = 0;
        let frozen: string | null = null;
        const snap = (world: World) => JSON.stringify([world.towns.map((t) => [t.owner, t.troops]), world.squads]);
        run(w, cmds, (world) => {
          expect(world.time).toBeGreaterThanOrEqual(time);
          time = world.time;
          if (frozen !== null) expect(snap(world)).toBe(frozen);
          else if (world.winner !== null) frozen = snap(world);
        });
      }),
      { numRuns: 40 },
    );
  });

  it("a match always ends by the time limit with a winner, whatever the players do", () => {
    fc.assert(
      fc.property(arbMap, arbCmds, (mi, cmds) => {
        const w = new World(MAPS[mi]!);
        run(w, cmds, () => {});
        for (let i = 0; i < 20 && w.winner === null; i++) w.step(RULES.timeLimitS / 10);
        expect(w.winner).not.toBeNull();
      }),
      { numRuns: 40 },
    );
  });

  it("the same orders always give the same match", () => {
    fc.assert(
      fc.property(arbMap, arbCmds, (mi, cmds) => {
        const a = new World(MAPS[mi]!);
        const b = new World(MAPS[mi]!);
        run(a, cmds, () => {});
        run(b, cmds, () => {});
        expect(JSON.stringify([a.towns, a.squads, a.winner])).toBe(JSON.stringify([b.towns, b.squads, b.winner]));
      }),
      { numRuns: 40 },
    );
  });
});
