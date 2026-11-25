import { describe, expect, it } from "vitest";
import { BLUE, RED, applyMove, initialBoard, isLegal, legalMoves, reflect, trace } from "./board";
import { parseLevel } from "./parse";
import { solve } from "./solver";

const lv = (map: string) => parseLevel({ id: "t", name: "t", par: 0, map });

describe("reflect", () => {
  it("turns beams off / and \\", () => {
    expect(reflect(0, 0)).toBe(3); // east hits / -> north
    expect(reflect(0, 1)).toBe(2); // south hits / -> west
    expect(reflect(1, 0)).toBe(1); // east hits \ -> south
    expect(reflect(1, 3)).toBe(2); // north hits \ -> west
  });
});

describe("parseLevel", () => {
  it("reads sources, lanterns, walls and pieces", () => {
    const l = lv(String.raw`
      R> #  \!
      Lm s/+ /`);
    expect(l.width).toBe(3);
    expect(l.sources).toEqual([{ x: 0, y: 0, dir: 0, color: RED }]);
    expect(l.lanterns).toEqual([{ x: 0, y: 1, color: RED | BLUE }]);
    expect(l.walls[1]).toBe(true);
    expect(l.pieces.map((p) => [p.kind, p.mobility, p.rot])).toEqual([
      ["mirror", "fixed", 1],
      ["splitter", "loose", 0],
      ["mirror", "rotate", 0],
    ]);
  });

  it("rejects ragged rows and unknown tokens", () => {
    expect(() => lv("R> .\nLr")).toThrow();
    expect(() => lv("R> ?? Lr")).toThrow();
  });
});

describe("trace", () => {
  it("lights a lantern straight ahead and stops there", () => {
    const l = lv("R> . Lr .");
    const t = trace(l, initialBoard(l));
    expect(t.solved).toBe(true);
    // Source centre (1) to lantern centre (5): two segments, nothing beyond.
    expect(t.segments).toHaveLength(2);
    expect(Math.max(...t.segments.map((s) => s.x2))).toBe(5);
  });

  it("stops at walls and the grid edge", () => {
    const l = lv("R> . # Lr");
    const t = trace(l, initialBoard(l));
    expect(t.received).toEqual([0]);
    expect(Math.max(...t.segments.map((s) => s.x2))).toBe(4); // edge of the wall cell
  });

  it("mixes colours only at lanterns, and extra colour leaves a lantern dark", () => {
    const l = lv(String.raw`
      .  Bv .
      R> Lm .
      .  .  .`);
    expect(trace(l, initialBoard(l)).lit).toEqual([true]);
    const red = lv(String.raw`
      .  Bv .
      R> Lr .`);
    const t = trace(red, initialBoard(red));
    expect(t.received).toEqual([RED | BLUE]);
    expect(t.lit).toEqual([false]);
  });

  it("splitters pass light straight on and turn it", () => {
    const l = lv(String.raw`
      .  Lr .
      R> s/ Lr`);
    expect(trace(l, initialBoard(l)).lit).toEqual([true, true]);
  });

  it("survives beam loops", () => {
    // A beam caught between splitters would loop forever without the seen-set.
    const l = lv(String.raw`
      R> s\ .  \
      .  .  .  .
      .  /  .  /
      .  .  .  Lr`);
    expect(() => trace(l, initialBoard(l))).not.toThrow();
  });
});

describe("moves", () => {
  const l = lv(String.raw`
    R> /! \+ .
    .  #  Lr .`);
  const b = initialBoard(l);

  it("bolted pieces neither turn nor move; loose ones go only to empty floor", () => {
    expect(isLegal(l, b, { kind: "rotate", piece: 0 })).toBe(false);
    expect(isLegal(l, b, { kind: "rotate", piece: 1 })).toBe(true);
    expect(isLegal(l, b, { kind: "move", piece: 1, x: 3, y: 0 })).toBe(true);
    for (const [x, y] of [
      [1, 1], // wall
      [2, 1], // lantern
      [0, 0], // source
      [1, 0], // another piece
      [9, 9], // off the grid
    ])
      expect(isLegal(l, b, { kind: "move", piece: 1, x: x!, y: y! })).toBe(false);
  });

  it("applyMove leaves the old board alone", () => {
    const next = applyMove(b, { kind: "rotate", piece: 1 });
    expect(next[1]!.rot).toBe(0);
    expect(b[1]!.rot).toBe(1);
  });

  it("lists every legal move", () => {
    // Rotate the loose mirror, or move it to one of 3 empty cells.
    expect(legalMoves(l, b)).toHaveLength(4);
  });
});

describe("solve", () => {
  it("finds the minimum and a path that works", () => {
    const l = lv(String.raw`
      R> .  /  .
      .  .  .  .
      Lr .  \  .`);
    const r = solve(l);
    expect(r.minMoves).toBe(2);
    expect(r.path.map((m) => m.piece).sort()).toEqual([0, 1]);
  });

  it("reports impossible levels", () => {
    const r = solve(lv("R> # Lr"));
    expect(r.solvable).toBe(false);
  });

  it("solves from a given board (the hint)", () => {
    const l = lv("R> \\ .\n.  Lr .");
    const turned = applyMove(initialBoard(l), { kind: "rotate", piece: 0 });
    expect(solve(l, turned).minMoves).toBe(1);
  });
});

describe("colour filters", () => {
  it("passes only its own colour through, so a yellow beam turns red behind Fr", () => {
    const l = lv("Y> Fr Lr");
    expect(l.filters).toEqual([{ x: 1, y: 0, color: RED }]);
    expect(trace(l, initialBoard(l)).solved).toBe(true);
    const wrong = lv("Y> Fr Ly");
    expect(trace(wrong, initialBoard(wrong)).solved).toBe(false);
  });

  it("absorbs a beam that has none of its colour", () => {
    const l = lv("B> Fr Lb");
    expect(trace(l, initialBoard(l)).received).toEqual([0]);
  });

  it("is not a free cell for loose pieces", () => {
    const l = lv("R> Fr s/+ Lr");
    expect(legalMoves(l, initialBoard(l)).some((m) => m.kind === "move" && m.x === 1)).toBe(false);
  });
});
