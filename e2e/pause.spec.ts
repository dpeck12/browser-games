import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * PR4 (#231): the pause menu must offer Resume and a way home. GamePix rejected Merge Dock for a pause menu with
 * only Resume. Opens the pause menu in a real run, checks both buttons, that Resume carries on and that Home reaches
 * the title screen. Merge Dock only for now (decision 2026-11-27: one game at a time); widen with GAMES=a,b or GAMES=all.
 */
const wanted = process.env.GAMES ?? "merge-dock";
const games = discoverGames(wanted === "all" ? undefined : wanted).filter((g) => g.folder === "merge-dock" || wanted !== "merge-dock");
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

type Hook = { __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[] } };

for (const game of games) {
  test(`${game.folder}: pause menu has Resume and Home`, async ({ playwright, browserName }) => {
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
      await page.waitForTimeout(1200);
      const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
      const clickText = async (re: RegExp) => {
        const t = (await texts()).find((x) => re.test(x.text));
        if (!t) throw new Error(`no text matching ${re}: ${JSON.stringify((await texts()).map((x) => x.text))}`);
        await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
      };
      const has = async (re: RegExp) => (await texts()).some((t) => re.test(t.text));

      await clickText(/^play( day|$)/i);
      await page.waitForTimeout(1500);
      // Merge Dock waits for one tap before the tide starts ("ready"); tap the middle of the dock.
      const view = await page.evaluate(() => (window as unknown as { __bg: { view: { canvas: { x: number; y: number; width: number; height: number } } } }).__bg.view.canvas);
      await page.mouse.click(view.x + view.width * 0.5, view.y + view.height * 0.5);
      await page.waitForTimeout(1200);

      await page.keyboard.press("KeyP");
      await page.waitForTimeout(600);
      expect(await has(/^paused$/i), "pause opens").toBe(true);
      expect(await has(/^resume$/i), "Resume button").toBe(true);
      expect(await has(/^(home|menu|main menu|quit|exit)$/i), "a way home").toBe(true);
      expect(await has(/tap to resume/i), "no stale 'Tap to resume' text").toBe(false);

      await clickText(/^resume$/i);
      await page.waitForTimeout(600);
      expect(await has(/^paused$/i), "Resume closes the pause menu").toBe(false);

      await page.keyboard.press("KeyP");
      await page.waitForTimeout(600);
      await clickText(/^home$/i);
      await page.waitForTimeout(800);
      expect(await has(/^play( day|$)/i), "Home reaches the title screen").toBe(true);
      expect(await has(/^paused$/i), "the pause menu is gone").toBe(false);
      expect(errors, "console and page errors").toEqual([]);
    } finally {
      await close();
    }
  });
}
