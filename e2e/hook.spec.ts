import { expect, test } from "@playwright/test";
import type { BgApi, BgText } from "../packages/core/src/test-hook-types";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { openGame, LOAD_TIMEOUT } from "./helpers";

/**
 * The shared test hook (window.__bg, packages/core/src/test-hook.ts) works in
 * every game that uses @bg/core, and lets a test reach gameplay by tapping a
 * button by its label. Games without core are listed in NO_CORE.
 */
/** Games without the hook. Empty: Wobble Wheels has its own DOM version (games/wobble-wheels/src/test-hook.ts). */
const NO_CORE = new Set<string>();
const START_LABEL = /^(play|start|tap to (play|start)|new game|begin|go)\b/i;

const games = discoverGames().filter((g) => !NO_CORE.has(g.folder));
// Landscape only: portrait phones show the "turn sideways" notice.
const devices = selectDevices().filter((d) => d.orientation === "landscape" && d.spec.group !== "portal").slice(0, 2);

for (const game of games) {
  test.describe(game.folder, () => {
    for (const device of devices) {
      test(`hook and start button on ${device.id}`, async ({ playwright, browserName }) => {
        const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
        try {
          await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(800);

          const first = await page.evaluate(() => {
            const bg = window.__bg as BgApi;
            return { id: bg.gameId, serial: bg.sceneSerial, blocked: bg.blocked, view: bg.view, buttons: bg.interactives(), texts: bg.texts() };
          });
          expect(first.id.length).toBeGreaterThan(0);
          expect(first.blocked, "landscape device must not be blocked").toBe(false);
          expect(first.texts.length, "title screen has text").toBeGreaterThan(0);
          // Tap targets are only reported for games that label their buttons (BUTTON_LABEL);
          // the rest are tracked in the follow-up ticket. Not a failure here.
          test.info().annotations.push({ type: "tap-targets", description: String(first.buttons.length) });
          // Rectangles are page pixels: every button centre must be inside the viewport.
          for (const b of first.buttons) {
            const cx = b.x + b.width / 2;
            const cy = b.y + b.height / 2;
            expect(cx, `${b.label || "icon"} centre x`).toBeGreaterThanOrEqual(0);
            expect(cx).toBeLessThanOrEqual(device.width);
            expect(cy, `${b.label || "icon"} centre y`).toBeGreaterThanOrEqual(0);
            expect(cy).toBeLessThanOrEqual(device.height);
          }

          // Find the start button by its visible text (works for every game, wired or not).
          const start: BgText | undefined = first.texts.find((t) => START_LABEL.test(t.text));
          if (start) {
            await page.mouse.click(start.x + start.width / 2, start.y + start.height / 2);
            // Some games change scene on Play, others swap screens inside one scene. Either way
            // the screen changes: a new scene (counter) or different visible text.
            const sig = (texts: BgText[]) => texts.map((t) => t.text).join("|");
            const before = sig(first.texts);
            await page.waitForFunction(
              ({ serial, before }) => {
                const bg = window.__bg;
                if (!bg) return false;
                return bg.sceneSerial !== serial || bg.texts().map((t) => t.text).join("|") !== before;
              },
              { serial: first.serial, before },
              { timeout: LOAD_TIMEOUT },
            );
            await page.waitForTimeout(500);
          } else {
            test.info().annotations.push({
              type: "no-start-button",
              description: `no text like Play/Start; found: ${first.texts.map((t) => JSON.stringify(t.text)).slice(0, 8).join(", ")}`,
            });
          }
          expect(errors, "console/page/network errors").toEqual([]);
        } finally {
          await close();
        }
      });
    }
  });
}
