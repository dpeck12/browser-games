import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { END_RE, frames, pickSeed, randomAction, rng, RETRY_RE, START_RE, tapText, texts } from "./bot";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Autoplay harness (issue #202). A bot drives the real built game through its real input until a run ends, then taps
 * retry and checks a second run starts. This tests the wiring the sim bots cannot: input, scene changes, end screen, retry.
 *
 * Driver, in order of preference:
 *  1. `window.__bg.autoplay.step()` when a game provides one (see test-hook-types.ts): presses where its sim bot says.
 *  2. The generic monkey bot (bot.ts): random taps, drags and keys inside the play area.
 *
 * Per game it asserts: Play is reachable, the screen changes after input, no console or page errors, the render loop
 * runs, and (for games in AUTOPLAY_MUST_END, a comma list or "*"; default merge-dock, the only game with a wired bot) an end screen is reached within AUTOPLAY_SECONDS and
 * retry starts a new run. Other games are endless or need skilled input; they only have to stay alive and show change.
 *
 * Needs a build with the hook: npm run build:display.
 */
const SECONDS = Number(process.env.AUTOPLAY_SECONDS ?? 90);

const MUST_END = new Set<string>((process.env.AUTOPLAY_MUST_END ?? "merge-dock").split(",").filter(Boolean));

const device = selectDevices(process.env.AUTOPLAY_DEVICE ?? "iphone-15").find((d) => d.orientation === "landscape")!;
const games = discoverGames();

if (games.length === 0) {
  test("games are built", () => {
    throw new Error("No games/*/dist found. Run `npm run build:display` first.");
  });
}

for (const game of games) {
  const seed = pickSeed(game.folder);
  test(`${game.folder}: bot plays to the end and retries`, async ({ playwright, browserName }) => {
    test.setTimeout((SECONDS + 180) * 1000);
    const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
    const rand = rng(seed);
    const log: string[] = [];
    const fail = (msg: string) => `${msg}\n  seed ${seed}, replay: MONKEY_SEED=${process.env.MONKEY_SEED} GAMES=${game.folder} npm run test:autoplay\n  log: ${log.slice(-10).join(" | ")}`;
    try {
      await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
      await page.waitForTimeout(800);

      const signature = async () => (await texts(page)).map((t) => t.text).join("|");
      const startSig = await signature();
      let started = false;
      let runsEnded = 0;
      let retriedOk = false;
      let changed = false;
      const end = Date.now() + SECONDS * 1000;

      while (Date.now() < end) {
        const now = await texts(page);
        const flat = now.map((t) => t.text.replace(/\s+/g, " ").trim());
        const onEndScreen = flat.some((t) => END_RE.test(t)) && flat.some((t) => RETRY_RE.test(t));

        if (onEndScreen) {
          runsEnded++;
          log.push(`end screen #${runsEnded}: ${flat.slice(0, 6).join(" / ")}`);
          const before = await page.evaluate(() => window.__bg?.sceneSerial ?? 0);
          const beforeSig = await signature();
          await tapText(page, RETRY_RE);
          await page.waitForTimeout(1500);
          const after = await page.evaluate(() => window.__bg?.sceneSerial ?? 0);
          const afterSig = await signature();
          // Retry is fine if a new scene started or the visible text changed (some games swap screens inside one scene).
          retriedOk ||= after !== before || afterSig !== beforeSig;
          if (runsEnded >= 2) break;
          continue;
        }

        if (!started && (await tapText(page, START_RE))) {
          started = true;
          log.push("tapped start");
          await page.waitForTimeout(600);
          continue;
        }
        // Intro cards and demos: dismiss them.
        if (await tapText(page, /^(skip|got it|ok)\b/i)) {
          await page.waitForTimeout(300);
          continue;
        }

        const step = await page.evaluate(() => window.__bg?.autoplay?.step() ?? null);
        if (step) {
          await page.mouse.move(step.x, step.y);
          await page.mouse.down();
          if (step.toX !== undefined && step.toY !== undefined) await page.mouse.move(step.toX, step.toY, { steps: 6 });
          await page.waitForTimeout(step.hold ?? 40);
          await page.mouse.up();
        } else {
          await randomAction(page, rand, { allowDisruptions: false, base: { width: device.width, height: device.height } });
        }
        await page.waitForTimeout(40 + rand() * 100);
        if (!changed && (await signature()) !== startSig) changed = true;
        expect(errors, fail("page or console error")).toEqual([]);
      }

      const f1 = await frames(page);
      await page.waitForTimeout(700);
      const f2 = await frames(page);
      if (f1 !== null && f2 !== null) expect(f2 - f1, fail("render loop frozen")).toBeGreaterThan(3);
      expect(changed || runsEnded > 0, fail(`the screen never changed after input (still "${startSig.slice(0, 80)}")`)).toBe(true);
      if (MUST_END.has(game.folder) || MUST_END.has("*")) {
        expect(runsEnded, fail(`no end screen within ${SECONDS}s`)).toBeGreaterThan(0);
        expect(retriedOk, fail("retry did not start a new run")).toBe(true);
      }
      expect(errors, fail("page or console error")).toEqual([]);
      test.info().annotations.push({ type: "autoplay", description: `${runsEnded} run(s) ended, retry ${retriedOk ? "ok" : "not seen"}` });
    } finally {
      await close();
    }
  });
}
