// Per-game play scripts and crop focus for scripts/preview-videos/capture.mjs.
// Coordinates are design units (the games draw on a 1280x720 stage).

export const DESIGN = { w: 1280, h: 720 };

/** The three listing ratios: the whole canvas, a square crop, a tall crop. */
export const RATIOS = [
  { name: "16x9-1280x720", w: 1280, h: 720 },
  { name: "1x1-1080x1080", w: 1080, h: 1080 },
  { name: "2x3-1080x1620", w: 1080, h: 1620 },
];

/** Where the action is, so the square and tall crops frame it. */
export const FOCUS = {
  "orbit-arcade": { cx: 640 },
  "merge-dock": { cx: 790 },
  "ring-defense": { cx: 640 },
  "light-puzzle": { cx: 640 },
  "idle-colony": { cx: 400 },
};

/** Crop (in design units) for an output ratio, centred on `focus.cx`, always the full stage height. */
export function cropFor(ratio, focus) {
  const aspect = ratio.w / ratio.h;
  const sh = DESIGN.h;
  const sw = Math.min(DESIGN.w, Math.round(sh * aspect));
  const sx = Math.max(0, Math.min(DESIGN.w - sw, Math.round(focus.cx - sw / 2)));
  return { sx, sy: 0, sw, sh };
}

// Merge Dock slot centres (render.ts: DOCK_X 548, DOCK_Y 168, slot 150, gap 14, 4 columns).
const slot = (i) => [548 + (i % 4) * 164 + 75, 168 + Math.floor(i / 4) * 164 + 75];

export const SCRIPTS = {
  // Hop on a steady beat; Space also confirms Retry after a crash.
  "orbit-arcade": {
    enter: async (c) => {
      await c.clickText(/^play$/i);
      await c.sleep(600);
    },
    act: async (c) => {
      await c.key("Space");
      await c.sleep(620);
    },
  },

  // Drag crates between slots in the middle row, one pair at a time.
  "merge-dock": {
    enter: async (c) => {
      await c.clickText(/^play$/i);
      await c.sleep(2500);
    },
    act: async (c, step) => {
      const pairs = [[4, 5], [5, 6], [6, 7], [8, 9], [9, 10], [10, 11], [4, 8], [5, 9], [6, 10]];
      const [a, b] = pairs[step % pairs.length];
      await c.drag(slot(a), slot(b));
      await c.sleep(1100);
    },
  },

  // Start waves and let the starting tower defend; speed up once.
  "ring-defense": {
    enter: async (c) => {
      await c.clickText(/^play$|^quick/i);
      await c.sleep(1200);
    },
    act: async (c, step) => {
      await c.clickText(/start wave/i);
      if (step === 1) await c.clickText(/^1x$/i);
      await c.sleep(1500);
    },
  },

  // Open the first level and make moves on the board.
  "light-puzzle": {
    enter: async (c) => {
      await c.clickText(/^play$/i);
      await c.sleep(1200);
      await c.clickText(/^1$/);
      await c.sleep(1500);
    },
    act: async (c, step) => {
      // The first level solves in one move: on the result panel, press Next and carry on with the next board.
      if (await c.clickText(/^next$/i)) {
        await c.sleep(1500);
        return;
      }
      const taps = [[744, 300], [744, 509], [640, 400], [850, 360]];
      await c.click(taps[step % taps.length]);
      await c.sleep(1300);
    },
  },

  // Tap the rock, then buy a drone when it is affordable.
  "idle-colony": {
    enter: async (c) => {
      await c.clickText(/^play$/i);
      await c.sleep(900);
      await c.click([390, 330]);
    },
    act: async (c, step) => {
      await c.click([330 + ((step * 53) % 120), 300 + ((step * 37) % 120)]);
      // Buy a drone from the shop row (design 1010, 150) as soon as 10 ore is in hand, then again now and then.
      if (step === 28 || step === 60 || step === 90) await c.click([1010, 150]);
      await c.sleep(130);
    },
  },
};

/**
 * Init script for every page: every "taught:<id>" save flag reads as true, so the first-run ghost-hand demo
 * (TeachOverlay, packages/core/src/teach.ts) never shows in a video or cover. Other saved values are untouched.
 */
export function TAUGHT_INIT() {
  const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) {
    return String(key).includes("taught:") ? "true" : get.call(this, key);
  };
}

// The third-set games (#164) live in their own file to keep this one short.
import { addThirdSet } from "./scripts-third.mjs";
addThirdSet(FOCUS, SCRIPTS);
