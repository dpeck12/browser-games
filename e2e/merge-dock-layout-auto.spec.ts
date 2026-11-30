import { expect, test, type Page } from "@playwright/test";
import { selectDevices } from "./devices";
import { LOAD_TIMEOUT, openGame } from "./helpers";
import { computeLayout, portraitHeight } from "../games/merge-dock/src/layout";

/**
 * #290: Merge Dock follows the screen. `?layout=auto` picks portrait or landscape from the window and switches live when the
 * phone is turned; the day is kept (and paused); a tall phone is filled (no bars); with no option the build default applies, and the
 * default is landscape (plus the rotate screen), so a portal bundle is unchanged. Geometry comes from the game's own
 * `computeLayout` at the stage height the game reports, so a layout change fails the first drag loudly.
 */
const phone = selectDevices("all").find((d) => d.id === "iphone-15-portrait")!;

type View = { designWidth: number; designHeight: number; viewWidth: number; scale: number; area: { x: number; y: number; width: number; height: number }; canvas: { x: number; y: number; width: number; height: number } };
type Hook = { __bg: { blocked: boolean; texts(): { text: string; x: number; y: number; width: number; height: number }[]; view: View } };

const ready = (page: Page) => page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
const texts = (page: Page) => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));
const has = async (page: Page, re: RegExp) => (await texts(page)).some((t) => re.test(t.text));
const view = (page: Page) => page.evaluate(() => ({ ...(window as unknown as Hook).__bg.view, blocked: (window as unknown as Hook).__bg.blocked }));
const toPage = (page: Page, d: { x: number; y: number }) =>
  page.evaluate((p) => {
    const v = (window as unknown as Hook).__bg.view;
    return { x: v.area.x + p.x * v.scale, y: v.area.y + p.y * v.scale };
  }, d);
const frames = (page: Page, n: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const tick = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)));
        tick(count);
      }),
    n,
  );
const slotAt = (l: ReturnType<typeof computeLayout>, i: number) => ({ x: l.DOCK_X + (i % 4) * 164 + 75, y: l.DOCK_Y + Math.floor(i / 4) * 164 + 75 });
const shipAt = (l: ReturnType<typeof computeLayout>) => ({ x: l.SHIP_ZONE.x + l.SHIP_ZONE.w / 2, y: l.SHIP_ZONE.y + l.SHIP_ZONE.h / 2 });

/** The layout the game should be showing right now, from the stage size it reports. */
async function layoutNow(page: Page) {
  const v = await view(page);
  expect(v.designWidth === 720 || v.designWidth === 1280, "a known stage width").toBe(true);
  return computeLayout(v.designWidth === 720, v.designHeight);
}

async function press(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, release = true) {
  const a = await toPage(page, from);
  const b = await toPage(page, to);
  await page.mouse.move(a.x, a.y);
  await frames(page, 2);
  await page.mouse.down();
  await frames(page, 3);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await frames(page, 2);
  await page.mouse.move(b.x, b.y);
  await frames(page, 3);
  if (release) {
    await page.mouse.up();
    await page.waitForTimeout(400);
  }
}

async function clickText(page: Page, re: RegExp) {
  const t = (await texts(page)).find((x) => re.test(x.text));
  expect(t, `a "${re}" button`).toBeTruthy();
  await page.mouse.click(t!.x + t!.width / 2, t!.y + t!.height / 2);
}

/** True when the pixel at css (x, y) of the page screenshot is within `tol` of the colour (r, g, b). */
async function pixelsNear(page: Page, points: { x: number; y: number }[], rgb: [number, number, number], tol: number): Promise<boolean[]> {
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(
    async ({ png, points, rgb, tol }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const k = img.width / window.innerWidth;
      // A plain canvas, not OffscreenCanvas: the webkit build Playwright ships has no OffscreenCanvas.
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      return points.map((p) => {
        const d = g.getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data;
        return Math.abs(d[0]! - rgb[0]) + Math.abs(d[1]! - rgb[1]) + Math.abs(d[2]! - rgb[2]) <= tol;
      });
    },
    { png, points, rgb, tol },
  );
}

