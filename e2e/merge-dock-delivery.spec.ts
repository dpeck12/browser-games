import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * #193 / Playgama rule 3.1.3: the first-run tutorial must teach the goal, not only the controls. Merge Dock's day 1
 * demos a merge, and after that merge it must show a goal line and a second ghost-hand demo that drags the cargo onto
 * the ship. This plays day 1 for real: Play, merge the two starting crates, see the delivery lesson, deliver, and see
 * the lesson go away. Slot and ship positions are the game's own layout constants (games/merge-dock/src/render.ts).
 */
const device = selectDevices().find((d) => d.id === "iphone-15-landscape") ?? selectDevices()[0]!;

// Design-space geometry copied from render.ts: slot centre i, and the ship drop zone. If the layout changes, the
// test fails loudly at the first drag, which is the point of keeping it next to the game.
const SHIP = { x: 30 + 470 / 2, y: 150 + 520 / 2 };
/** Slot i centre: 4 columns of 150 with a 14 gap, dock origin (548, 168). */
const slotCenter = (i: number) => ({ x: 548 + (i % 4) * 164 + 75, y: 168 + Math.floor(i / 4) * 164 + 75 });

type Hook = { __bg: { texts(): { text: string; x: number; y: number; width: number; height: number }[]; view: { scale: number; area: { x: number; y: number } } } };

test("merge-dock: day 1 teaches the merge, then delivering to a ship, then stops", async ({ playwright, browserName }) => {
  const { close, page, errors } = await openGame(playwright[browserName], "merge-dock", device);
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

    // Start day 1.
    const play = (await texts()).find((t) => /^play\b/i.test(t.text));
    expect(play, "a Play button on the title screen").toBeTruthy();
    await page.mouse.click(play!.x + play!.width / 2, play!.y + play!.height / 2);

    // Lesson 1: merge. The skippable demo and the merge hint show.
    await expect.poll(() => has(/^Skip$/), { timeout: 10_000, message: "first demo (merge) shows a Skip button" }).toBe(true);

    // Day 1 starts with two tier-1 crates in slots 5 and 6 (second row); slots 0 and 3 are locked. Merging 5 onto 6 leaves the tier-2 crate in 6.
    // The game samples the pointer once per frame (packages/core input.ts). Playwright fires press, moves and release
    // within a millisecond or two, so on a loaded machine the whole drag lands inside one frame: the press is then read
    // at the drop point, not on the crate, and nothing is picked up (#264). Let a couple of frames pass at each stage,
    // as a finger would.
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

    expect(await has(/Drag cargo a ship wants/i), "the delivery lesson must not show before the merge").toBe(false);
    await drag(slotCenter(5), slotCenter(6));

    // Lesson 2: deliver. A goal line names the ship, and a second demo is up.
    await expect.poll(() => has(/Drag cargo a ship wants onto the ship/i), { timeout: 5000, message: "goal line after the first merge" }).toBe(true);
    await expect.poll(() => has(/^Skip$/), { timeout: 5000, message: "second demo (delivery) shows a Skip button" }).toBe(true);

    // Deliver the merged crate (it sits in the slot the first crate was dropped on).
    await drag(slotCenter(6), SHIP);
    await expect.poll(() => has(/Drag cargo a ship wants/i), { timeout: 5000, message: "the goal line goes away after the first delivery" }).toBe(false);

    expect(errors, "no page errors").toEqual([]);
  } finally {
    await close();
  }
});
