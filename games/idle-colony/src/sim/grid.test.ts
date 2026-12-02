import { describe, expect, it } from "vitest";
import {
  BUILDINGS,
  TUNING,
  advance,
  buildingOutput,
  buyMark,
  canUndo,
  costOf,
  gridDims,
  launch,
  markCost,
  markMax,
  moveCostAt,
  moveMachine,
  newColony,
  place,
  placeCost,
  previewPlace,
  ratePerSecond,
  refreshLayout,
  refundAt,
  sellAt,
  tileRate,
  undo,
  veinTiles,
  type ColonyState,
} from "./economy";
import { plainRun, plainScatter } from "./testkit";

const [DRONE, SMELTER, HABITAT, DRILL] = [0, 1, 2, 3];
const veins = new Set(veinTiles(0));

/** Puts machines on named tiles of a fresh 5 x 4 board (free of charge), and refreshes the layout. */
function board(tiles: Record<number, number>): ColonyState {
  const s = newColony();
  for (const [t, k] of Object.entries(tiles)) s.grid[Number(t)] = k;
  refreshLayout(s);
  return s;
}

/** The multiplier of a tile as the layout rules give it, with the vein doubling taken out. */
const bare = (s: ColonyState, tile: number): number => s.layout.mult[tile]! / (veins.has(tile) ? TUNING.grid.veinMult : 1);

/** First tile `a` whose right neighbour `a + 1` is in the same row, with neither on a vein. */
function plainPair(): number {
  const cols = gridDims(0).cols;
  for (let a = 0; a < 19; a++) if (a % cols < cols - 1 && !veins.has(a) && !veins.has(a + 1)) return a;
  throw new Error("no plain pair");
}

describe("the board", () => {
  it("is 5 x 4 on the first rock and grows with every launch up to 8 x 6", () => {
    expect(gridDims(0)).toEqual({ cols: 5, rows: 4 });
    const tiles = [0, 1, 2, 3, 4, 5, 6, 20].map((l) => gridDims(l).cols * gridDims(l).rows);
    expect(tiles).toEqual([...tiles].sort((a, b) => a - b));
    expect(tiles[0]).toBe(20);
    expect(gridDims(5)).toEqual({ cols: 8, rows: 6 });
    expect(gridDims(40)).toEqual({ cols: 8, rows: 6 });
  });

  it("has a fixed set of vein tiles per rock: a fifth of the tiles, the same every time, different on each rock", () => {
    for (const rock of [0, 1, 2, 3]) {
      const v = veinTiles(rock);
      const { cols, rows } = gridDims(rock);
      expect(v.length).toBe(Math.round(cols * rows * TUNING.grid.veinShare));
      expect(new Set(v).size).toBe(v.length);
      expect(v.every((t) => t >= 0 && t < cols * rows)).toBe(true);
      expect([...v]).toEqual([...veinTiles(rock)]);
    }
    expect([...veinTiles(0)]).not.toEqual([...veinTiles(1)].slice(0, veinTiles(0).length));
    expect(veinTiles(0).length).toBe(4);
  });

  it("starts empty, and a launch clears it onto the next, bigger board", () => {
    const s = board({ 0: DRONE, 7: DRILL });
    s.mined = 1e30;
    expect(launch(s)).toBe(true);
    expect(s.grid.length).toBe(24);
    expect(s.grid.every((k) => k === -1)).toBe(true);
    expect(s.counts).toEqual([0, 0, 0, 0]);
    expect(s.mk).toEqual([0, 0, 0, 0]);
  });
});

