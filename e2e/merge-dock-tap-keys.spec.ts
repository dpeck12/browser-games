import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * #308: Merge Dock plays without dragging. Day 1 starts with two tier-1 crates in slots 5 and 6. Merging them is what the
 * first lesson waits for, and the delivery goal line ("Drag cargo a ship wants onto the ship") appears right after it, so that
 * text is the proof the merge happened. One test does it with taps, one with the keyboard (arrows, Enter, D).
 * Geometry is the landscape layout of render.ts and layout.ts, as in merge-dock-delivery.spec.ts.
 */
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;
const SHIP = { x: 30 + 470 / 2, y: 150 + 520 / 2 };
const slotCenter = (i: number) => ({ x: 548 + (i % 4) * 164 + 75, y: 168 + Math.floor(i / 4) * 164 + 75 });

type Hook = { __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[]; view: { scale: number; area: { x: number; y: number } } } };

async function start(playwright: Parameters<typeof openGame>[0]) {
  const game = await openGame(playwright, "merge-dock", device);
  const { page } = game;
  await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
  await page.waitForTimeout(1200);
  const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
  const has = async (re: RegExp) => (await texts()).some((t) => re.test(t.text));
  const toPage = (d: { x: number; y: number }) =>
    page.evaluate((p) => {
      const v = (window as unknown as Hook).__bg.view;
      return { x: v.area.x + p.x * v.scale, y: v.area.y + p.y * v.scale };
    }, d);
  const frames = (n: number) =>
    page.evaluate(
      (count) =>
        new Promise<void>((resolve) => {
          const tick = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)));
          tick(count);
        }),
      n,
    );
  // A tap: press and release in place, a few frames apart, like a finger.
  const tapAt = async (d: { x: number; y: number }) => {
    const a = await toPage(d);
    await page.mouse.move(a.x, a.y);
    await frames(2);
    await page.mouse.down();
    await frames(3);
    await page.mouse.up();
    await frames(4);
  };
  const press = async (key: string) => {
    await page.keyboard.press(key);
    await frames(3);
  };
  const play = (await texts()).find((t) => /^play\b/i.test(t.text));
  expect(play, "a Play button on the title screen").toBeTruthy();
  await page.mouse.click(play!.x + play!.width / 2, play!.y + play!.height / 2);
  await expect.poll(() => has(/^Skip$/), { timeout: 10_000 }).toBe(true);
  return { ...game, has, tapAt, press };
}

test("merge-dock: tap a crate, tap its twin to merge, tap the ship to deliver", async ({ playwright, browserName }) => {
  const { close, errors, has, tapAt } = await start(playwright[browserName]);
  try {
    expect(await has(/Drag cargo a ship wants/i)).toBe(false);
    await tapAt(slotCenter(5));
    expect(await has(/Drag cargo a ship wants/i), "selecting alone does not merge").toBe(false);
    await tapAt(slotCenter(6));
    await expect.poll(() => has(/Drag cargo a ship wants onto the ship/i), { timeout: 5000, message: "tap-tap merged the crates" }).toBe(true);
    // The second demo (deliver) only shows once a ship is berthed and wants the crate.
    await expect.poll(() => has(/^Skip$/), { timeout: 5000, message: "a ship is in and wants the merged crate" }).toBe(true);
    await tapAt(slotCenter(6));
    await tapAt(SHIP);
    await expect.poll(() => has(/Drag cargo a ship wants/i), { timeout: 5000, message: "tap crate, tap ship delivered it" }).toBe(false);
    expect(errors, "no page errors").toEqual([]);
  } finally {
    await close();
  }
});

test("merge-dock: arrows and Enter pick up and merge, D delivers", async ({ playwright, browserName }) => {
  const { close, errors, has, press } = await start(playwright[browserName]);
  try {
    await press("ArrowRight"); // first key press only shows the cursor, on the first crate (slot 5)
    await press("Enter"); // select slot 5
    await press("ArrowRight"); // cursor to slot 6
    await press("Enter"); // merge 5 onto 6
    await expect.poll(() => has(/Drag cargo a ship wants onto the ship/i), { timeout: 5000, message: "keyboard merge" }).toBe(true);
    // The second demo (deliver) only shows once a ship is berthed and wants the crate.
    await expect.poll(() => has(/^Skip$/), { timeout: 5000, message: "a ship is in and wants the merged crate" }).toBe(true);
    await press("D"); // cursor is on slot 6, which holds the merged crate: send it to the ship
    await expect.poll(() => has(/Drag cargo a ship wants/i), { timeout: 5000, message: "D delivered it" }).toBe(false);
    expect(errors, "no page errors").toEqual([]);
  } finally {
    await close();
  }
});
