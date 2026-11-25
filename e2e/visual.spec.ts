import { expect, test } from "@playwright/test";
import { compareToBaseline } from "./visual-compare";
import type { BgApi, BgText } from "../packages/core/src/test-hook-types";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { openGame } from "./helpers";

/**
 * Visual regression: the first screen and the first gameplay screen of every
 * game at four key sizes, compared with stored baselines in
 * e2e/__screenshots__/chromium/<game>/<device>/<screen>.png.
 *
 * The render loop is frozen (window.__bg.freeze) before each capture so the
 * frame does not move. Games still differ run to run in small ways (particles,
 * random content), so a small share of pixels may differ; the share allowed is
 * in TOLERANCE, per game where a game needs more.
 *
 * Baselines come from a Windows machine with a GPU. CI renders in software and
 * anti-aliasing differs, so this suite does not run in CI.
 *
 * Comparison is done in the browser (e2e/visual-compare.ts), not by Playwright's
 * toHaveScreenshot, which fails on this repo's Node version.
 *
 * Run:     npm run test:display:visual
 * Refresh: npm run test:display:visual -- --update-snapshots
 */
const DEVICE_IDS = new Set(["iphone-se-landscape", "iphone-15-landscape", "ipad-landscape", "laptop-landscape"]);
const START_LABEL = /^(play|start|tap to (play|start)|new game|begin|go)\b/i;
const NO_CORE = new Set(["wobble-wheels"]);

/** Share of pixels allowed to differ (0..1). */
const DEFAULT_TOLERANCE = 0.02;
// Moonlit Fang scrolls random obstacles, so its gameplay frame differs by 5-7% run to run.
const TOLERANCE: Record<string, number> = { "moonlit-fang": 0.12 };

const games = discoverGames().filter((g) => !NO_CORE.has(g.folder));
const devices = selectDevices("all").filter((d) => DEVICE_IDS.has(d.id));

test.skip(!process.env.VISUAL, "visual baselines run locally: npm run test:display:visual");

for (const game of games) {
  test.describe(game.folder, () => {
    for (const device of devices) {
      test(`looks the same on ${device.id}`, async ({ playwright, browserName }) => {
        const { close, page } = await openGame(playwright[browserName], game.folder, device);
        const tolerance = TOLERANCE[game.folder] ?? DEFAULT_TOLERANCE;
        const frozen = async () => {
          await page.waitForTimeout(1200);
          await page.evaluate(() => (window.__bg as BgApi).freeze());
          await page.waitForTimeout(150);
        };
        try {
          await page.waitForFunction(() => window.__bg?.scene && window.__bg.texts().length > 0, undefined, { timeout: 15_000 });
          await frozen();
          const texts: BgText[] = await page.evaluate(() => (window.__bg as BgApi).texts());
          // A game with no Play button opens in gameplay, so its first screen is the "play" screen.
          const start = texts.find((t) => START_LABEL.test(t.text));
          const first = await compareToBaseline(page, `${game.folder}/${device.id}/${start ? "title" : "play"}.png`, tolerance);
          expect(first.ok, first.message).toBe(true);

          if (start) {
            await page.evaluate(() => (window.__bg as BgApi).unfreeze());
            const before = texts.map((t) => t.text).join("|");
            await page.mouse.click(start.x + start.width / 2, start.y + start.height / 2);
            await page.waitForFunction((b) => (window.__bg?.texts().map((t) => t.text).join("|") ?? b) !== b, before, { timeout: 10_000 });
            await frozen();
            const second = await compareToBaseline(page, `${game.folder}/${device.id}/play.png`, tolerance);
            expect(second.ok, second.message).toBe(true);
          }
        } finally {
          await close();
        }
      });
    }
  });
}
