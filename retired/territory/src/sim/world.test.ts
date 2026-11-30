import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { RIVALS, RivalController } from "./ai";
import { MAPS } from "./maps";
import { RULES, World, type MapDef } from "./world";

const DT = 1 / 30;

const tiny: MapDef = {
  id: "t",
  name: "t",
  towns: [
    { x: 100, y: 100, owner: 0, troops: 20, size: 1 },
    { x: 400, y: 100, owner: -1, troops: 5, size: 1 },
    { x: 700, y: 100, owner: 1, troops: 10, size: 1 },
  ],
  bridges: [
    [0, 1],
    [1, 2],
  ],
};

function duel(mapIndex: number, a: number, b: number, seed: number): World {
  const w = new World(MAPS[mapIndex]!);
  const rng = new Rng(seed);
  const p = new RivalController(RIVALS[a]!, 0, rng.fork());
  const q = new RivalController(RIVALS[b]!, 1, rng.fork());
  while (w.winner === null) {
    p.update(w, DT);
    q.update(w, DT);
    w.step(DT);
  }
  return w;
}

describe("rules", () => {
  it("owned towns grow, neutral towns don't", () => {
    const w = new World(tiny);
    for (let i = 0; i < 30 * 4; i++) w.step(DT);
    expect(w.towns[0]!.troops).toBeGreaterThan(20);
    expect(w.towns[1]!.troops).toBe(5);
  });

  it("growth stops at the town's cap", () => {
    const w = new World(tiny);
    for (let i = 0; i < 30 * 200; i++) w.step(DT);
    expect(w.towns[2]!.troops).toBeLessThanOrEqual(RULES.capPerSize);
  });

  it("only sends along bridges from your own towns", () => {
    const w = new World(tiny);
    expect(w.send(0, 0, 2, 0.5)).toBe(false);
    expect(w.send(0, 2, 1, 0.5)).toBe(false);
    expect(w.send(0, 0, 1, 0.5)).toBe(true);
    expect(w.towns[0]!.troops).toBe(10);
  });

  it("captures a town when the attackers outnumber the defenders", () => {
    const w = new World(tiny);
    w.send(0, 0, 1, 0.5);
    for (let i = 0; i < 30 * 5; i++) w.step(DT);
    expect(w.towns[1]!.owner).toBe(0);
    expect(w.towns[1]!.troops).toBeGreaterThanOrEqual(5);
  });

  it("taking every enemy town wins", () => {
    const w = new World(tiny);
    w.towns[2]!.troops = 0;
    w.towns[1]!.owner = 0;
    w.towns[1]!.troops = 30;
    w.send(0, 1, 2, 1);
    for (let i = 0; i < 30 * 5 && w.winner === null; i++) w.step(DT);
    expect(w.winner).toBe(0);
  });
});

describe("maps", () => {
  it("has 8 maps where every bridge joins real towns", () => {
    expect(MAPS).toHaveLength(8);
    for (const m of MAPS) for (const [a, b] of m.bridges) expect(m.towns[a] && m.towns[b], m.id).toBeTruthy();
  });

  it.each(MAPS.map((m, i) => [i, m.name] as const))("map %i (%s) is winnable against the easy rival", (i) => {
    // Winnable = some reference strategy (hard or medium rival) beats the easy rival.
    const wins = [1, 2, 3].filter((s) => duel(i, 2, 0, s).winner === 0 || duel(i, 1, 0, s).winner === 0).length;
    expect(wins).toBeGreaterThanOrEqual(2);
  });

  it("is deterministic", () => {
    const a = duel(3, 1, 1, 9);
    const b = duel(3, 1, 1, 9);
    expect([a.time, a.winner, a.strength(0)]).toEqual([b.time, b.winner, b.strength(0)]);
  });
});

describe("rivals", () => {
  it("harder rivals beat easier ones", () => {
    let hardVsEasy = 0;
    let medVsEasy = 0;
    let hardVsMed = 0;
    const games = MAPS.length * 2;
    MAPS.forEach((_, i) => {
      for (const s of [1, 2]) {
        // Alternate sides so map symmetry can't hide a bias.
        const flip = s === 2;
        const win = (a: number, b: number) => {
          const w = flip ? duel(i, b, a, s) : duel(i, a, b, s);
          return (flip ? w.winner === 1 : w.winner === 0) ? 1 : 0;
        };
        hardVsEasy += win(2, 0);
        medVsEasy += win(1, 0);
        hardVsMed += win(2, 1);
      }
    });
    console.log("win rates", { hardVsEasy: hardVsEasy / games, medVsEasy: medVsEasy / games, hardVsMed: hardVsMed / games });
    expect(hardVsEasy / games).toBeGreaterThanOrEqual(0.7);
    expect(medVsEasy / games).toBeGreaterThanOrEqual(0.6);
    expect(hardVsMed / games).toBeGreaterThanOrEqual(0.5);
  });
});
