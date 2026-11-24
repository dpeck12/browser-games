import type { MapDef, Owner, TownDef } from "./world";

/**
 * Maps are mirror-symmetric so neither side has an advantage: each map lists
 * the left half (x < 640) and the centre line; the right half is mirrored.
 * Town 0 is the player's start, its mirror the rival's.
 */
interface Half {
  id: string;
  name: string;
  /** Left-side towns (mirrored to the right). First one is the player's start. */
  left: Array<[x: number, y: number, size: 1 | 2 | 3, troops: number]>;
  /** Towns on the centre line (x = 640), neutral. */
  centre: Array<[y: number, size: 1 | 2 | 3, troops: number]>;
  /** Bridges using names: "L0" left town 0, "R0" its mirror, "C0" centre town 0. */
  bridges: Array<[string, string]>;
}

function build(h: Half): MapDef {
  const towns: TownDef[] = [];
  const index = new Map<string, number>();
  h.left.forEach(([x, y, size, troops], i) => {
    const owner: Owner = i === 0 ? 0 : -1;
    index.set(`L${i}`, towns.length);
    towns.push({ x, y, size, troops: i === 0 ? 10 : troops, owner });
  });
  h.left.forEach(([x, y, size, troops], i) => {
    const owner: Owner = i === 0 ? 1 : -1;
    index.set(`R${i}`, towns.length);
    towns.push({ x: 1280 - x, y, size, troops: i === 0 ? 10 : troops, owner });
  });
  h.centre.forEach(([y, size, troops], i) => {
    index.set(`C${i}`, towns.length);
    towns.push({ x: 640, y, size, troops, owner: -1 });
  });
  const bridges: Array<[number, number]> = [];
  const add = (a: string, b: string) => {
    const ia = index.get(a);
    const ib = index.get(b);
    if (ia === undefined || ib === undefined) throw new Error(`${h.id}: bad bridge ${a}-${b}`);
    bridges.push([ia, ib]);
  };
  for (const [a, b] of h.bridges) {
    add(a, b);
    // Mirror left-side bridges (centre towns mirror to themselves).
    const m = (s: string) => (s[0] === "L" ? `R${s.slice(1)}` : s);
    if (a[0] === "L" || b[0] === "L") {
      const ma = m(a);
      const mb = m(b);
      if (!(ma === a && mb === b)) add(ma, mb);
    }
  }
  return { id: h.id, name: h.name, towns, bridges };
}

export const MAPS: MapDef[] = [
  build({
    id: "m1",
    name: "Two Shores",
    left: [[220, 400, 2, 0], [430, 300, 1, 6]],
    centre: [[420, 2, 12]],
    bridges: [["L0", "L1"], ["L1", "C0"], ["L0", "C0"]],
  }),
  build({
    id: "m2",
    name: "Stepping Stones",
    left: [[160, 400, 2, 0], [330, 260, 1, 5], [330, 540, 1, 5], [500, 400, 1, 8]],
    centre: [[400, 2, 15]],
    bridges: [["L0", "L1"], ["L0", "L2"], ["L1", "L3"], ["L2", "L3"], ["L3", "C0"]],
  }),
  build({
    id: "m3",
    name: "The Fork",
    left: [[170, 400, 2, 0], [380, 230, 2, 10], [380, 570, 1, 6]],
    centre: [[230, 3, 20], [570, 1, 8]],
    bridges: [["L0", "L1"], ["L0", "L2"], ["L1", "C0"], ["L2", "C1"], ["L1", "L2"]],
  }),
  build({
    id: "m4",
    name: "Crown Isle",
    left: [[150, 400, 2, 0], [340, 250, 1, 6], [340, 550, 1, 6]],
    centre: [[400, 3, 30], [170, 1, 10], [630, 1, 10]],
    bridges: [["L0", "L1"], ["L0", "L2"], ["L1", "C0"], ["L2", "C0"], ["L1", "C1"], ["L2", "C2"]],
  }),
  build({
    id: "m5",
    name: "Ring of Reefs",
    left: [[160, 400, 2, 0], [280, 200, 1, 7], [280, 600, 1, 7], [470, 160, 2, 12], [470, 640, 2, 12]],
    centre: [[400, 2, 18]],
    bridges: [["L0", "L1"], ["L0", "L2"], ["L1", "L3"], ["L2", "L4"], ["L3", "R3"], ["L4", "R4"], ["L0", "C0"]],
  }),
  build({
    id: "m6",
    name: "Long Causeway",
    left: [[120, 400, 2, 0], [260, 400, 1, 6], [400, 400, 1, 8], [520, 250, 2, 12], [520, 550, 2, 12]],
    centre: [[400, 3, 25]],
    bridges: [["L0", "L1"], ["L1", "L2"], ["L2", "C0"], ["L2", "L3"], ["L2", "L4"], ["L3", "C0"], ["L4", "C0"]],
  }),
  build({
    id: "m7",
    name: "Archipelago",
    left: [[140, 300, 2, 0], [140, 560, 1, 6], [330, 200, 1, 8], [330, 430, 2, 12], [500, 600, 1, 9], [500, 300, 1, 9]],
    centre: [[150, 2, 16], [460, 3, 26]],
    bridges: [
      ["L0", "L1"], ["L0", "L2"], ["L0", "L3"], ["L1", "L4"], ["L3", "L4"], ["L3", "L5"], ["L2", "C0"], ["L5", "C1"], ["L4", "C1"],
    ],
  }),
  build({
    id: "m8",
    name: "The Maelstrom",
    left: [[130, 400, 3, 0], [290, 210, 1, 9], [290, 590, 1, 9], [450, 300, 2, 14], [450, 500, 2, 14]],
    centre: [[130, 2, 20], [400, 3, 35], [670, 2, 20]],
    bridges: [
      ["L0", "L1"], ["L0", "L2"], ["L1", "L3"], ["L2", "L4"], ["L3", "L4"], ["L1", "C0"], ["L2", "C2"], ["L3", "C1"], ["L4", "C1"],
    ],
  }),
];