test("merge-dock ?layout=auto: turning the phone switches the layout, pauses the day and keeps the crates", async ({ playwright, browserName }, testInfo) => {
  const { close, page, errors } = await openGame(playwright[browserName], "merge-dock", phone, "?layout=auto");
  try {
    await ready(page);
    await page.waitForTimeout(1200);

    // Held upright: the portrait stage, no rotate screen.
    let v = await view(page);
    expect([v.blocked, v.designWidth, v.designHeight], "portrait stage, not blocked").toEqual([false, 720, portraitHeight(v.canvas.width, v.canvas.height)]);
    const upright = await layoutNow(page);

    await clickText(page, /^play\b/i);
    await expect.poll(() => has(page, /^Skip$/), { timeout: 10_000, message: "first demo (merge) shows a Skip button" }).toBe(true);
    // Merge the two starting crates (slots 5 and 6): slot 6 now holds a tier-2 crate. Then the ship berths and its delivery demo shows.
    await press(page, slotAt(upright, 5), slotAt(upright, 6));
    await expect.poll(() => has(page, /Drag cargo a ship wants onto the ship/i), { timeout: 5000, message: "goal line after the first merge" }).toBe(true);
    await expect.poll(() => has(page, /^Skip$/), { timeout: 10_000, message: "second demo (delivery) shows a Skip button" }).toBe(true);
    expect(await has(page, /Ship 1 of/), "day header shows the ship count").toBe(true);

    // Pick the tier-2 crate up and hold it, then turn the phone sideways while it is in the hand.
    await press(page, slotAt(upright, 6), shipAt(upright), false);
    await page.setViewportSize({ width: phone.height, height: phone.width });
    await expect.poll(async () => (await view(page)).designWidth, { timeout: 5000, message: "landscape stage after turning" }).toBe(1280);
    await page.mouse.up();
    v = await view(page);
    expect([v.blocked, v.designWidth, v.designHeight], "landscape stage, not blocked").toEqual([false, 1280, 720]);
    // The day is paused (nothing lost while the layout changed), and the menu is laid out on the new stage.
    await expect.poll(() => has(page, /^Paused$/), { timeout: 5000, message: "rotation pauses the day" }).toBe(true);
    for (const t of await texts(page)) expect(t.x + t.width, `"${t.text.slice(0, 30)}" ends on screen`).toBeLessThanOrEqual(v.canvas.x + v.canvas.width + 1);
    await page.waitForTimeout(500);
    expect(await has(page, /^Paused$/), "still paused: the released crate did not deliver").toBe(true);

    // Resume in landscape: the tier-2 crate is still in slot 6 (the drag was cancelled, not lost), so the landscape delivery works.
    const side = await layoutNow(page);
    expect(side.portrait).toBe(false);
    await clickText(page, /^resume$/i);
    await expect.poll(() => has(page, /^Paused$/), { timeout: 5000 }).toBe(false);
    expect(await has(page, /Drag cargo a ship wants/i), "goal line carried over the rotation").toBe(true);
    await expect.poll(() => has(page, /^Skip$/), { timeout: 10_000, message: "delivery demo resumes in landscape" }).toBe(true);
    await press(page, slotAt(side, 6), shipAt(side));
    await expect.poll(() => has(page, /Drag cargo a ship wants/i), { timeout: 5000, message: "delivered from the same slot after rotating: the crate was kept" }).toBe(false);

    // Turn back upright: portrait again, paused again, and Resume works.
    await page.setViewportSize({ width: phone.width, height: phone.height });
    await expect.poll(async () => (await view(page)).designWidth, { timeout: 5000 }).toBe(720);
    await expect.poll(() => has(page, /^Paused$/), { timeout: 5000, message: "turning back pauses again" }).toBe(true);
    await clickText(page, /^resume$/i);
    await expect.poll(() => has(page, /^Paused$/), { timeout: 5000 }).toBe(false);
    expect(await has(page, /Ship 2 of/), "header is back, and the delivered ship was counted").toBe(true);

    expect(errors, "no page errors").toEqual([]);
  } catch (e) {
    await testInfo.attach("screen", { body: await page.screenshot(), contentType: "image/png" }).catch(() => {});
    await testInfo.attach("texts", { body: (await texts(page).catch(() => [])).map((t) => t.text).join("\n"), contentType: "text/plain" });
    throw e;
  } finally {
    await close();
  }
});

