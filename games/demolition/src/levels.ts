import { GROUND_Y, type BlockSpec, type LevelSpec, type Material } from "./sim/world";

/** A column of blocks standing on the ground (or on `baseY`). */
export function tower(x: number, count: number, m: Material = "wood", w = 0.8, h = 0.8, baseY = GROUND_Y): BlockSpec[] {
  return Array.from({ length: count }, (_, i) => ({ x, y: baseY - h / 2 - i * h, w, h, m }));
}

/** A horizontal beam whose bottom sits at `bottomY`. */
function beam(x: number, bottomY: number, w: number, m: Material = "wood", h = 0.4): BlockSpec {
  return { x, y: bottomY - h / 2, w, h, m };
}

/** A wall `cols` wide and `rows` tall of square blocks. */
export function wall(x0: number, cols: number, rows: number, m: Material = "wood", s = 0.8): BlockSpec[] {
  const out: BlockSpec[] = [];
  for (let c = 0; c < cols; c++) out.push(...tower(x0 + c * s, rows, m, s, s));
  return out;
}

export function pyramid(cx: number, base: number, m: Material = "wood", s = 0.8): BlockSpec[] {
  const out: BlockSpec[] = [];
  for (let row = 0; row < base; row++) {
    const n = base - row;
    for (let i = 0; i < n; i++) out.push({ x: cx + (i - (n - 1) / 2) * s, y: GROUND_Y - s / 2 - row * s, w: s, h: s, m });
  }
  return out;
}

export const top = (count: number, h = 0.8) => GROUND_Y - count * h;

/**
 * World 1. New ideas arrive one at a time: a single tower, taller towers,
 * two towers, bridges, heavy brick, mixed materials, walls, unbreakable
 * steel, a cottage on the near side, then combinations.
 * Every level is checked solvable in tests.
 */
export const LEVELS: LevelSpec[] = [
  { id: "d1-01", name: "First topple", blocks: tower(10, 6), target: { x0: 11, x1: 16 }, cottage: { x: 7, w: 1.6, h: 1.2 }, charges: 2, goal: 0.5 },
  { id: "d1-02", name: "Tall order", blocks: tower(10, 9), target: { x0: 11, x1: 17 }, cottage: { x: 6.5, w: 1.6, h: 1.2 }, charges: 2, goal: 0.5 },
  { id: "d1-03", name: "Twins", blocks: [...tower(9.2, 6), ...tower(10.8, 6)], target: { x0: 11.6, x1: 17.5 }, cottage: { x: 6, w: 1.6, h: 1.2 }, charges: 3, goal: 0.45 },
  {
    id: "d1-04",
    name: "Footbridge",
    blocks: [...tower(9, 4), ...tower(12, 4), beam(10.5, top(4), 3.8), ...tower(10.5, 2, "wood", 0.8, 0.8, top(4) - 0.4)],
    target: { x0: 12.8, x1: 18 },
    cottage: { x: 6, w: 1.6, h: 1.2 },
    charges: 2,
    goal: 0.35,
  },
  { id: "d1-05", name: "Brick stack", blocks: tower(10, 6, "brick"), target: { x0: 11, x1: 16 }, cottage: { x: 7, w: 1.6, h: 1.2 }, charges: 2, goal: 0.5 },
  { id: "d1-06", name: "Half and half", blocks: [...tower(10, 3, "brick"), ...tower(10, 5, "wood", 0.8, 0.8, top(3))], target: { x0: 11, x1: 17 }, cottage: { x: 6.5, w: 1.6, h: 1.2 }, charges: 2, goal: 0.4 },
  { id: "d1-07", name: "The wall", blocks: wall(9.2, 3, 5), target: { x0: 11.5, x1: 18 }, cottage: { x: 6, w: 1.6, h: 1.2 }, charges: 3, goal: 0.35 },
  {
    id: "d1-08",
    name: "Steel spine",
    blocks: [...tower(10, 7, "steel", 0.4, 0.8), ...tower(10.6, 7)],
    target: { x0: 11.2, x1: 17 },
    cottage: { x: 6.5, w: 1.6, h: 1.2 },
    charges: 2,
    goal: 0.35,
  },
  { id: "d1-09", name: "Wrong way", blocks: tower(13, 7), target: { x0: 7, x1: 12 }, cottage: { x: 16, w: 1.6, h: 1.2 }, charges: 2, goal: 0.5 },
  { id: "d1-10", name: "Pyramid", blocks: pyramid(10.5, 4), target: { x0: 11.4, x1: 17 }, cottage: { x: 6.5, w: 1.6, h: 1.2 }, charges: 3, goal: 0.2 },
  { id: "d1-11", name: "Skyscraper", blocks: tower(9.5, 12, "wood", 0.7, 0.7), target: { x0: 13, x1: 19 }, cottage: { x: 6, w: 1.6, h: 1.2 }, charges: 2, goal: 0.35 },
  {
    id: "d1-12",
    name: "The keep",
    blocks: [...tower(8.6, 5, "brick"), ...tower(11.4, 5, "brick"), beam(10, top(5), 3.6, "brick"), ...tower(10, 4, "wood", 0.8, 0.8, top(5) - 0.4)],
    target: { x0: 11.9, x1: 18.5 },
    cottage: { x: 5.5, w: 1.6, h: 1.2 },
    charges: 3,
    goal: 0.2,
  },
];
