import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Beam Blend teaches its first level with its own hand card ("Light the lantern") and the Undo and Restart
 * captions, not the shared ghost-hand overlay, so e2e/teach.spec.ts does not cover it (issue #157). This checks
 * that a new player sees them on level 1, and that a player who has seen them does not.
 */
const game = discoverGames().find((g) => g.folder === "light-puzzle");
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

type Hook = { __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[] } };

if (game) {
  for (const [name, seenHints] of [["a new player sees the first-level hints", null], ["a player who has seen them does not", ["goal", "undo", "restart", "loose"]]] as const) {
    test(`light-puzzle: ${name}`, async ({ playwright, browserName }) => {
      const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
      try {
        if (seenHints) {
          await page.addInitScript((hints) => localStorage.setItem("beam-blend:progress-v1", JSON.stringify({ seenHints: hints })), seenHints);
          await page.reload({ waitUntil: "load" });
        }
        await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
        await page.waitForTimeout(1200);
        const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
        const clickText = async (re: RegExp) => {
          const t = (await texts()).find((x) => re.test(x.text));
          if (!t) throw new Error(`no text matching ${re}: ${JSON.stringify((await texts()).map((x) => x.text))}`);
          await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
        };
        // Play goes straight into level 1 (the select screen is for returning players).
        await clickText(/^play$/i);
        await page.waitForTimeout(1800);
        const now = (await texts()).map((t) => t.text);
        const has = (re: RegExp) => now.some((t) => re.test(t));
        if (seenHints) {
          expect(has(/light the lantern/i), "goal card").toBe(false);
          expect(has(/^undo$/i) || has(/^restart$/i), "undo or restart caption").toBe(false);
        } else {
          expect(has(/light the lantern/i), `goal card; texts: ${JSON.stringify(now)}`).toBe(true);
          expect(has(/^undo$/i), "undo caption").toBe(true);
          expect(has(/^restart$/i), "restart caption").toBe(true);
        }
        expect(errors).toEqual([]);
      } finally {
        await close();
      }
    });
  }
}