test("merge-dock ?layout=auto: rotating on the title screen lays the title out again", async ({ playwright, browserName }) => {
  const { close, page, errors } = await openGame(playwright[browserName], "merge-dock", phone, "?layout=auto");
  try {
    await ready(page);
    await page.waitForTimeout(1200);
    for (const [w, h, stageW] of [[phone.height, phone.width, 1280], [phone.width, phone.height, 720]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await expect.poll(async () => (await view(page)).designWidth, { timeout: 5000 }).toBe(stageW);
      await page.waitForTimeout(300);
      const v = await view(page);
      // Every title text is on the canvas, and the Play button is inside it.
      const ts = await texts(page);
      expect(ts.some((t) => /^play\b/i.test(t.text)), `a Play button at ${w}x${h}`).toBe(true);
      for (const t of ts) {
        expect(t.x, `"${t.text.slice(0, 30)}" starts on screen at ${w}x${h}`).toBeGreaterThanOrEqual(v.canvas.x - 1);
        expect(t.x + t.width, `"${t.text.slice(0, 30)}" ends on screen at ${w}x${h}`).toBeLessThanOrEqual(v.canvas.x + v.canvas.width + 1);
        expect(t.y + t.height, `"${t.text.slice(0, 30)}" ends above the bottom at ${w}x${h}`).toBeLessThanOrEqual(v.canvas.y + v.canvas.height + 1);
      }
    }
    expect(errors, "no page errors").toEqual([]);
  } finally {
    await close();
  }
});

test("merge-dock: forced options, and the default with no option is landscape with the rotate screen", async ({ playwright, browserName }) => {
  // No option: today's behaviour (the build default is unset, so landscape): upright shows the rotate screen.
  const plain = await openGame(playwright[browserName], "merge-dock", phone, "");
  try {
    await ready(plain.page);
    await plain.page.waitForTimeout(800);
    const v = await view(plain.page);
    expect([v.blocked, v.designWidth, v.designHeight], "no option: landscape stage, rotate screen upright").toEqual([true, 1280, 720]);
    expect(plain.errors).toEqual([]);
  } finally {
    await plain.close();
  }
  // ?layout=landscape forces landscape, also upright.
  const land = await openGame(playwright[browserName], "merge-dock", phone, "?layout=landscape");
  try {
    await ready(land.page);
    await land.page.waitForTimeout(800);
    const v = await view(land.page);
    expect([v.blocked, v.designWidth, v.designHeight], "?layout=landscape").toEqual([true, 1280, 720]);
    // It also stays landscape when the phone is laid on its side.
    await land.page.setViewportSize({ width: phone.height, height: phone.width });
    await land.page.waitForTimeout(600);
    expect([(await view(land.page)).blocked, (await view(land.page)).designWidth]).toEqual([false, 1280]);
  } finally {
    await land.close();
  }
  // ?layout=portrait forces portrait, also on a landscape screen (letterboxed to the 9:16 stage).
  const port = await openGame(playwright[browserName], "merge-dock", phone, "?layout=portrait", { viewport: { width: phone.height, height: phone.width } });
  try {
    await ready(port.page);
    await port.page.waitForTimeout(800);
    const v = await view(port.page);
    expect([v.blocked, v.designWidth, v.designHeight], "?layout=portrait on a wide screen").toEqual([false, 720, 1280]);
    expect(v.area.width, "letterboxed, so the stage is narrower than the canvas").toBeLessThan(v.canvas.width);
  } finally {
    await port.close();
  }
});

/** Page background (theme bg) shows in any bar. The stage's bottom edge is planks, which are nothing like it. */
const BAR_COLOUR: [number, number, number] = [0xc0, 0xee, 0xfa];

for (const [w, h] of [[393, 932], [360, 800], [412, 915]] as const) {
  test(`merge-dock portrait: a tall phone (${w}x${h}) is filled, with no bars`, async ({ playwright, browserName }) => {
    for (const q of ["?layout=auto", "?layout=portrait"]) {
      const { close, page, errors } = await openGame(playwright[browserName], "merge-dock", phone, q, { viewport: { width: w, height: h } });
      try {
        await ready(page);
        await page.waitForTimeout(1200);
        const v = await view(page);
        const aspect = v.canvas.height / v.canvas.width;
        expect(aspect, "the canvas is taller than 9:16, so portrait has room to grow").toBeGreaterThan(16 / 9);
        expect(v.designWidth).toBe(720);
        expect(v.designHeight, `${q}: stage grew to fit the screen`).toBe(portraitHeight(v.canvas.width, v.canvas.height));
        expect(v.designHeight).toBeGreaterThan(1280);
        expect(v.designHeight).toBeLessThanOrEqual(1680);
        // Numbers: the stage covers the canvas (within a pixel).
        expect(v.area.height, `${q}: stage fills the canvas height`).toBeGreaterThanOrEqual(v.canvas.height - 1);
        expect(v.area.width, `${q}: stage fills the canvas width`).toBeGreaterThanOrEqual(v.canvas.width - 2);
        expect(v.area.y).toBeLessThanOrEqual(v.canvas.y + 1);
        // Pixels: the row just above the bottom edge, at the left, middle and right, is the planks (not the bar colour); same at the sides.
        const bottom = v.canvas.y + v.canvas.height - 3;
        const pts = [4, v.canvas.width / 2, v.canvas.width - 5].map((x) => ({ x: v.canvas.x + x, y: bottom }));
        const bar = await pixelsNear(page, pts, BAR_COLOUR, 40);
        expect(bar, `${q}: bottom edge shows the dock, not a bar`).toEqual([false, false, false]);
        const sea = await pixelsNear(page, [{ x: v.canvas.x + 2, y: v.canvas.y + v.canvas.height / 2 }, { x: v.canvas.x + v.canvas.width - 3, y: v.canvas.y + v.canvas.height / 2 }], BAR_COLOUR, 40);
        expect(sea, `${q}: left and right edges are the harbour, not a bar`).toEqual([false, false]);
        expect(errors, "no page errors").toEqual([]);
      } finally {
        await close();
      }
    }
  });
}

test("merge-dock portrait: a screen taller than 9:21 still shows bars (the stage stops at 1680), and a wide one letterboxes", async ({ playwright, browserName }) => {
  const tall = await openGame(playwright[browserName], "merge-dock", phone, "?layout=auto", { viewport: { width: 300, height: 900 } });
  try {
    await ready(tall.page);
    await tall.page.waitForTimeout(1000);
    const v = await view(tall.page);
    expect(v.designHeight, "capped at 9:21").toBe(1680);
    expect(v.area.height, "bars above and below").toBeLessThan(v.canvas.height - 10);
    const bar = await pixelsNear(tall.page, [{ x: v.canvas.x + v.canvas.width / 2, y: v.canvas.y + v.canvas.height - 3 }], BAR_COLOUR, 40);
    expect(bar, "the control: a real bar is the bar colour, so the no-bars check above can fail").toEqual([true]);
  } finally {
    await tall.close();
  }
  const wide = await openGame(playwright[browserName], "merge-dock", phone, "?layout=auto", { viewport: { width: 768, height: 900 } });
  try {
    await ready(wide.page);
    await wide.page.waitForTimeout(1000);
    const v = await view(wide.page);
    expect([v.designWidth, v.designHeight], "a tablet-shaped portrait window uses the 9:16 stage").toEqual([720, 1280]);
    expect(v.area.width, "letterboxed at the sides").toBeLessThan(v.canvas.width - 10);
  } finally {
    await wide.close();
  }
});
