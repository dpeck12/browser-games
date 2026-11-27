import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { contentShare, frames, rng, START_RE, tapText, randomAction } from "./bot";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Save robustness, real games (issue #201). Each game is opened with storage in a bad state and must still reach the
 * title screen, start, and take a few seconds of play with no page error and a running render loop.
 *
 * The unit side (packages/core/src/storage.test.ts) proves SafeStorage itself never throws. This proves every game
 * actually goes through it, and that its own save-loading code copes with what comes back.
 *
 * The init script runs before the game's first line, so even a game that reads storage at import time is covered.
 */
type Mode = { name: string; script: () => void };

const MODES: Mode[] = [
  {
    name: "localStorage access throws (cookies blocked)",
    script: () => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      });
    },
  },
  {
    name: "localStorage is missing",
    script: () => {
      Object.defineProperty(window, "localStorage", { configurable: true, value: undefined });
    },
  },
  {
    name: "writes throw (quota full)",
    script: () => {
      Storage.prototype.setItem = () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      };
    },
  },
  {
    name: "reads throw",
    script: () => {
      Storage.prototype.getItem = () => {
        throw new DOMException("denied", "SecurityError");
      };
    },
  },
  {
    name: "garbage JSON in every save",
    script: () => {
      const garbage = ["{not json", "", "undefined", "[1,2", "{'a':1}", "<html>", "\u0000"];
      let i = 0;
      Storage.prototype.getItem = function () {
        return garbage[i++ % garbage.length]!;
      };
    },
  },
  {
    name: "valid JSON of the wrong type in every save",
    script: () => {
      const wrong = ["null", "123", '"text"', "true", "[]", "[1,2,3]"];
      let i = 0;
      Storage.prototype.getItem = function () {
        return wrong[i++ % wrong.length]!;
      };
    },
  },
  {
    name: "saves with fields missing or from an older schema",
    script: () => {
      // An empty object has every field missing; the others look like old versions that kept different names.
      const old = ["{}", '{"v":0}', '{"version":1,"best":"7"}', '{"best":null,"coins":-5,"level":99999999}', '{"seenHints":"x","stars":{}}'];
      let i = 0;
      Storage.prototype.getItem = function () {
        return old[i++ % old.length]!;
      };
    },
  },
];

const device = selectDevices(process.env.SAVES_DEVICE ?? "iphone-15").find((d) => d.orientation === "landscape")!;
const games = discoverGames();

if (games.length === 0) {
  test("games are built", () => {
    throw new Error("No games/*/dist found. Run `npm run build:display` first.");
  });
}

for (const game of games) {
  test.describe(game.folder, () => {
    for (const mode of MODES) {
      test(mode.name, async ({ playwright, browserName }) => {
        test.setTimeout(150_000);
        const { close, page, errors } = await openGame(playwright[browserName], game.folder, device, "", { init: mode.script });
        try {
          await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(800);
          expect(errors, "errors while loading").toEqual([]);

          // Title screen is up. Start and play a few seconds with light input.
          for (let i = 0; i < 3; i++) if (await tapText(page, START_RE)) await page.waitForTimeout(500);
          const rand = rng(7);
          for (let i = 0; i < 12; i++) {
            await randomAction(page, rand, { allowDisruptions: false, base: { width: device.width, height: device.height } });
            await page.waitForTimeout(150);
          }
          const f1 = await frames(page);
          await page.waitForTimeout(800);
          const f2 = await frames(page);
          if (f1 !== null && f2 !== null) expect(f2 - f1, "render loop running").toBeGreaterThan(5);
          expect(await contentShare(page), "screen not blank").toBeGreaterThan(0.002);
          expect(errors, "errors while playing").toEqual([]);
        } finally {
          await close();
        }
      });
    }
  });
}
