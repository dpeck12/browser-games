import { materialOf, mix, type GameTheme } from "@bg/core";
import type { Graphics } from "pixi.js";
import { DECOR } from "./sim/rewards";
import { buildingFrame, type Cell } from "./village";

/**
 * The village decorations (design doc 2.3): six small paper props that a cleared level can drop, each standing on one
 * building. Drawn over the building in the village panel and on the end panel. Units are the building's paper units
 * (ground at 0, 140 wide), blown up by PROP_SCALE so a prop reads at phone size.
 */
const PROP_SCALE = 1.6;

export function drawDecor(g: Graphics, theme: GameTheme, r: Cell, labelH: number, id: string): void {
  const T = theme.colors;
  const { cx, ground, k } = buildingFrame(r, labelH);
  const s = k * PROP_SCALE;
  const gold = materialOf(theme, "gold");
  const snow = mix(T.bg, T.onPrimary, 0.85);
  // Paper units to screen, around an anchor (ax, ay) in the building's units.
  const at = (ax: number, ay: number) => (u: number, v: number): [number, number] => [cx + ax * k + u * s, ground - ay * k - v * s];
  const pts = (p: (u: number, v: number) => [number, number], list: number[][]): number[] => list.flatMap(([u, v]) => p(u!, v!));
  switch (id) {
    case "d1": {
      // A cat sitting on the bakery roof, tail curled.
      const p = at(-20, 60);
      const [bx, by] = p(0, 0);
      g.ellipse(bx, by, 7 * s, 4.5 * s).fill(T.ink);
      const [hx, hy] = p(7, 5);
      g.circle(hx, hy, 3.8 * s).fill(T.ink);
      g.poly(pts(p, [[4.6, 8], [5.4, 12], [7.4, 8.6]])).fill(T.ink);
      g.poly(pts(p, [[8.2, 8.6], [10, 12], [10.6, 8]])).fill(T.ink);
      const [t0x, t0y] = p(-7, 1);
      const [t1x, t1y] = p(-12, 8);
      g.moveTo(t0x, t0y).quadraticCurveTo(t1x, t0y, t1x, t1y).stroke({ color: T.ink, width: 2.2 * s, cap: "round" });
      g.circle(...p(6, 5.6), 0.8 * s).fill(gold);
      g.circle(...p(9, 5.6), 0.8 * s).fill(gold);
      break;
    }
    case "d2": {
      // A bird on the well roof.
      const p = at(0, 82);
      g.ellipse(...p(0, 3.5), 6 * s, 4 * s).fill(T.accent);
      g.circle(...p(5, 7.5), 3 * s).fill(T.accent);
      g.poly(pts(p, [[7.6, 7.8], [11, 7], [7.6, 6.2]])).fill(gold);
      g.poly(pts(p, [[-5, 4], [-12, 7], [-5.5, 1.6]])).fill(T.ink);
      g.circle(...p(5.8, 8.2), 0.8 * s).fill(T.ink);
      break;
    }
    case "d3": {
      // A flag on the inn roof.
      const p = at(0, 88);
      const [x0, y0] = p(0, 0);
      const [x1, y1] = p(0, 20);
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: T.ink, width: 1.8 * s });
      g.poly(pts(p, [[0, 20], [15, 16], [0, 11]])).fill(T.accent);
      g.poly(pts(p, [[0, 16], [8, 14.4], [0, 12.4]])).fill(gold);
      break;
    }
    case "d4": {
      // A lantern hung beside the chapel door, with a soft glow.
      const p = at(15, 27);
      const [x0, y0] = p(0, 0);
      const [x1, y1] = p(0, 7);
      g.circle(...p(0, -4), 11 * s).fill({ color: gold, alpha: 0.28 });
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: T.ink, width: 1.6 * s });
      g.roundRect(...p(-3.4, -1), 6.8 * s, 9 * s, 1.6 * s).fill(gold);
      g.roundRect(...p(-3.4, 1), 6.8 * s, 2 * s, 0.6 * s).fill(T.onPrimary);
      g.roundRect(...p(-4.4, 0.4), 8.8 * s, 1.8 * s, 0.6 * s).fill(T.ink);
      break;
    }
    case "d5": {
      // A snowman beside the smithy.
      const p = at(52, 0);
      g.circle(...p(0, 7), 8 * s).fill(snow);
      g.circle(...p(0, 19), 6 * s).fill(snow);
      g.circle(...p(0, 28), 4.6 * s).fill(snow);
      g.circle(...p(-1.6, 29), 0.7 * s).fill(T.ink);
      g.circle(...p(1.6, 29), 0.7 * s).fill(T.ink);
      g.poly(pts(p, [[0, 27.6], [6.4, 27], [0, 26.2]])).fill(gold);
      g.rect(...p(-4, 33.6), 8 * s, 1.8 * s).fill(T.ink);
      break;
    }
    case "d6": {
      // Bunting across the market stall.
      const p = at(0, 52);
      const flags = 7;
      const [a0x, a0y] = p(-40, 0);
      const [a1x, a1y] = p(40, 0);
      g.moveTo(a0x, a0y).quadraticCurveTo((a0x + a1x) / 2, a0y + 14 * s, a1x, a1y).stroke({ color: T.ink, width: 1.4 * s });
      const colours = [T.accent, gold, T.primary];
      for (let i = 0; i < flags; i++) {
        const t = (i + 0.5) / flags;
        const u = -40 + 80 * t;
        const v = -7 * Math.sin(Math.PI * t);
        g.poly(pts(p, [[u - 4, v], [u + 4, v], [u, v - 8]])).fill(colours[i % colours.length]!);
      }
      break;
    }
    default:
      break;
  }
}

/** Decoration ids on building `b`. */
export const decorOn = (b: number): string[] => DECOR.filter((d) => d.building === b).map((d) => d.id);
