// The screens issue #158 lists as never viewed, per game: the save that opens locked content, and how to reach each.
// `id` is the game's save prefix (Game id). Coordinates are design units (1280x720).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Beam Blend level ids, in order, from its source (the screens file cannot import TypeScript). Best moves of 1 is
// par or better on every level, so three stars each.
const LEVEL_IDS = [...readFileSync(fileURLToPath(new URL("../../games/light-puzzle/src/levels.ts", import.meta.url)), "utf8").matchAll(/^\s+id: "([a-z0-9-]+)",$/gm)].map((m) => m[1]);
const par3 = (ids) => Object.fromEntries(ids.map((i) => [i, 1]));

export const SCREENS = {
  "orbit-arcade": {
    id: "ringhop",
    screens: [
      { name: "title", reach: async () => {} },
      {
        name: "hangar",
        // Stardust to spend, so the shop shows prices, owned and affordable items together.
        save: { "progress-v1": { stardust: 400, best: 1300 } },
        reach: async (c) => {
          await c.clickText(/^hangar/i);
        },
      },
    ],
  },

  "merge-dock": {
    id: "merge-dock",
    screens: [
      { name: "title-picker", save: { "progress-v1": { unlocked: 9, coins: 900, bestRush: {}, upgrades: { slots: 1, tide: 1, crane: 0, lucky: 0 } } }, reach: async () => {} },
      {
        name: "upgrades",
        save: { "progress-v1": { unlocked: 9, coins: 900, upgrades: { slots: 1, tide: 1, crane: 0, lucky: 0 } } },
        reach: async (c) => {
          await c.clickText(/^upgrades/i);
        },
      },
      {
        // unlocked 5 opens on day 6, the first with the tea line.
        name: "day6-tea",
        save: { "progress-v1": { unlocked: 5 } },
        settle: 6000,
        reach: async (c) => {
          await c.clickText(/^play$/i);
        },
      },
      {
        // unlocked 6 opens on day 7, the first with fog.
        name: "day7-fog",
        save: { "progress-v1": { unlocked: 6 } },
        settle: 8000,
        reach: async (c) => {
          await c.clickText(/^play$/i);
        },
      },
    ],
  },

  "ring-defense": {
    id: "ring-keep",
    screens: [
      {
        // A won Crossroads opens the other maps: the title shows the map button.
        name: "title-maps-open",
        save: { "progress-v1": { wins: 2, bestWave: 10, winsByMap: { crossroads: 1 }, bestByMap: { crossroads: 10 }, taught: true } },
        reach: async () => {},
      },
      {
        // Slot taps show the tower picker with all five towers, mortar and pulse included.
        name: "build-panel",
        save: { "progress-v1": { wins: 2, bestWave: 10, winsByMap: { crossroads: 1 }, bestByMap: { crossroads: 10 }, taught: true } },
        reach: async (c) => {
          await c.clickText(/^play$|^quick/i);
          await c.sleep(1500);
          await c.page.mouse.click(...(await slotPoint(c)));
        },
      },
    ],
  },

  "light-puzzle": {
    id: "beam-blend",
    screens: [
      {
        // Stars on the first 20 levels open worlds 2 and 3, so the select screen shows locked and open worlds.
        name: "select",
        save: { "progress-v1": { unlocked: 24, best: par3(LEVEL_IDS.slice(0, 20)), seenHints: ["goal", "undo", "restart", "loose"] } },
        reach: async (c) => {
          await c.clickText(/^play$/i);
        },
      },
    ],
  },

  "idle-colony": {
    id: "pebble-colony",
    screens: [
      {
        name: "upgrades-tab",
        reach: async (c) => {
          await c.clickText(/^play$/i);
          await c.sleep(800);
          await c.click([390, 330]);
          await c.sleep(600);
          await c.clickText(/^upgrades/i);
        },
      },
      {
        name: "doctrine-tab",
        reach: async (c) => {
          await c.clickText(/^play$/i);
          await c.sleep(800);
          await c.click([390, 330]);
          await c.sleep(600);
          await c.clickText(/^upgrades/i);
          await c.sleep(500);
          await c.clickText(/^doctrine/i);
        },
      },
      {
        name: "achievements-tab",
        reach: async (c) => {
          await c.clickText(/^play$/i);
          await c.sleep(800);
          await c.click([390, 330]);
          await c.sleep(600);
          await c.clickText(/^upgrades/i);
          await c.sleep(500);
          await c.clickText(/^achievements/i);
        },
      },
      {
        // Events (vein, meteor shower, surge) start on their own after a while; tap the rock until one shows.
        name: "ore-event",
        settle: 300,
        reach: async (c) => {
          await c.clickText(/^play$/i);
          await c.sleep(800);
          await c.click([390, 330]);
          const end = Date.now() + 150000;
          while (Date.now() < end) {
            await c.click([330 + (Date.now() % 120), 330]);
            if (await c.waitText(/vein|meteor|surge/, 700)) return;
          }
          throw new Error("no ore event within 150 s");
        },
      },
    ],
  },
};

/** The first empty build slot of Ring Keep, from the keep's centre: design (640, 360), slot ring radius about 100. */
async function slotPoint(c) {
  const v = await c.page.evaluate(() => window.__bg.view);
  const x = 640 - 98;
  const y = 360 + 0;
  return [v.area.x + x * v.scale, v.area.y + y * v.scale];
}
