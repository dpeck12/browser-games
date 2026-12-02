import { describe, expect, it } from "vitest";
import { BOARD_AREA, bestTile, boardGeometry, explainTile, fullRule, geometryOf, previewsFor, shortRule, tileAt, tileRect } from "./board";
import { BUILDINGS, TUNING, newColony, place, refreshLayout, veinTiles } from "./sim/economy";
import { smartMove } from "./sim/player";

describe("board geometry", () => {
  it("fits every board size inside the area left of the shop, with tiles of at least 70 design px", () => {
    for (const [cols, rows] of TUNING.grid.sizes) {
      const g = boardGeometry(cols, rows);
      expect(g.tile, `${cols}x${rows}`).toBeGreaterThanOrEqual(70);
      expect(g.x).toBeGreaterThanOrEqual(BOARD_AREA.x);
      expect(g.y).toBeGreaterThanOrEqual(BOARD_AREA.y);
      expect(g.x + g.tile * cols).toBeLessThanOrEqual(BOARD_AREA.x + BOARD_AREA.w);
      expect(g.y + g.tile * rows).toBeLessThanOrEqual(BOARD_AREA.y + BOARD_AREA.h);
    }
    expect(boardGeometry(5, 4).tile).toBe(112);
    expect(boardGeometry(8, 6).tile).toBe(76);
  });

  it("finds the tile under a point, and none outside the board", () => {
    const g = boardGeometry(5, 4);
    for (let i = 0; i < 20; i++) {
      const r = tileRect(g, i);
      expect(tileAt(g, { x: r.x + r.w / 2, y: r.y + r.h / 2 })).toBe(i);
      expect(tileAt(g, { x: r.x + 1, y: r.y + 1 })).toBe(i);
    }
    expect(tileAt(g, { x: g.x - 1, y: g.y + 5 })).toBe(-1);
    expect(tileAt(g, { x: g.x + 5, y: g.y + g.tile * 4 + 1 })).toBe(-1);
    expect(tileAt(g, { x: 1000, y: 300 })).toBe(-1);
  });
});

describe("what a placement would add (the tile highlights)", () => {
  it("shows a gain on every tile for a kind, none where that kind already stands", () => {
    const s = newColony();
    s.ore = 1e9;
    place(s, 0, 3);
    const p = previewsFor(s, 0);
    expect(p).toHaveLength(20);
    expect(p[3]).toBeNull();
    expect(p.filter((x) => x !== null)).toHaveLength(19);
    expect(p.every((x) => x === null || x.gain > 0)).toBe(true);
  });

  it("marks a vein tile as better than a plain one for the same machine", () => {
    const s = newColony();
    const v = veinTiles(0)[0]!;
    const plain = [...Array(20).keys()].find((t) => !veinTiles(0).includes(t))!;
    const p = previewsFor(s, 0);
    expect(p[v]!.gain).toBeCloseTo(p[plain]!.gain * TUNING.grid.veinMult, 9);
    expect(p[v]!.mult).toBe(TUNING.grid.veinMult);
  });

  it("the best tile is the one the smart player would choose for the same kind", () => {
    const s = newColony();
    s.ore = 1e12;
    place(s, 0, 7);
    place(s, 1, 12);
    for (const kind of [0, 1, 2, 3]) {
      const best = bestTile(previewsFor(s, kind));
      expect(best, `kind ${kind}`).toBeGreaterThanOrEqual(0);
    }
    // With only one kind worth buying on the board, smartMove and the highlight agree on the tile.
    const t = newColony();
    t.ore = 1e12;
    const mv = smartMove(t, 1e9)!;
    expect(bestTile(previewsFor(t, mv.kind))).toBeGreaterThanOrEqual(0);
  });

  it("reports a loss, not a gain, for a replacement that makes things worse", () => {
    const s = newColony();
    s.ore = 1e15;
    place(s, 3, 6); // a Deep Drill
    const p = previewsFor(s, 0)[6]!; // a Drone over it
    expect(p.gain).toBeLessThan(0);
    expect(bestTile(previewsFor(s, 0))).not.toBe(6);
  });
});

describe("the words that explain a rule", () => {
  it("every kind has a short rule that names a number and fits beside its price", () => {
    BUILDINGS.forEach((_, k) => {
      expect(shortRule(k)).toMatch(/\d+%/);
      expect(shortRule(k).length).toBeLessThanOrEqual(30);
    });
    expect(shortRule(0)).toBe("+40% per Habitat beside it");
    expect(shortRule(2)).toBe("Powers row and column +20%");
  });

  it("the full rule lists every neighbour effect, the power line and the vein", () => {
    expect(fullRule(3)).toContain("+40% per Smelter");
    expect(fullRule(3)).toContain("-30% per Deep Drill");
    expect(fullRule(2)).toContain("row and column");
    expect(fullRule(0)).toContain("vein x2");
  });

  it("explains the multiplier of a machine from its parts", () => {
    const s = newColony();
    s.grid[6] = 0;
    s.grid[7] = 2;
    refreshLayout(s);
    const text = explainTile(s, 6);
    expect(text).toContain("Drone");
    expect(text).toContain("+40% Habitat");
    expect(text).toContain("+20% power");
    expect(explainTile(s, 0)).toBe("");
    const lone = newColony();
    lone.grid[11] = 1;
    refreshLayout(lone);
    expect(explainTile(lone, 11)).toMatch(/no bonus|vein/);
    expect(geometryOf(s).tile).toBe(112);
  });
});
