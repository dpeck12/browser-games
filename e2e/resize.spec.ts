import { expect, test } from "@playwright/test";
import type { BgApi, BgText } from "../packages/core/src/test-hook-types";
import { DEVICE_SPECS, selectDevices } from "./devices";
import { discoverGames } from "./games";
import { analyseScreen, canvasInfo, openGame, LOAD_TIMEOUT } from "./helpers";

/**
 * Rotating and resizing while the game runs ("breaks on rotate" is the most
 * common mobile bug).
 *
 *  phone: landscape -> portrait -> landscape, on the title screen and again
 *         mid-play. Portrait must show the "turn your device" notice and not
 *         crash; going back must unblock, refit the canvas, keep drawing and
 *         still respond to taps.
 *  window: a desktop window resized small -> large -> small must refit each time.
 */
const FIT = 3;
const START_LABEL = /^(play|start|tap to (play|start)|new game|begin|go)\b/i;
const NO_CORE = new Set(["wobble-wheels"]);
/** Games declared for any orientation (HTML pages): portrait is a layout, not a "turn your device" notice. */
const PORTRAIT_OK = new Set(["last-ferry"]);

const games = discoverGames();
const phone = selectDevices("iphone-15").find((d) => d.orientation === "landscape")!;
const desktop = DEVICE_SPECS.find((s) => s.name === "laptop")!;
const sig = (texts: BgText[]) => texts.map((t) => t.text).join("|");

for (const game of games) {
  const hasHook = !NO_CORE.has(game.folder);
  const portraitBlocked = !PORTRAIT_OK.has(game.folder);

  test.describe(game.folder, () => {
    test("rotate phone: title and mid-play", async ({ playwright, browserName }) => {
      test.skip(!hasHook, "no window.__bg in this game");
      const { close, page, errors } = await openGame(playwright[browserName], game.folder, phone);
      const rotate = async (to: "portrait" | "landscape") => {
        await page.setViewportSize(to === "portrait" ? { width: phone.height, height: phone.width } : { width: phone.width, height: phone.height });
        await page.waitForTimeout(700);
      };
      const state = () =>
        page.evaluate(() => {
          const bg = window.__bg as BgApi;
          return { blocked: bg.blocked, texts: bg.texts(), serial: bg.sceneSerial };
        });
      const expectFitted = async (label: string) => {
        const info = await canvasInfo(page);
        const box = info.box!;
        expect(box.width, `${label}: canvas wider than viewport`).toBeLessThanOrEqual(info.viewport.width + FIT);
        expect(box.height, `${label}: canvas taller than viewport`).toBeLessThanOrEqual(info.viewport.height + FIT);
        expect(
          info.viewport.width - box.width <= FIT || info.viewport.height - box.height <= FIT,
          `${label}: canvas ${Math.round(box.width)}x${Math.round(box.height)} fits neither axis of ${info.viewport.width}x${info.viewport.height}`,
        ).toBe(true);
        const content = await analyseScreen(page, await page.screenshot());
        expect(content.contentShare, `${label}: screen is blank`).toBeGreaterThan(0.002);
      };
      try {
        await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
        await page.waitForTimeout(800);
        const landscapeAtStart = await state();
        expect(landscapeAtStart.blocked).toBe(false);

        // Title screen round trip.
        await rotate("portrait");
        expect((await state()).blocked, "portrait shows the turn-your-device notice").toBe(portraitBlocked);
        await expectFitted("portrait");
        await rotate("landscape");
        expect((await state()).blocked, "landscape again is not blocked").toBe(false);
        await expectFitted("landscape after rotate");

        // Still responds to a tap: Play changes the screen.
        const start = landscapeAtStart.texts.find((t) => START_LABEL.test(t.text));
        const now = await state();
        const startNow = now.texts.find((t) => START_LABEL.test(t.text));
        if (start && startNow) {
          const before = sig(now.texts);
          await page.mouse.click(startNow.x + startNow.width / 2, startNow.y + startNow.height / 2);
          await page.waitForFunction((b) => (window.__bg?.texts().map((t) => t.text).join("|") ?? b) !== b, before, { timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(500);

          // Mid-play round trip.
          const playing = await state();
          await rotate("portrait");
          expect((await state()).blocked, "portrait mid-play shows the notice").toBe(portraitBlocked);
          await rotate("landscape");
          const back = await state();
          expect(back.blocked, "landscape mid-play is not blocked").toBe(false);
          expect(back.texts.length, "gameplay text is still drawn after rotating").toBeGreaterThan(0);
          await expectFitted("landscape mid-play after rotate");
          expect(back.serial, "rotating must not restart the scene").toBe(playing.serial);
        } else {
          test.info().annotations.push({ type: "no-start-button", description: "opens in gameplay; only the first round trip was run" });
        }
        expect(errors, "console/page/network errors").toEqual([]);
      } finally {
        await close();
      }
    });

    test("resize desktop window small, large, small", async ({ playwright, browserName }) => {
      const dev = selectDevices("laptop")[0]!;
      const { close, page, errors } = await openGame(playwright[browserName], game.folder, dev);
      try {
        await page.waitForSelector("canvas", { state: "attached", timeout: LOAD_TIMEOUT });
        await page.waitForTimeout(800);
        for (const size of [
          { width: 640, height: 400 },
          { width: 1920, height: 1080 },
          { width: 900, height: 700 },
          { width: desktop.width, height: desktop.height },
        ]) {
          await page.setViewportSize(size);
          await page.waitForTimeout(600);
          const info = await canvasInfo(page);
          const box = info.box!;
          const tag = `${size.width}x${size.height}`;
          expect(info.visibleCount, `${tag}: one visible canvas`).toBe(1);
          expect(box.width, `${tag}: canvas wider than window`).toBeLessThanOrEqual(size.width + FIT);
          expect(box.height, `${tag}: canvas taller than window`).toBeLessThanOrEqual(size.height + FIT);
          expect(size.width - box.width <= FIT || size.height - box.height <= FIT, `${tag}: canvas ${Math.round(box.width)}x${Math.round(box.height)} fits neither axis`).toBe(true);
          expect(info.scrollOverflowX, `${tag}: horizontal scroll`).toBeLessThanOrEqual(1);
          expect(info.scrollOverflowY, `${tag}: vertical scroll`).toBeLessThanOrEqual(1);
        }
        const content = await analyseScreen(page, await page.screenshot());
        expect(content.contentShare, "screen is blank after resizing").toBeGreaterThan(0.002);
        expect(errors, "console/page/network errors").toEqual([]);
      } finally {
        await close();
      }
    });
  });
}
