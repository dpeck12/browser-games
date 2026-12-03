import { materialOf, mix } from "@bg/core";
import type { Paper } from "./paper";

/**
 * The nine buildings as paper shapes, in the units of paper.ts (140 x 100 box, ground at y 0). Each function draws all four
 * layers; `Paper.paint` keeps a layer grey until its level is cleared. Layer 1 walls, 2 roof, 3 door and trimmings, 4 lit
 * windows (and smoke, forge glow, lamps).
 */
type Drawer = (p: Paper) => void;

const bakery: Drawer = (p) => {
  p.rect(14, 50, 12, 28, p.paint("stone", 2)); // chimney, behind the roof
  p.rect(-34, 0, 68, 44, p.paint("wood", 1));
  p.poly([[-44, 42], [0, 76], [44, 42]], p.paint("brick", 2, 0.1));
  p.snowGable([-44, 42], [0, 76], [44, 42]);
  p.rect(-8, 0, 16, 26, p.paint("wood", 3, 0.4), 3);
  p.ellipse(0, 36, 11, 6, p.paint("gold", 3, -0.2)); // loaf sign above the door
  p.window(-30, 14, 12, 12);
  p.window(18, 14, 12, 12);
  p.smoke(20, 78);
};

const well: Drawer = (p) => {
  p.rect(-22, 0, 44, 24, p.paint("stone", 1), 4);
  p.rect(-22, 8, 44, 2, p.paint("stone", 1, 0.25), 0);
  p.rect(-25, 22, 50, 6, p.paint("stone", 1, -0.15), 3);
  p.ellipse(0, 26, 19, 3.5, p.paint("water", 3, 0.2));
  p.rect(-25, 28, 5, 32, p.paint("wood", 2));
  p.rect(20, 28, 5, 32, p.paint("wood", 2));
  p.poly([[-36, 58], [0, 82], [36, 58]], p.paint("brick", 2, 0.1));
  p.snowGable([-36, 58], [0, 82], [36, 58]);
  p.line(0, 56, 0, 44, 1.6, p.paint("wood", 3, 0.4)); // rope
  p.rect(-8, 32, 16, 13, p.paint("wood", 3, 0.2), 3); // bucket
  p.rect(-8, 40, 16, 2, p.paint("metal", 3), 0);
  p.lamp(27, 46, 4);
};

const inn: Drawer = (p) => {
  p.rect(-54, 0, 108, 50, p.paint("brick", 1));
  p.poly([[-64, 48], [0, 88], [64, 48]], p.paint("wood", 2, 0.35));
  p.snowGable([-64, 48], [0, 88], [64, 48]);
  p.rect(-11, 0, 22, 34, p.paint("wood", 3, 0.4), 10); // big door
  p.circle(5, 15, 2, p.paint("gold", 3));
  p.line(30, 46, 52, 46, 2, p.paint("metal", 3)); // bracket and hanging sign
  p.rect(33, 30, 18, 14, p.paint("gold", 3, -0.1), 3);
  p.window(-44, 20, 17, 17);
  p.window(28, 6, 17, 17);
  p.window(-5, 58, 10, 12, true);
};

const chapel: Drawer = (p) => {
  p.rect(-27, 0, 54, 46, p.paint("bone", 1));
  p.poly([[-19, 44], [0, 90], [19, 44]], p.paint("stone", 2, 0.25));
  p.snowGable([-19, 44], [0, 90], [19, 44]);
  p.rect(-1.8, 90, 3.6, 12, p.paint("gold", 3)); // cross
  p.rect(-6, 96, 12, 3.6, p.paint("gold", 3));
  p.rect(-8, 0, 16, 27, p.paint("wood", 3, 0.3), 8);
  p.window(-22, 16, 7, 20, true);
  p.window(15, 16, 7, 20, true);
  p.circle(0, 36, 6, mix(p.paint("stone", 3, 0.4), materialOf(p.theme, "gold"), p.built(4)));
};

const smithy: Drawer = (p) => {
  p.rect(26, 50, 14, 32, p.paint("stone", 2)); // chimney
  p.rect(-52, 0, 104, 38, p.paint("rust", 1));
  p.poly([[-58, 38], [58, 38], [46, 54], [-46, 54]], p.paint("stone", 2, 0.3));
  p.snowFlat(-46, 54, 92);
  p.rect(8, 0, 30, 25, p.paint("stone", 3, 0.5), 11); // forge mouth
  if (p.built(4) > 0) p.ellipse(23, 8, 12, 10, materialOf(p.theme, "fire"), 0.85 * p.built(4));
  p.rect(-36, 0, 15, 9, p.paint("wood", 3, 0.2)); // stump, anvil
  p.rect(-44, 9, 36, 8, p.paint("metal", 3, 0.25), 2);
  p.poly([[-8, 9], [4, 13], [-8, 17]], p.paint("metal", 3, 0.25));
  p.window(-30, 22, 14, 12);
  p.smoke(30, 84);
};

