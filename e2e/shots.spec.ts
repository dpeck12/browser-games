import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames, ROOT } from "./games";
import { openGame, LOAD_TIMEOUT } from "./helpers";

/**
 * Screenshot every game at every selected device into
 * test-results/shots/<game>/<device>.png. Only runs when SHOTS=1 (use
 * `npm run test:display:shots`, which also builds the contact sheet).
 */
const OUT = join(ROOT, "test-results", "shots");
const games = discoverGames();
const devices = selectDevices();

test.skip(!process.env.SHOTS, "set SHOTS=1 or run npm run test:display:shots");

for (const game of games) {
  test.describe(game.folder, () => {
    for (const device of devices) {
      test(`shot ${device.id}`, async ({ playwright, browserName }) => {
        const { close, page } = await openGame(playwright[browserName], game.folder, device);
        try {
          await page.waitForSelector("canvas", { state: "attached", timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(1500);
          mkdirSync(join(OUT, game.folder), { recursive: true });
          await page.screenshot({ path: join(OUT, game.folder, `${device.id}.png`) });
        } finally {
          await close();
        }
      });
    }
  });
}
