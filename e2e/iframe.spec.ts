import { expect, test } from "@playwright/test";
import type { BgApi } from "../packages/core/src/test-hook-types";
import { DEVICE_SPECS, selectDevices } from "./devices";
import { discoverGames } from "./games";
import { analyseScreen, canvasInfo, openGame, LOAD_TIMEOUT } from "./helpers";

/**
 * Portals embed a game in an iframe of their own size, inside a bigger page.
 * The harness (/_harness/frame in e2e/serve.mjs) does the same: the game sits
 * in an iframe with a 40 px margin, so the canvas must fit the IFRAME, not the
 * window. Sizes are the portal group in devices.ts. Run with DEVICES=portal
 * for all sizes (default is the quick set: 800x450 only).
 */
const FIT = 3;
const MARGIN = 40;
/** Games without the hook. Empty: Wobble Wheels has its own DOM version (games/wobble-wheels/src/test-hook.ts). */
const NO_CORE = new Set<string>();

const games = discoverGames();
const sizes = DEVICE_SPECS.filter((s) => s.group === "portal" && (process.env.DEVICES ? true : s.quick));
const device = selectDevices("laptop")[0]!;

for (const game of games) {
  test.describe(game.folder, () => {
    for (const size of sizes) {
      test(`embedded at ${size.name}`, async ({ playwright, browserName }) => {
        const { close, page, errors } = await openGame(playwright[browserName], game.folder, device, "", {
          path: `/_harness/frame?g=${game.folder}&w=${size.width}&h=${size.height}`,
          viewport: { width: size.width + MARGIN * 2, height: size.height + MARGIN * 2 },
        });
        try {
          const handle = await page.waitForSelector("#game");
          const frame = (await handle.contentFrame())!;
          await frame.waitForSelector("canvas", { state: "attached", timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(1200);

          const info = await canvasInfo(frame);
          const box = info.box!;
          expect(info.visibleCount, "one visible canvas in the frame").toBe(1);
          expect(info.viewport, "the frame is the size the portal gives").toEqual({ width: size.width, height: size.height });
          expect(box.width, "canvas wider than the frame").toBeLessThanOrEqual(size.width + FIT);
          expect(box.height, "canvas taller than the frame").toBeLessThanOrEqual(size.height + FIT);
          expect(
            size.width - box.width <= FIT || size.height - box.height <= FIT,
            `canvas ${Math.round(box.width)}x${Math.round(box.height)} fits neither axis of ${size.width}x${size.height}`,
          ).toBe(true);
          expect(info.scrollOverflowX, "horizontal scroll inside the frame").toBeLessThanOrEqual(1);
          expect(info.scrollOverflowY, "vertical scroll inside the frame").toBeLessThanOrEqual(1);

          // Not blank, judged from the frame's area of the page.
          const shot = await page.screenshot({ clip: { x: MARGIN, y: MARGIN, width: size.width, height: size.height } });
          expect((await analyseScreen(page, shot)).contentShare, "frame content is blank").toBeGreaterThan(0.002);

          if (!NO_CORE.has(game.folder)) {
            const hook = await frame.evaluate(() => {
              const bg = window.__bg as BgApi;
              return { scene: bg.scene, blocked: bg.blocked, texts: bg.texts().length };
            });
            expect(hook.blocked, "a desktop-sized embed is not blocked by the rotate notice").toBe(false);
            expect(hook.texts, "text is drawn inside the frame").toBeGreaterThan(0);
          }
          expect(errors, "console/page/network errors").toEqual([]);
        } finally {
          await close();
        }
      });
    }
  });
}
