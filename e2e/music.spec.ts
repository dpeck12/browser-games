import { expect, test, type Page } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Background music (issue #156, quality framework line 13): in each of the five games the shared preset starts
 * once play has begun, and goes quiet on mute. The music is generated, so it shows up as a steady stream of new
 * oscillators (it schedules a second ahead); sound effects only create them on actions. The test makes no input
 * after play starts, so growth is the music (a game that crashes on its own, like Ringhop, may add a sound effect or two,
 * which is why the thresholds are a gap, not an exact count).
 */
const GAMES = ["orbit-arcade", "ring-defense", "idle-colony", "light-puzzle", "merge-dock"];
const games = discoverGames().filter((g) => GAMES.includes(g.folder));
const device = selectDevices("desktop")[0] ?? selectDevices()[0]!;

type Hook = { __bg: { view: { area: { x: number; y: number }; scale: number }; texts(): { text: string; x: number; y: number; width: number; height: number }[] } };

async function clickText(page: Page, re: RegExp): Promise<boolean> {
  const texts = await page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height })));
  const t = texts.find((x) => re.test(x.text.trim()));
  if (!t) return false;
  await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
  return true;
}

/** Design coordinates (1280x720) to page pixels, then click. */
async function clickDesign(page: Page, x: number, y: number): Promise<void> {
  const v = await page.evaluate(() => (window as unknown as Hook).__bg.view);
  await page.mouse.click(v.area.x + x * v.scale, v.area.y + y * v.scale);
}

/** Get into play with one or two inputs, then stop touching the game. */
async function startPlay(page: Page, folder: string): Promise<void> {
  await page.waitForTimeout(1200);
  await clickText(page, /^play$|^quick/i);
  await page.waitForTimeout(1500);
  if (folder === "idle-colony") await clickDesign(page, 390, 330); // the first tap on the rock starts play
  if (folder === "light-puzzle") {
    await clickText(page, /^1$/);
    await page.waitForTimeout(1500);
    await clickDesign(page, 744, 300); // the first move starts the level
  }
}

for (const game of games) {
  test(`${game.folder}: music starts in play and goes quiet on mute`, async ({ playwright, browserName }, testInfo) => {
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    try {
      await page.addInitScript(() => {
        const w = window as unknown as { __osc: number };
        w.__osc = 0;
        const proto = (window.BaseAudioContext || window.AudioContext).prototype;
        const orig = proto.createOscillator;
        proto.createOscillator = function (this: BaseAudioContext) {
          w.__osc++;
          return orig.call(this);
        };
      });
      await page.reload({ waitUntil: "load" });
      await page.waitForFunction(() => (window as unknown as { __bg?: { interactives?: unknown } }).__bg?.interactives, null, { timeout: LOAD_TIMEOUT });
      await startPlay(page, game.folder);

      const count = () => page.evaluate(() => (window as unknown as { __osc: number }).__osc);
      await page.waitForTimeout(1500); // let the fade-in and first bars begin
      const a = await count();
      await page.waitForTimeout(3000);
      const b = await count();
      testInfo.annotations.push({ type: "oscillators", description: `${b - a} new in 3 s of play, no input` });
      console.log(`${game.folder}: ${b - a} new oscillators in 3 s of play with no input`);
      // The preset schedules notes a second ahead; at low energy that is a handful of voices every few seconds.
      expect(b - a, "new oscillators in 3 s of play with no input (music)").toBeGreaterThan(5);

      // M mutes everything, music included.
      await page.keyboard.press("KeyM");
      await page.waitForTimeout(1500);
      const c = await count();
      await page.waitForTimeout(3000);
      const d = await count();
      console.log(`${game.folder}: ${d - c} new oscillators in 3 s while muted`);
      expect(d - c, "new oscillators in 3 s while muted").toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });
}
