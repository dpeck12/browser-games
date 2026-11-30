import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { computeLayout, portraitHeight } from "../games/merge-dock/src/layout";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * #286: Merge Dock's portrait layout (prototype, `?layout=portrait`). On a phone held upright it must start without the
 * "turn your device sideways" screen, fit its text on the screen, and play day 1 for real with the same teaching flow as
 * landscape: Play, merge the two starting crates, deliver to the ship. Positions come from the game's own layout
 * (games/merge-dock/src/layout.ts, `computeLayout`) at the stage height the game reports (#290: the portrait stage is 1280 to
 * 1680 tall with the screen shape); like the landscape spec, a layout change makes the first drag fail loudly.
 */
const device = selectDevices("all").find((d) => d.id === "iphone-15-portrait");

type Hook = { __bg: { blocked: boolean; texts(): { text: string; x: number; y: number; width: number; height: number }[]; view: { designWidth: number; designHeight: number; scale: number; area: { x: number; y: number }; canvas: { width: number; height: number } } } };

test("merge-dock portrait: starts upright, text fits, day 1 plays through merge and delivery", async ({ playwright, browserName }, testInfo) => {
  expect(device, "an iphone-15 portrait device profile").toBeTruthy();
  const { close, page, errors } = await openGame(playwright[browserName], "merge-dock", device!, "?layout=portrait");
  try {
    await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
    await page.waitForTimeout(1200);
    const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
    const has = async (re: RegExp) => (await texts()).some((t) => re.test(t.text));
    const toPage = (d: { x: number; y: number }) =>
      page.evaluate((p) => {
        const v = (window as unknown as Hook).__bg.view;
        return { x: v.area.x + p.x * v.scale, y: v.area.y + p.y * v.scale };
      }, d);

    // The portrait stage (720 wide, as tall as the screen up to 9:21), and no "turn sideways" block.
    const view = await page.evaluate(() => {
      const v = (window as unknown as Hook).__bg.view;
      return { blocked: (window as unknown as Hook).__bg.blocked, w: v.designWidth, h: v.designHeight, canvasW: v.canvas.width, canvasH: v.canvas.height };
    });
    expect({ blocked: view.blocked, w: view.w, h: view.h }, "portrait stage sized to the screen, not blocked").toEqual({ blocked: false, w: 720, h: portraitHeight(view.canvasW, view.canvasH) });
    expect(view.h, "taller than 9:16 on this phone, so the stage grew").toBeGreaterThan(1280);
    // The ship drop zone and the dock for that stage height.
    const geo = computeLayout(true, view.h);
    const SHIP = { x: geo.SHIP_ZONE.x + geo.SHIP_ZONE.w / 2, y: geo.SHIP_ZONE.y + geo.SHIP_ZONE.h / 2 };
    const slotCenter = (i: number) => ({ x: geo.DOCK_X + (i % 4) * 164 + 75, y: geo.DOCK_Y + Math.floor(i / 4) * 164 + 75 });

    // Every text on the title fits the screen width (nothing clipped at the sides).
    for (const t of await texts()) {
      expect(t.x, `"${t.text.slice(0, 30)}" starts on screen`).toBeGreaterThanOrEqual(-1);
      expect(t.x + t.width, `"${t.text.slice(0, 30)}" ends on screen`).toBeLessThanOrEqual(device!.width + 1);
    }

    const play = (await texts()).find((t) => /^play\b/i.test(t.text));
    expect(play, "a Play button on the title screen").toBeTruthy();
    await page.mouse.click(play!.x + play!.width / 2, play!.y + play!.height / 2);
    await expect.poll(() => has(/^Skip$/), { timeout: 10_000, message: "first demo (merge) shows a Skip button" }).toBe(true);

    // Same frame-spacing as the landscape spec: the game samples the pointer once per frame (#264).
    const frames = (n: number) =>
      page.evaluate(
        (count) =>
          new Promise<void>((resolve) => {
            const tick = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)));
            tick(count);
          }),
        n,
      );
    const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const a = await toPage(from);
      const b = await toPage(to);
      await page.mouse.move(a.x, a.y);
      await frames(2);
      await page.mouse.down();
      await frames(3);
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
      await frames(2);
      await page.mouse.move(b.x, b.y);
      await frames(3);
      await page.mouse.up();
      await page.waitForTimeout(400);
    };

    // The two starting crates are in slots 5 and 6; merge 5 onto 6, then deliver the tier-2 crate to the ship.
    await drag(slotCenter(5), slotCenter(6));
    await expect.poll(() => has(/Drag cargo a ship wants onto the ship/i), { timeout: 5000, message: "goal line after the first merge" }).toBe(true);
    // The delivery demo (and its Skip button) only shows once a ship is berthed and a crate fits its order, so this waits for the
    // ship: it arrives about 1.5 s of game time into the day, and on a loaded machine the game clock runs behind the test's.
    await expect.poll(() => has(/^Skip$/), { timeout: 10_000, message: "second demo (delivery) shows a Skip button" }).toBe(true);
    await drag(slotCenter(6), SHIP);
    await expect.poll(() => has(/Drag cargo a ship wants/i), { timeout: 5000, message: "the goal line goes away after the first delivery" }).toBe(false);

    expect(errors, "no page errors").toEqual([]);
  } catch (e) {
    // Keep what the game looked like when a step failed, so a failure can be read without re-running it.
    await testInfo.attach("screen", { body: await page.screenshot(), contentType: "image/png" }).catch(() => {});
    await testInfo.attach("texts", { body: await page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => t.text.replace(/\s+/g, " ")).join("\n")).catch(() => "(unavailable)"), contentType: "text/plain" });
    throw e;
  } finally {
    await close();
  }
});
