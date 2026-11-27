import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { contentShare, frames, pickSeed, randomAction, rng, START_RE, tapText, type Action } from "./bot";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Monkey / fuzz spec (issue #200). Seeded random input for MONKEY_SECONDS (default 60) per game: taps, double taps, drags,
 * holds, key presses and bursts, two buttons at once, tab blur and hide, window resize and a turn to portrait and back.
 *
 * Fails on: a page error or unhandled rejection, a console error, a render loop that stops, a canvas gone blank.
 * The base seed is printed at the start and in every failure message. Replay: MONKEY_SEED=123456 GAMES=merge-dock npm run test:monkey
 *
 * Needs a build with the test hook: npm run build:display.
 */
const SECONDS = Number(process.env.MONKEY_SECONDS ?? 60);
const device = selectDevices(process.env.MONKEY_DEVICE ?? "iphone-15").find((d) => d.orientation === "landscape")!;
const games = discoverGames();

if (games.length === 0) {
  test("games are built", () => {
    throw new Error("No games/*/dist found. Run `npm run build:display` first.");
  });
}

for (const game of games) {
  const seed = pickSeed(game.folder);
  test(`${game.folder}: ${SECONDS}s of random input`, async ({ playwright, browserName }) => {
    test.setTimeout((SECONDS + 60) * 1000);
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    const rand = rng(seed);
    const trail: Action[] = [];
    const fail = (msg: string) => `${msg}\n  replay: MONKEY_SEED=${process.env.MONKEY_SEED} GAMES=${game.folder} npm run test:monkey\n  last actions: ${trail.slice(-12).join(", ")}`;
    try {
      await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
      await page.waitForTimeout(800);
      // Get past the title, so the monkey hits real gameplay and not only the Play button.
      for (let i = 0; i < 3; i++) if (await tapText(page, START_RE)) await page.waitForTimeout(500);

      const end = Date.now() + SECONDS * 1000;
      let lastCheck = Date.now();
      let lastFrames = await frames(page);
      let actions = 0;
      while (Date.now() < end) {
        trail.push(await randomAction(page, rand, { allowDisruptions: true, base: { width: device.width, height: device.height } }));
        actions++;
        await page.waitForTimeout(20 + rand() * 120);
        expect(errors, fail("page or console error")).toEqual([]);

        if (Date.now() - lastCheck > 5000) {
          lastCheck = Date.now();
          const now = await frames(page);
          if (now !== null && lastFrames !== null) {
            expect(now - lastFrames, fail("the render loop stopped (no frames in 5 s)")).toBeGreaterThan(5);
          }
          lastFrames = now;
        }
      }

      // Put the window back and let the game settle, then it must still be drawing something.
      await page.setViewportSize({ width: device.width, height: device.height });
      await page.waitForTimeout(1000);
      const f1 = await frames(page);
      await page.waitForTimeout(1000);
      const f2 = await frames(page);
      if (f1 !== null && f2 !== null) expect(f2 - f1, fail("the render loop is frozen at the end")).toBeGreaterThan(5);
      expect(await contentShare(page), fail("the screen is blank at the end")).toBeGreaterThan(0.002);
      expect(errors, fail("page or console error")).toEqual([]);
      test.info().annotations.push({ type: "monkey", description: `seed ${seed}, ${actions} actions` });
    } finally {
      await close();
    }
  });
}