describe("where a machine stands decides what it makes", () => {
  it("a lone machine on a plain tile makes its plain rate", () => {
    const tile = [...Array(20).keys()].find((t) => !veins.has(t))!;
    for (const k of [DRONE, SMELTER, HABITAT, DRILL]) {
      const s = board({ [tile]: k });
      expect(s.layout.mult[tile]).toBe(1);
      expect(ratePerSecond(s)).toBeCloseTo(buildingOutput(s, k), 9);
    }
  });

  it("a vein doubles whatever stands on it", () => {
    const vein = veinTiles(0)[0]!;
    const s = board({ [vein]: DRONE });
    expect(s.layout.mult[vein]).toBe(TUNING.grid.veinMult);
    expect(tileRate(s, vein)).toBeCloseTo(buildingOutput(s, DRONE) * 2, 9);
  });

  it("each kind is boosted by one neighbour kind: Drone by Habitat, Smelter by Drone, Drill by Smelter, Habitat by Drill", () => {
    const a = plainPair();
    const want: [number, number][] = [[DRONE, HABITAT], [SMELTER, DRONE], [DRILL, SMELTER], [HABITAT, DRILL]];
    for (const [receiver, source] of want) {
      const s = board({ [a]: receiver, [a + 1]: source });
      const adj = BUILDINGS[receiver]!.adj[source]!;
      expect(adj, `${BUILDINGS[receiver]!.id} beside ${BUILDINGS[source]!.id}`).toBeGreaterThan(0);
      // A Habitat in the pair also powers the other machine along their shared row, so add that when the source is a Habitat.
      expect(bare(s, a)).toBeCloseTo(1 + adj + BUILDINGS[source]!.line, 9);
    }
  });

  it("a neighbour of the wrong kind does nothing", () => {
    const a = plainPair();
    const s = board({ [a]: DRONE, [a + 1]: DRILL });
    expect(bare(s, a)).toBe(1);
  });

  it("only side-by-side counts, not diagonal", () => {
    const cols = gridDims(0).cols;
    // Tile 6 (row 1, col 1) and tile 12 (row 2, col 2) touch only at a corner and share no row or column.
    const s = board({ 6: SMELTER, 12: DRONE });
    expect(bare(s, 6)).toBe(1);
    expect(cols).toBe(5);
  });

  it("two Deep Drills side by side hurt each other, but never below the floor", () => {
    const a = plainPair();
    const s = board({ [a]: DRILL, [a + 1]: DRILL });
    expect(BUILDINGS[DRILL]!.adj[DRILL]!).toBeLessThan(0);
    expect(bare(s, a)).toBeCloseTo(1 + BUILDINGS[DRILL]!.adj[DRILL]!, 9);
    // Surround one drill with four drills: the floor holds.
    const cols = gridDims(0).cols;
    const centre = cols + 1;
    const crowd = board({ [centre]: DRILL, [centre - 1]: DRILL, [centre + 1]: DRILL, [centre - cols]: DRILL, [centre + cols]: DRILL });
    expect(bare(crowd, centre)).toBeCloseTo(TUNING.grid.floor, 9);
  });

  it("a Habitat powers every machine of another kind in its row and column, at any distance, but not its own kind", () => {
    const cols = gridDims(0).cols;
    const row = 2;
    const hab = row * cols + 2;
    const s = board({ [hab]: HABITAT, [row * cols + 4]: DRONE, 2: DRONE, [3 * cols + 4]: DRONE });
    const line = BUILDINGS[HABITAT]!.line;
    expect(bare(s, row * cols + 4)).toBeCloseTo(1 + line, 9); // same row, two tiles away
    expect(bare(s, 2)).toBeCloseTo(1 + line, 9); // same column, two rows up
    expect(bare(s, 3 * cols + 4)).toBe(1); // neither its row nor its column
    const two = board({ [hab]: HABITAT, [row * cols]: HABITAT });
    expect(bare(two, hab)).toBe(1); // Habitats do not power each other
  });

  it("power from two Habitats adds up", () => {
    const cols = gridDims(0).cols;
    const drone = 2 * cols + 2;
    const s = board({ [drone]: DRONE, [2 * cols + 0]: HABITAT, 2: HABITAT });
    expect(bare(s, drone)).toBeCloseTo(1 + 2 * BUILDINGS[HABITAT]!.line, 9);
  });

  it("good placement of the same machines beats bad placement", () => {
    // The same four kinds, off the veins: in a row that chains each to its booster, against spread so that no rule fires.
    const [a, b, c, d] = plainRun(4);
    const chained = board({ [a!]: HABITAT, [b!]: DRONE, [c!]: SMELTER, [d!]: DRILL });
    const [p, q, r, s] = plainScatter(4);
    const scattered = board({ [p!]: HABITAT, [q!]: DRONE, [r!]: SMELTER, [s!]: DRILL });
    expect(ratePerSecond(chained)).toBeGreaterThan(ratePerSecond(scattered) * 1.1);
  });
});

