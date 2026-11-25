import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { analyseScreen, canvasInfo, openGame, LOAD_TIMEOUT } from "./helpers";

/**
 * Smoke test: every built game x every selected device.
 *  - loads with no page errors, console errors or failed requests
 *  - exactly one visible canvas, fitted to the viewport (letterbox allowed)
 *  - no page scrollbars
 *  - the screen is not blank
 */
const games = discoverGames();
const devices = selectDevices();

if (games.length === 0) {
  test("games are built", () => {
    throw new Error("No games/*/dist found. Run `npm run build` first.");
  });
}

/** Max px the canvas may be short of the viewport on the fitted axis (rounding, DPR). */
const FIT_TOLERANCE = 3;

for (const game of games) {
  test.describe(game.folder, () => {
    for (const device of devices) {
      test(`${device.id} (${device.width}x${device.height})`, async ({ playwright, browserName }, testInfo) => {
        const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
        try {
          await page.waitForSelector("canvas", { state: "attached", timeout: LOAD_TIMEOUT });
          // Let the first scene draw and any intro settle.
          await page.waitForTimeout(1500);

          const info = await canvasInfo(page);
          expect(info.visibleCount, "visible canvases").toBe(1);
          const box = info.box!;
          expect(box.width, "canvas wider than viewport").toBeLessThanOrEqual(info.viewport.width + FIT_TOLERANCE);
          expect(box.height, "canvas taller than viewport").toBeLessThanOrEqual(info.viewport.height + FIT_TOLERANCE);
          const fitsWidth = info.viewport.width - box.width <= FIT_TOLERANCE;
          const fitsHeight = info.viewport.height - box.height <= FIT_TOLERANCE;
          expect(fitsWidth || fitsHeight, `canvas ${Math.round(box.width)}x${Math.round(box.height)} does not fill either axis of ${info.viewport.width}x${info.viewport.height}`).toBe(true);
          expect(info.scrollOverflowX, "horizontal scroll").toBeLessThanOrEqual(1);
          expect(info.scrollOverflowY, "vertical scroll").toBeLessThanOrEqual(1);

          const shot = await page.screenshot();
          await testInfo.attach("screen", { body: shot, contentType: "image/png" });
          const screen = await analyseScreen(page, shot);
          // Where the game actually draws. Landscape games on portrait phones
          // are letterboxed inside a full-size canvas; this makes it visible.
          if (screen.content) {
            const pct = (v: number) => Math.round(v * 100);
            testInfo.annotations.push({
              type: "content-area",
              description: `${pct(screen.content.w)}% wide x ${pct(screen.content.h)}% tall of the screen`,
            });
          }
          expect(screen.contentShare, "share of the screen that differs from the background colour").toBeGreaterThan(0.002);

          expect(errors, "console/page/network errors").toEqual([]);
        } finally {
          await close();
        }
      });
    }
  });
}
