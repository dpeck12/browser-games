import { expect, test, type Page } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Dead Air (#245): plays the real build through its test hook (`window.__deadAir`, present in non-portal builds only).
 * A new save shows one Play button; a returning save shows Daily Broadcast, Quick 10 and Stations; a Go live run ends
 * after three misses; a Daily Broadcast of ten right answers scores and offers Share; the second attempt is practice;
 * Home from the pause menu returns to the title.
 */
const game = discoverGames().find((g) => g.folder === "dead-air");
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

type Hook = {
  __deadAir: { mode(): string; correctPad(): number; score(): number; count(): number; lives(): number };
  __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[] };
};

const RETURNING_SAVE = JSON.stringify({
  v: 1,
  streak: { count: 1, best: 1, last: "2026-11-01", grace: 0 },
  daily: { day: "", done: false, best: 0 },
  reward: { last: "", total: 0 },
  collected: [],
  stats: { points: 500 },
  unlocked: [],
  history: [{ day: "2026-11-01", score: 500 }],
});

async function texts(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => t.text.replace(/\s+/g, " ").trim()));
}

async function clickText(page: Page, re: RegExp): Promise<void> {
  const t = (await page.evaluate(() => (window as unknown as Hook).__bg.texts().map((x) => ({ text: x.text.replace(/\s+/g, " ").trim(), x: x.x, y: x.y, width: x.width, height: x.height })))).find((x) => re.test(x.text));
  if (!t) throw new Error(`no text matching ${re}: ${JSON.stringify(await texts(page))}`);
  await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
}

const mode = (page: Page): Promise<string> => page.evaluate(() => (window as unknown as Hook).__deadAir.mode());

async function waitMode(page: Page, want: string): Promise<void> {
  await expect.poll(() => mode(page), { timeout: 10_000, message: `waiting for mode ${want}` }).toBe(want);
}

/** From the card: pick Safe with the keyboard, then answer right or wrong with the keyboard. */
async function answer(page: Page, right: boolean): Promise<void> {
  await waitMode(page, "card");
  await page.keyboard.press("Digit1");
  await waitMode(page, "question");
  const pad = await page.evaluate(() => (window as unknown as Hook).__deadAir.correctPad());
  await page.keyboard.press(`Digit${(right ? pad : (pad + 1) % 4) + 1}`);
  await waitMode(page, "reveal");
  // Tap through the reveal after the half second guard.
  await page.waitForTimeout(600);
  await page.keyboard.press("Space");
}

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as Partial<Hook>).__deadAir && (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
  await page.waitForTimeout(900);
}

if (game) {
  test("dead-air: a new save shows only Play", async ({ playwright, browserName }) => {
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await ready(page);
      const now = await texts(page);
      expect(now.some((t) => /^play$/i.test(t))).toBe(true);
      expect(now.some((t) => /^(daily broadcast|quick 10|stations)$/i.test(t))).toBe(false);
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });

  test("dead-air: Go live ends after three misses, then Play again starts a new run", async ({ playwright, browserName }) => {
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await ready(page);
      await clickText(page, /^play$/i);
      // The first run teaches with a ghost hand: skip it so keys are not swallowed.
      await waitMode(page, "card");
      const skip = (await texts(page)).some((t) => /^skip$/i.test(t));
      if (skip) await clickText(page, /^skip$/i);
      await answer(page, true);
      await answer(page, true);
      expect(await page.evaluate(() => (window as unknown as Hook).__deadAir.score())).toBeGreaterThan(200);
      for (let i = 0; i < 3; i++) await answer(page, false);
      await waitMode(page, "over");
      const over = await texts(page);
      expect(over.some((t) => /off air/i.test(t))).toBe(true);
      expect(over.some((t) => /5 questions live/i.test(t))).toBe(true);
      await page.waitForTimeout(600); // the result screen ignores taps for the first 0.4 s
      await clickText(page, /^play again$/i);
      await waitMode(page, "card");
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });

  test("dead-air: the daily scores once, offers Share, and the second attempt is practice", async ({ playwright, browserName }) => {
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await page.evaluate((save) => {
        localStorage.setItem("dead-air:meta", save);
        localStorage.setItem("dead-air:taught:first-question", "true");
      }, RETURNING_SAVE);
      await page.reload({ waitUntil: "load" });
      await ready(page);
      const title = await texts(page);
      expect(title.some((t) => /^daily broadcast$/i.test(t)), JSON.stringify(title)).toBe(true);
      expect(title.some((t) => /^quick 10$/i.test(t))).toBe(true);
      expect(title.some((t) => /^stations$/i.test(t))).toBe(true);

      await clickText(page, /^daily broadcast$/i);
      for (let i = 0; i < 10; i++) await answer(page, true);
      await waitMode(page, "over");
      const first = await texts(page);
      expect(first.some((t) => /10 of 10 right/i.test(t)), JSON.stringify(first)).toBe(true);
      expect(first.some((t) => /^share$/i.test(t))).toBe(true);
      expect(first.some((t) => /perfect quick 10|daily streak/i.test(t))).toBe(true);

      await page.waitForTimeout(600); // the result screen ignores taps for the first 0.4 s
      await clickText(page, /^play again$/i);
      for (let i = 0; i < 10; i++) await answer(page, true);
      await waitMode(page, "over");
      const second = await texts(page);
      expect(second.some((t) => /practice round/i.test(t)), JSON.stringify(second)).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });

  test("dead-air: Home from the pause menu leaves the run", async ({ playwright, browserName }) => {
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await ready(page);
      await clickText(page, /^play$/i);
      await waitMode(page, "card");
      await page.keyboard.press("KeyP");
      await waitMode(page, "paused");
      expect((await texts(page)).some((t) => /^resume$/i.test(t))).toBe(true);
      await clickText(page, /^home$/i);
      await waitMode(page, "title");
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });
}