describe("placing, replacing, selling, moving and undoing", () => {
  const rich = (): ColonyState => Object.assign(newColony(), { ore: 1e9 });

  it("places a machine for its price and refuses an unaffordable or same-kind placement", () => {
    const s = newColony();
    expect(place(s, DRONE, 3)).toBe(false);
    s.ore = costOf(s, DRONE) - 1;
    expect(place(s, DRONE, 3)).toBe(false);
    s.ore = costOf(s, DRONE);
    expect(place(s, DRONE, 3)).toBe(true);
    expect(s.grid[3]).toBe(DRONE);
    expect(s.ore).toBe(0);
    s.ore = 1e9;
    expect(place(s, DRONE, 3)).toBe(false); // already a Drone there
    expect(placeCost(s, DRONE, 3)).toBeNull();
    expect(place(s, DRONE, 99)).toBe(false);
    expect(place(s, 9, 3)).toBe(false);
  });

  it("each machine of a kind costs more than the last", () => {
    const s = rich();
    const prices: number[] = [];
    for (let t = 0; t < 4; t++) {
      prices.push(costOf(s, DRONE));
      place(s, DRONE, t);
    }
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(new Set(prices).size).toBe(4);
  });

  it("replacing sells the old machine for its refund, so it costs the difference", () => {
    const s = rich();
    place(s, DRONE, 5);
    const refund = refundAt(s, 5);
    expect(refund).toBeGreaterThan(0);
    const net = placeCost(s, SMELTER, 5)!;
    expect(net).toBe(costOf(s, SMELTER) - refund);
    const ore = s.ore;
    expect(place(s, SMELTER, 5)).toBe(true);
    expect(s.ore).toBe(ore - net);
    expect(s.counts).toEqual([0, 1, 0, 0]);
  });

  it("selling returns half the price of the last machine of the kind, and an empty tile sells for nothing", () => {
    const s = rich();
    place(s, SMELTER, 0);
    place(s, SMELTER, 1);
    const last = Math.ceil(BUILDINGS[SMELTER]!.baseCost * BUILDINGS[SMELTER]!.growth); // price paid for the second
    const ore = s.ore;
    expect(sellAt(s, 1)).toBe(Math.floor(last * TUNING.grid.refund));
    expect(s.ore).toBe(ore + Math.floor(last * TUNING.grid.refund));
    expect(s.grid[1]).toBe(-1);
    expect(s.counts[SMELTER]).toBe(1);
    expect(sellAt(s, 1)).toBe(0);
  });

  it("moving costs a fee, keeps the machine, and needs an empty destination", () => {
    const s = rich();
    place(s, DRONE, 0);
    place(s, DRONE, 1);
    expect(moveMachine(s, 0, 1)).toBe(false); // occupied
    expect(moveMachine(s, 0, 0)).toBe(false);
    expect(moveMachine(s, 9, 10)).toBe(false); // nothing to move
    const fee = moveCostAt(s, 0);
    expect(fee).toBeGreaterThan(0);
    const ore = s.ore;
    expect(moveMachine(s, 0, 7)).toBe(true);
    expect(s.ore).toBe(ore - fee);
    expect([s.grid[0], s.grid[7]]).toEqual([-1, DRONE]);
    s.ore = fee - 1;
    expect(moveMachine(s, 7, 8)).toBe(false);
  });

  it("undo gives back the last action for a few seconds, then the chance is gone", () => {
    const s = rich();
    const ore = s.ore;
    place(s, DRONE, 2);
    expect(canUndo(s)).toBe(true);
    expect(undo(s)).toBe(true);
    expect(s.ore).toBe(ore);
    expect(s.grid[2]).toBe(-1);
    expect(s.counts[DRONE]).toBe(0);
    expect(undo(s)).toBe(false); // only the last action

    place(s, DRONE, 2);
    sellAt(s, 2);
    expect(undo(s)).toBe(true); // undoing a sale puts the machine back and takes the refund again
    expect(s.grid[2]).toBe(DRONE);

    advance(s, TUNING.grid.undoWindow + 1);
    expect(canUndo(s)).toBe(false);
    expect(undo(s)).toBe(false);
  });

  it("undo of a sale needs the refunded ore still to be there", () => {
    const s = rich();
    place(s, DRILL, 4);
    sellAt(s, 4);
    s.ore = 0;
    expect(canUndo(s)).toBe(false);
  });

  it("previewPlace says exactly how much more ore a placement would make", () => {
    const s = rich();
    place(s, DRONE, 6);
    place(s, SMELTER, 7);
    for (const [kind, tile] of [[HABITAT, 8], [DRONE, 2], [DRILL, 7], [SMELTER, 6]] as const) {
      const p = previewPlace(s, kind, tile)!;
      const before = ratePerSecond(s);
      const copy = structuredClone(s);
      place(copy, kind, tile);
      expect(p.gain, `${kind} at ${tile}`).toBeCloseTo(ratePerSecond(copy) - before, 6);
      expect(p.mult).toBeCloseTo(copy.layout.mult[tile]!, 9);
      expect(p.cost).toBe(s.ore - copy.ore);
    }
    expect(previewPlace(s, DRONE, 6)).toBeNull();
  });
});

describe("marks", () => {
  it("cost more each time, make every machine of the kind more, and stop at the top Mark", () => {
    const s = newColony();
    s.ore = 1e30;
    place(s, DRONE, 0);
    place(s, DRONE, 1);
    const base = ratePerSecond(s);
    const c0 = markCost(s, DRONE)!;
    expect(buyMark(s, DRONE)).toBe(true);
    expect(ratePerSecond(s)).toBeCloseTo(base * TUNING.marks.mult, 6);
    expect(markCost(s, DRONE)!).toBeGreaterThan(c0 * 2);
    expect(s.mk[DRONE]).toBe(1);
    while (buyMark(s, DRONE));
    expect(s.mk[DRONE]).toBe(markMax(0));
    expect(markCost(s, DRONE)).toBeNull();
    expect(buyMark(s, DRONE)).toBe(false);
  });

  it("only raise the kind they name, and need the ore", () => {
    const s = newColony();
    s.ore = 1e15;
    place(s, DRONE, 0);
    place(s, SMELTER, 1);
    const smelter = buildingOutput(s, SMELTER);
    buyMark(s, DRONE);
    expect(buildingOutput(s, SMELTER)).toBe(smelter);
    expect(buyMark(newColony(), DRONE)).toBe(false);
  });

  it("go back to Mk1 at a launch, and each launch lifts the top Mark", () => {
    const s = newColony();
    s.ore = 1e15;
    buyMark(s, DRONE);
    s.mined = 1e30;
    launch(s);
    expect(s.mk).toEqual([0, 0, 0, 0]);
    expect(markMax(1)).toBeGreaterThan(markMax(0));
  });
});
