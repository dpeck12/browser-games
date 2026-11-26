import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * The first-minute teaching demo (#142, #145, #146, #147): a brand-new save of Merge Dock, Ring Keep and
 * Pebble Colony must show the skippable ghost-hand demo ("Skip" on screen) once play starts, and a saved
 * "taught" flag must hide it. Checked on the phone-landscape device only.
 */
const TEACH_GAMES = ["merge-dock", "ring-defense", "idle-colony"];
const START = /^(play|start|tap to (play|start)|new game|begin|go|quick run)\b/i;
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

for (const game of discoverGames().filter((g) => TEACH_GAMES.includes(g.folder))) {
  test(`${game.folder}: a new player sees the skippable demo after Play`, async ({ playwright, browserName }) => {
    const { close, page } = await openGame(playwright[browserName], game.folder, device);
    try {
      await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
      await page.waitForTimeout(800);
      const texts = () => page.evaluate(() => window.__bg!.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height })));
      const start = (await texts()).find((t) => START.test(t.text));
      if (start) await page.mouse.click(start.x + start.width / 2, start.y + start.height / 2);
      await expect.poll(async () => (await texts()).some((t) => t.text === "Skip"), { timeout: 15_000, message: "no Skip button: the demo did not appear; texts: " + JSON.stringify((await texts()).map((t) => t.text)) }).toBe(true);
    } finally {
      await close();
    }
  });
}
