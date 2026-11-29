import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Meta layer (#250, #251): a returning player sees the return loop, a new save does not.
 *
 * For each game with a return loop: a new save shows no daily button (the first minute is unchanged), a save that has
 * played before shows the daily button, the button fits on screen and does not overlap other text, and tapping it
 * switches to the daily (the button then offers the way back). GAMES=a,b narrows it.
 */
interface Case {
  folder: string;
  /** localStorage key and value of a save that has played before. */
  save: { key: string; value: unknown };
  daily: RegExp;
  /** Text shown once the daily has been chosen; null when the run starts at once and the daily button is simply gone. */
  inDaily: RegExp | null;
}

const CASES: Case[] = [
  {
    folder: "one-touch",
    save: { key: "gust:progress-v2", value: { unlocked: 1, clearedOnAttempt: { "w1-01": 1 }, attempts: { "w1-01": 1 }, crashes: {} } },
    daily: /^daily flight$/i,
    inDaily: /^back to levels$/i,
  },
  {
    folder: "ragdoll-duel",
    save: { key: "floppy-knights:progress-v1", value: { rival: 1, wins: 1 } },
    daily: /^daily bout$/i,
    inDaily: /^back to ladder$/i,
  },
  {
    folder: "hold-still",
    save: { key: "hold-still:progress", value: { coins: 0, levels: { hp: 0, damage: 0, speed: 0, magnet: 0 }, bestTime: 30, bestKills: 20, runs: 1, wins: 0 } },
    daily: /^daily run$/i,
    inDaily: null,
  },
  // Puzzle set (#251). Saves from before the meta layer count as returning, so the old keys are enough.
  {
    folder: "wet-paint",
    save: { key: "wet-paint:unlocked", value: 1 },
    daily: /^daily board$/i,
    inDaily: /painted/i,
  },
  {
    folder: "block-spin",
    save: { key: "block-spin:best", value: 120 },
    daily: /^daily board$/i,
    inDaily: null,
  },
  {
    folder: "demolition",
    save: { key: "topple-crew:progress-v1", value: { unlocked: 1, stars: { "d1-01": 2 } } },
    daily: /^daily job$/i,
    inDaily: null,
  },
];

const wanted = process.env.GAMES;
const available = new Set(discoverGames(wanted && wanted !== "all" ? wanted : undefined).map((g) => g.folder));
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

type Rect = { text: string; x: number; y: number; width: number; height: number };
type Hook = { __bg: { texts(): Rect[]; view: { canvas: { x: number; y: number; width: number; height: number } } } };

for (const c of CASES.filter((k) => available.has(k.folder))) {
  for (const returning of [false, true]) {
    test(`${c.folder}: ${returning ? "a returning player sees the daily" : "a new save does not"}`, async ({ playwright, browserName }) => {
      const { close, page, errors } = await openGame(playwright[browserName], c.folder, device, "");
      try {
        if (returning) {
          await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [c.save.key, JSON.stringify(c.save.value)]);
          await page.reload({ waitUntil: "load" });
        }
        await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
        await page.waitForTimeout(1500);
        const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
        const find = async (re: RegExp) => (await texts()).find((t) => re.test(t.text));

        const daily = await find(c.daily);
        if (!returning) {
          expect(daily, "no daily button on a new save").toBeUndefined();
          expect(errors, "console and page errors").toEqual([]);
          return;
        }
        expect(daily, `daily button (texts: ${JSON.stringify((await texts()).map((t) => t.text).slice(0, 14))})`).toBeDefined();
        // It is on the canvas and clear of every other text.
        const canvas = await page.evaluate(() => (window as unknown as Hook).__bg.view.canvas);
        const d = daily!;
        expect(d.x).toBeGreaterThanOrEqual(canvas.x);
        expect(d.x + d.width).toBeLessThanOrEqual(canvas.x + canvas.width);
        expect(d.y + d.height).toBeLessThanOrEqual(canvas.y + canvas.height);
        for (const t of await texts()) {
          if ((t.text === d.text && t.x === d.x && t.y === d.y) || t.text === "" || t.width === 0) continue;
          const overlap = d.x < t.x + t.width && t.x < d.x + d.width && d.y < t.y + t.height && t.y < d.y + d.height;
          expect(overlap, `"${t.text}" overlaps the daily button`).toBe(false);
        }

        await page.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
        await page.waitForTimeout(900);
        const after = `after the tap (texts: ${JSON.stringify((await texts()).map((t) => t.text).slice(0, 14))})`;
        if (c.inDaily) expect(await find(c.inDaily), after).toBeDefined();
        else expect(await find(c.daily), after).toBeUndefined();
        expect(errors, "console and page errors").toEqual([]);
      } finally {
        await close();
      }
    });
  }
}
