import { GROUND_Y } from "./sim/flight";
import type { Bar, Gust, Level, Wall } from "./sim/types";

const WALL_W = 70;

function gap(x: number, gapY: number, gapH: number, move: Pick<Wall, "amp" | "period" | "phase"> = {}): Wall {
  return { kind: "wall", x, w: WALL_W, gapY, gapH, ...move };
}

/** Negative force lifts, positive pushes down. Covers the full height unless limited. */
function gust(x: number, w: number, force: number, top = 0, bottom = GROUND_Y): Gust {
  return { kind: "gust", x, w, top, bottom, force };
}

function bar(x: number, y: number, halfLength: number, speed: number, phase = 0): Bar {
  return { kind: "bar", x, y, halfLength, speed, phase };
}

/**
 * World 1. Each new mechanic arrives alone before being combined:
 * gaps (1–2), up-gusts (3), narrower gaps (4), down-gusts (5), moving gaps (6),
 * spinning bars (7), then mixes. Every level is checked solvable in tests.
 */
export const LEVELS: Level[] = [
  {
    id: "w1-01",
    name: "First breeze",
    speed: 260,
    length: 3800,
    hazards: [gap(900, 360, 300), gap(1600, 300, 300), gap(2300, 420, 300), gap(3000, 340, 300)],
  },
  {
    id: "w1-02",
    name: "Up and down",
    speed: 270,
    length: 4300,
    hazards: [gap(900, 280, 270), gap(1500, 440, 270), gap(2100, 260, 270), gap(2700, 460, 270), gap(3400, 330, 260)],
  },
  {
    id: "w1-03",
    name: "Gentle lift",
    speed: 270,
    length: 4300,
    hazards: [gust(700, 600, -700), gap(1500, 200, 260), gap(2200, 430, 260), gust(2700, 500, -700), gap(3400, 220, 250)],
  },
  {
    id: "w1-04",
    name: "Narrowing",
    speed: 280,
    length: 4700,
    hazards: [
      gap(900, 360, 240),
      gap(1500, 250, 220),
      gap(2100, 430, 210),
      gap(2700, 300, 200),
      gap(3300, 400, 190),
      gap(3950, 330, 190),
    ],
  },
  {
    id: "w1-05",
    name: "Downdraft",
    speed: 280,
    length: 4600,
    hazards: [
      gust(800, 500, 900),
      gap(1500, 520, 250),
      gap(2200, 300, 240),
      gust(2600, 500, 900),
      gap(3300, 540, 230),
      gap(4000, 360, 220),
    ],
  },
  {
    id: "w1-06",
    name: "Moving doors",
    speed: 280,
    length: 4400,
    hazards: [
      gap(900, 360, 260, { amp: 90, period: 3 }),
      gap(1600, 330, 250, { amp: 100, period: 2.6, phase: 1 }),
      gap(2300, 380, 240, { amp: 110, period: 2.4, phase: 2 }),
      gap(3000, 340, 240, { amp: 120, period: 3, phase: 0.5 }),
      gap(3700, 360, 230, { amp: 100, period: 2.2 }),
    ],
  },
  {
    id: "w1-07",
    name: "Spinner",
    speed: 280,
    length: 4400,
    hazards: [bar(1000, 360, 110, 1.6), gap(1700, 300, 250), bar(2400, 420, 110, -1.8), gap(3100, 360, 240), bar(3700, 300, 100, 2)],
  },
  {
    id: "w1-08",
    name: "Spinner alley",
    speed: 290,
    length: 5000,
    hazards: [
      gap(900, 360, 250),
      bar(1150, 360, 90, 2.2),
      gap(1700, 280, 240),
      bar(1950, 280, 90, -2.4),
      gap(2600, 440, 240),
      bar(2850, 440, 90, 2),
      gap(3500, 330, 230),
      bar(3750, 330, 90, -2.6),
      gap(4400, 380, 230),
    ],
  },
  {
    id: "w1-09",
    name: "Crosswinds",
    speed: 290,
    length: 5200,
    hazards: [
      gust(800, 400, -900),
      gap(1400, 220, 240),
      gust(1700, 400, 900),
      gap(2300, 520, 230),
      gust(2600, 400, -900),
      gap(3200, 230, 230),
      gust(3500, 400, 1000),
      gap(4100, 500, 220),
      gap(4700, 360, 220),
    ],
  },
  {
    id: "w1-10",
    name: "Pinball",
    speed: 290,
    length: 5000,
    hazards: [
      bar(900, 250, 100, 2),
      bar(1200, 470, 100, -2),
      bar(1550, 300, 110, 2.4),
      bar(1900, 450, 110, -2.2),
      gap(2500, 360, 240),
      bar(2900, 220, 90, 2.6),
      bar(2900, 500, 90, -2.6),
      gap(3500, 360, 220),
      bar(3900, 360, 120, 1.8),
      gap(4500, 330, 220),
    ],
  },
  {
    id: "w1-11",
    name: "Tight squeeze",
    speed: 300,
    length: 5300,
    hazards: [
      gap(900, 360, 200),
      gap(1450, 280, 190),
      gap(2000, 420, 185),
      gap(2550, 300, 180),
      gap(3100, 430, 175),
      gap(3650, 320, 170),
      gap(4200, 400, 170),
      gap(4750, 350, 170),
    ],
  },
  {
    id: "w1-12",
    name: "Shifting sky",
    speed: 300,
    length: 5200,
    hazards: [
      gust(700, 400, -800),
      gap(1300, 300, 230, { amp: 80, period: 2.5 }),
      gap(1900, 420, 220, { amp: 90, period: 2.2, phase: 1 }),
      gust(2300, 400, 900),
      gap(2900, 460, 220, { amp: 100, period: 2.8, phase: 2 }),
      gap(3500, 320, 210, { amp: 110, period: 2.4 }),
      gust(3900, 350, -900),
      gap(4500, 300, 210, { amp: 90, period: 2 }),
    ],
  },
  {
    id: "w1-13",
    name: "Storm front",
    speed: 320,
    length: 5800,
    hazards: [
      gap(900, 360, 230),
      bar(1250, 250, 90, 2.4),
      gap(1700, 430, 220, { amp: 70, period: 2.4 }),
      gust(2000, 400, -900),
      gap(2600, 240, 215),
      bar(2950, 420, 100, -2.2),
      gap(3400, 330, 210, { amp: 90, period: 2.6 }),
      gust(3700, 400, 1000),
      gap(4300, 500, 210),
      bar(4650, 300, 100, 2.6),
      gap(5200, 360, 200),
    ],
  },
  {
    id: "w1-14",
    name: "Clockwork",
    speed: 320,
    length: 6000,
    hazards: [
      gap(900, 360, 230, { amp: 100, period: 3 }),
      bar(1300, 360, 100, 2.1),
      gap(1800, 330, 220, { amp: 110, period: 2.7, phase: 1 }),
      bar(2200, 250, 90, -2.4),
      bar(2200, 480, 90, 2.4),
      gap(2800, 370, 215, { amp: 110, period: 2.4, phase: 2 }),
      bar(3200, 360, 110, -2),
      gap(3800, 340, 210, { amp: 120, period: 2.6 }),
      gust(4100, 400, -900),
      gap(4700, 260, 210),
      bar(5100, 420, 100, 2.6),
      gap(5500, 360, 205, { amp: 90, period: 2.2 }),
    ],
  },
  {
    id: "w1-15",
    name: "Eye of the storm",
    speed: 330,
    length: 7000,
    hazards: [
      gap(900, 360, 230),
      gust(1100, 400, 900),
      gap(1700, 520, 215),
      bar(2050, 360, 110, 2.4),
      gap(2600, 250, 210, { amp: 80, period: 2.4 }),
      gust(2900, 450, -1000),
      gap(3500, 220, 205),
      bar(3850, 250, 80, -2.8),
      bar(3850, 500, 80, 2.8),
      gap(4400, 380, 205, { amp: 110, period: 2.6, phase: 1 }),
      gust(4700, 400, 1000),
      gap(5300, 520, 200),
      bar(5650, 330, 100, -2.6),
      gap(6200, 360, 200, { amp: 100, period: 2.2 }),
      gap(6650, 320, 200),
    ],
  },
];