const mill: Drawer = (p) => {
  p.poly([[-27, 0], [27, 0], [17, 58], [-17, 58]], p.paint("sand", 1));
  p.poly([[-21, 56], [0, 82], [21, 56]], p.paint("brick", 2, 0.1));
  p.snowGable([-21, 56], [0, 82], [21, 56]);
  p.rect(-8, 0, 16, 22, p.paint("wood", 3, 0.4), 7);
  p.window(-5, 30, 10, 15, true);
  // Sails turn once the mill is lit.
  const turn = p.o.time * 0.6 * p.built(4);
  for (let i = 0; i < 4; i++) {
    const a = turn + Math.PI / 4 + (i * Math.PI) / 2;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    p.line(dx * 9, 58 + dy * 9, dx * 36, 58 + dy * 36, 10, p.paint("cloud", 3, -0.3), 0.95);
    p.line(dx * 6, 58 + dy * 6, dx * 36, 58 + dy * 36, 3.4, p.paint("wood", 3, 0.15));
  }
  p.circle(0, 58, 5, p.paint("wood", 3, 0.3));
};

const library: Drawer = (p) => {
  p.rect(-50, 0, 100, 46, p.paint("crystal", 1));
  p.poly([[-58, 46], [0, 72], [58, 46]], p.paint("brick", 2, 0.2));
  p.snowGable([-58, 46], [0, 72], [58, 46]);
  const books = ["fire", "water", "grass", "gold"] as const; // spines on the shelf under the roof
  books.forEach((m, i) => p.rect(-11 + i * 6, 47, 5, 11, p.paint(m, 3)));
  for (const x of [-44, -17, 11, 38]) p.rect(x, 0, 6, 44, p.paint("crystal", 3, -0.45)); // pillars
  p.rect(-8, 0, 16, 27, p.paint("wood", 3, 0.4), 8);
  p.window(-35, 12, 11, 24, true);
  p.window(24, 12, 11, 24, true);
};

const market: Drawer = (p) => {
  p.rect(-48, 0, 96, 26, p.paint("wood", 1));
  p.rect(-52, 0, 4, 60, p.paint("wood", 1, 0.2));
  p.rect(48, 0, 4, 60, p.paint("wood", 1, 0.2));
  for (let i = 0; i < 8; i++) {
    const x0 = -56 + i * 14;
    p.poly([[x0, 60], [x0 + 14, 60], [x0 + 15, 44], [x0 - 1, 44]], i % 2 === 0 ? p.paint("fire", 2) : p.paint("cloud", 2, -0.7));
  }
  p.snowFlat(-56, 62, 112);
  const fruit = ["fire", "grass", "gold", "fire", "grass"] as const;
  fruit.forEach((m, i) => p.circle(-34 + i * 13, 31, 5.5, p.paint(m, 3)));
  p.rect(30, 26, 16, 10, p.paint("wood", 3, 0.3), 1); // crate
  p.lamp(-55, 40, 4);
  p.lamp(55, 40, 4);
};

const clockTower: Drawer = (p) => {
  p.rect(-21, 0, 42, 64, p.paint("stone", 1));
  p.poly([[-27, 62], [0, 98], [27, 62]], p.paint("brick", 2, 0.15));
  p.snowGable([-27, 62], [0, 98], [27, 62]);
  p.rect(-7, 0, 14, 14, p.paint("wood", 3, 0.4), 6);
  p.window(-5, 17, 10, 14, true);
  const lit = p.built(4);
  if (lit > 0) p.ellipse(0, 46, 22, 22, materialOf(p.theme, "gold"), 0.3 * lit);
  p.circle(0, 46, 15, mix(p.paint("metal", 3), p.theme.colors.onPrimary, 0.3)); // rim
  p.circle(0, 46, 12, mix(p.grey, mix(p.theme.colors.onPrimary, materialOf(p.theme, "gold"), 0.35 * lit), p.built(3)));
  const ink = mix(p.grey, p.theme.colors.ink, p.built(3));
  p.line(0, 46, 0, 56, 2.2, ink);
  p.line(0, 46, 7, 42, 2.2, ink);
};

export const BUILDING_DRAWERS: readonly Drawer[] = [bakery, well, inn, chapel, smithy, mill, library, market, clockTower];
