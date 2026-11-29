import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * PR4 (#231): the pause menu must offer Resume and a way home. GamePix rejected Merge Dock for a pause menu with
 * only Resume. Opens the pause menu in a real run, checks both buttons, that Resume carries on and that Home leaves
 * the run. Runs on every game; GAMES=a,b narrows it. Default is all games.
 *
 * NO_PAUSE lists games that have no pause at all, so the check skips them. It is empty: every game has one (#231).
 */
const NO_PAUSE = new Set<string>();
const wanted = process.env.GAMES;
const games = discoverGames(wanted && wanted !== "all" ? wanted : undefined).filter((g) => !NO_PAUSE.has(g.folder) && !g.folder.startsWith("zz-")); // zz-* are scaffold test games
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

/** What a player taps to get from the title into a run. Games that open straight into play have none. */
const START = /^(play( day \d+)?|start|begin|tap to (begin|fight|start|play)|new run|quick run.*|practice board|let.?s go)$/i;
/** The way-home button: Home everywhere, except games that already had their own wording. A HUD "Menu" button does not count: the pause menu itself must offer the way home. */
const HOME = /^(home|quit( to title)?|exit|levels)$/i;
/** Games with no title screen: Home goes back to a ready card, so only "the menu is gone and Resume is gone" can be checked. */
const NO_TITLE = new Set(["demolition", "one-touch", "stunt-builder", "wobble-wheels"]);

type Hook = { __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[]; view: { canvas: { x: number; y: number; width: number; height: number } } } };

for (const game of games) {
  test(`${game.folder}: pause menu has Resume and Home`, async ({ playwright, browserName }) => {
    test.setTimeout(90_000); // under a loaded machine one game takes about 40 s
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
      await page.waitForTimeout(1200);
      const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
      const find = async (re: RegExp) => (await texts()).find((x) => re.test(x.text));
      const clickText = async (re: RegExp) => {
        const t = await find(re);
        if (!t) throw new Error(`no text matching ${re}: ${JSON.stringify((await texts()).map((x) => x.text))}`);
        await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
      };
      const has = async (re: RegExp) => (await find(re)) !== undefined;
      const tapMiddle = async () => {
        const v = await page.evaluate(() => (window as unknown as Hook).__bg.view.canvas);
        await page.mouse.click(v.x + v.width * 0.5, v.y + v.height * 0.5);
      };

      // Into a run: tap the start button if the game has one, then tap the middle (several games wait for one tap
      // before the action starts, and some have a ready card), then pause with P.
      if (await has(START)) {
        await clickText(START);
        await page.waitForTimeout(100);
        // Straight away: a snake game dies within a second of starting.
        await page.keyboard.press("KeyP");
        await page.waitForTimeout(300);
      }
      // A new save starts with a skippable how-to-play demo, which can swallow keys: skip it.
      if (!(await has(/^paused$/i)) && (await has(/^skip$/i))) {
        await clickText(/^skip$/i);
        await page.waitForTimeout(300);
      }
      // P first (a snake game dies within seconds of starting, so do not waste time), then a tap in the middle for
      // games that wait for one tap before play begins (or restart after a crash), then P again.
      const openPause = async () => {
        for (let i = 0; i < 4 && !(await has(/^paused$/i)); i++) {
          await page.keyboard.press("KeyP");
          await page.waitForTimeout(500);
          if (await has(/^paused$/i)) break;
          // Not paused yet: the game may be waiting for a tap (ready card), or only pause while a press is held
          // (a driving game). Press and hold on the right side, press P while holding, then let go.
          const v = await page.evaluate(() => (window as unknown as Hook).__bg.view.canvas);
          await page.mouse.move(v.x + v.width * 0.75, v.y + v.height * 0.5);
          await page.mouse.down();
          await page.waitForTimeout(400);
          await page.keyboard.press("KeyP");
          await page.waitForTimeout(300);
          await page.mouse.up();
          await page.waitForTimeout(300);
        }
      };
      await openPause();
      expect(await has(/^paused$/i), `pause opens (texts: ${JSON.stringify((await texts()).map((t) => t.text).slice(0, 12))})`).toBe(true);
      // PAUSE_SHOTS=<dir> saves a screenshot of every game's pause menu (to look at them side by side).
      if (process.env.PAUSE_SHOTS) await page.screenshot({ path: `${process.env.PAUSE_SHOTS}/${game.folder}.png` });
      expect(await has(/^resume$/i), "Resume button").toBe(true);
      // The menu sits in the middle of the canvas, also on a wide phone where the view is wider than 1280 design
      // units. Measured as the midpoint of its two buttons (some games put them side by side).
      {
        const resume = (await find(/^resume$/i))!;
        const home = (await find(/^home$/i)) ?? (await find(HOME))!;
        const v = await page.evaluate(() => (window as unknown as Hook).__bg.view.canvas);
        const mid = (resume.x + resume.width / 2 + home.x + home.width / 2) / 2;
        const off = Math.abs(mid - (v.x + v.width / 2));
        expect(off, `the pause buttons are ${off.toFixed(0)} px off the centre of the canvas`).toBeLessThan(v.width * 0.02);
      }
      expect(await has(HOME), "a way home").toBe(true);
      expect(await has(/tap to resume/i), "no stale 'Tap to resume' text").toBe(false);

      await clickText(/^resume$/i);
      await page.waitForTimeout(100);
      expect(await has(/^paused$/i), "Resume closes the pause menu").toBe(false);

      await openPause();
      expect(await has(/^paused$/i), `pause opens a second time (texts: ${JSON.stringify((await texts()).map((t) => t.text).slice(0, 12))})`).toBe(true);
      await clickText(/^home$/i).catch(() => clickText(HOME));
      await page.waitForTimeout(800);
      expect(await has(/^paused$/i), `the pause menu is gone after Home (texts: ${JSON.stringify((await texts()).map((t) => t.text).slice(0, 12))})`).toBe(false);
      expect(await has(/^resume$/i), "no Resume button after Home").toBe(false);
      if (!NO_TITLE.has(game.folder)) expect(await has(START) || await has(/^daily|^upgrades|^levels|^menu|quick run/i), `Home reaches the title screen (texts: ${JSON.stringify((await texts()).map((t) => t.text).slice(0, 12))})`).toBe(true);
      expect(errors, "console and page errors").toEqual([]);
    } finally {
      await close();
    }
  });
}
