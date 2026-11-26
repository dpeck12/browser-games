import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * The opt-in playtest log (docs/playtest.md): only the five games that carry it.
 *  - without ?playtest nothing is mounted or recorded
 *  - with ?playtest=1 the panel appears, the first press is recorded, and the exported JSON has the right shape
 *  - in two games where the Play tap starts a run on its own, the run is counted
 */
const WITH_LOG = ["merge-dock", "orbit-arcade", "ring-defense", "light-puzzle", "idle-colony"];
const RUN_ON_PLAY = ["merge-dock", "orbit-arcade"];
const games = discoverGames().filter((g) => WITH_LOG.includes(g.folder));
const device = selectDevices("desktop")[0] ?? selectDevices()[0]!;

for (const game of games) {
  test.describe(`${game.folder} playtest log`, () => {
    test("off without the flag", async ({ playwright, browserName }) => {
      const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
      try {
        await page.waitForSelector("canvas", { state: "attached", timeout: LOAD_TIMEOUT });
        await page.waitForTimeout(800);
        expect(await page.locator("#playtest-panel").count(), "panel").toBe(0);
        expect(await page.evaluate(() => typeof (window as unknown as { __playtest?: unknown }).__playtest), "log accessor").toBe("undefined");
        expect(errors).toEqual([]);
      } finally {
        await close();
      }
    });

    test("records the first input and exports a well-formed log", async ({ playwright, browserName }) => {
      const { close, page, errors } = await openGame(playwright[browserName], game.folder, device, "?playtest=1&who=T1");
      try {
        await page.waitForSelector("canvas", { state: "attached", timeout: LOAD_TIMEOUT });
        await page.waitForFunction(() => (window as unknown as { __bg?: { interactives?: unknown } }).__bg?.interactives, null, { timeout: LOAD_TIMEOUT });
        await expect(page.locator("#playtest-panel")).toBeVisible();
        const before = await page.evaluate(() => (window as unknown as { __playtest: () => { firstInputMs: number | null } }).__playtest().firstInputMs);
        expect(before, "no input yet").toBeNull();

        // Click Play (or the nearest Play-like button).
        await page.waitForTimeout(1200);
        const items = await page.evaluate(() => (window as unknown as { __bg: { interactives(): { label: string; x: number; y: number; width: number; height: number }[]; texts(): { text: string; x: number; y: number; width: number; height: number }[] } }).__bg.interactives());
        const pick = items.find((i) => /play|start|begin|quick|new/i.test(i.label)) ?? items.find((i) => i.label) ?? items[0]!;
        const texts = await page.evaluate(() => (window as unknown as { __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[] } }).__bg.texts());
        const lab = texts.find((t) => t.text.trim().toLowerCase() === pick.label.trim().toLowerCase());
        if (lab) await page.mouse.click(lab.x + lab.width / 2, lab.y + lab.height / 2);
        else await page.mouse.click(pick.x + pick.width / 2, pick.y + pick.height / 2);

        await page.waitForFunction(() => (window as unknown as { __playtest: () => { firstInputMs: number | null } }).__playtest().firstInputMs !== null, null, { timeout: 5000 });
        if (RUN_ON_PLAY.includes(game.folder)) {
          await page.waitForFunction(() => (window as unknown as { __playtest: () => { runCount: number } }).__playtest().runCount >= 1, null, { timeout: 10_000 });
        }
        const log = await page.evaluate(() => (window as unknown as { __playtest: () => Record<string, unknown> }).__playtest());
        expect(log).toMatchObject({ version: 1, gameId: game.folder, who: "T1" });
        expect(typeof log.firstInputMs).toBe("number");
        expect(typeof log.sessionMs).toBe("number");
        expect(Array.isArray(log.runs)).toBe(true);
        // The panel's own buttons never count as play input or crash the page.
        await page.locator("#playtest-panel button", { hasText: "Copy" }).click();
        expect(errors).toEqual([]);
      } finally {
        await close();
      }
    });
  });
}
