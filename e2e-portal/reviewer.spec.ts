import { chromium, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { installNetwork, sdkCalls, type AdMode } from "./fake-gamepix";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { analyseScreen } from "../e2e/helpers";
import { launchArgs, packageFor, PORTAL, PORTAL_NAMES, portalGames, serveZip, type PortalGame, type ZipServer } from "./lib";

/** What we tell each portal's Info form (orientation), per game. A check below fails if the game behaves differently. */
const DECLARED = JSON.parse(readFileSync(new URL("./declarations.json", import.meta.url), "utf8")) as Record<string, Record<string, string>>;

/**
 * Reviewer checks (PR1 harness, PR2 checks). For each game: unzip the portal package, serve only those files in
 * a portal-sized iframe with a fake GamePix SDK, then do what a reviewer does with a stopwatch and a browser:
 * does it load, is it black, does Play work, does it stop when the tab is hidden, does it survive a missing SDK.
 * Nothing here uses window.__bg: portal builds have no test hook. Run with `npm run test:portal`.
 *
 * Not covered here: an ad that fails or never returns, and a tab hidden *during* an ad. They need the game to
 * start an ad on its own, which a black-box run cannot trigger; packages/portal/src/sdk-fakes.test.ts covers the
 * driver side.
 */
const SIZE = { w: 1280, h: 720 };
const games = await portalGames();

interface Session {
  server: ZipServer;
  browser: Browser;
  context: BrowserContext;
  page: Page;
  errors: string[];
  external: string[];
}

async function open(game: PortalGame, ad: AdMode | "missing", size = SIZE, touch = false): Promise<Session> {
  const pkg = packageFor(game);
  const server = await serveZip(pkg.dir);
  // One browser per session, like e2e/helpers.ts: a browser shared by the tests of a worker starved under software WebGL.
  const browser = await chromium.launch({ args: launchArgs() });
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, hasTouch: touch, isMobile: touch });
  const net = await installNetwork(context, ad);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    // An aborted external request logs a console error of its own; it is reported through `external` instead.
    if (m.type() === "error" && !/favicon|AudioContext was not allowed|Failed to load resource/i.test(m.text())) errors.push(`console.error: ${m.text()}`);
  });
  await page.goto(`${server.url}/_frame?w=${size.w}&h=${size.h}`, { waitUntil: "load" });
  const frame = await (await page.waitForSelector("#game")).contentFrame();
  await frame!.waitForSelector("canvas", { state: "attached", timeout: 20_000 });
  await page.waitForTimeout(2500);
  return { server, browser, context, page, errors, external: net.external };
}

async function closeSession(s: Session): Promise<void> {
  await s.context.close().catch(() => {});
  await s.browser.close().catch(() => {});
  await s.server.close().catch(() => {});
}

/** Share (0..1) of pixels that differ clearly between two PNG screenshots, on a 160 px wide copy. */
async function diffShare(page: Page, a: Buffer, b: Buffer): Promise<number> {
  return page.evaluate(
    async ([x, y]) => {
      const load = async (data: string) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const w = 160;
        const h = Math.max(1, Math.round((bmp.height / bmp.width) * w));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0, w, h);
        return ctx.getImageData(0, 0, w, h).data;
      };
      const [p, q] = [await load(x!), await load(y!)];
      let diff = 0;
      for (let i = 0; i < p.length; i += 4) {
        if (Math.abs(p[i]! - q[i]!) + Math.abs(p[i + 1]! - q[i + 1]!) + Math.abs(p[i + 2]! - q[i + 2]!) > 60) diff++;
      }
      return diff / (p.length / 4);
    },
    [a.toString("base64"), b.toString("base64")] as const,
  );
}

const shot = (page: Page): Promise<Buffer> => page.locator("#game").screenshot();

/** Share of the frame that differs from its own dominant colour: near 0 means a black or flat screen. */
async function contentShare(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const w = 160;
    const h = Math.max(1, Math.round((bmp.height / bmp.width) * w));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const counts = new Map<number, number>();
    for (let i = 0; i < px.length; i += 4) {
      const k = ((px[i]! >> 3) << 10) | ((px[i + 1]! >> 3) << 5) | (px[i + 2]! >> 3);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    let top = 0;
    for (const n of counts.values()) top = Math.max(top, n);
    return 1 - top / (px.length / 4);
  }, png.toString("base64"));
}

/**
 * Taps down the middle of the frame, where every title screen keeps its Play button, until the picture changes
 * a lot. Returns true once it has.
 */
async function startPlay(page: Page): Promise<boolean> {
  const box = (await page.locator("#game").boundingBox())!;
  const before = await shot(page);
  // Each height in the centre column, then in the right column: a title with the village or art on the left keeps
  // Play there (Hearthwick, landscape). Every miss costs seconds, so the likeliest spots come first.
  for (const fy of [0.5, 0.6, 0.7, 0.8, 0.4, 0.9]) {
    for (const fx of [0.5, 0.7]) {
      await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
      await page.waitForTimeout(1100);
      if ((await diffShare(page, before, await shot(page))) > 0.05) return true;
    }
  }
  return false;
}

for (const game of games) {
  test.describe(`${PORTAL}: ${game.folder}`, () => {
    test.describe.configure({ timeout: 180_000 });

    test("loads clean, is not black, tells the SDK it is loaded", async ({}, testInfo) => {
      const s = await open(game, "success");
      try {
        testInfo.annotations.push({ type: "package", description: packageFor(game).source });
        expect(await contentShare(s.page, await shot(s.page)), "share of the frame that is not the background colour").toBeGreaterThan(0.01);
        expect(s.errors, "console and page errors").toEqual([]);
        expect(s.server.missing, "files the page asked for that are not in the zip").toEqual([]);
        expect(s.external, "requests that leave the package (CDN scripts, fonts, trackers)").toEqual([]);
        const calls = await sdkCalls(s.page);
        expect(calls, "GamePix lifecycle (manual): loaded() must be called").toContain("loaded");
        expect(calls, "pause and resume handlers are required").toEqual(expect.arrayContaining(["on:pause", "on:resume"]));
      } finally {
        await closeSession(s);
      }
    });

    test("Play starts the game and tells the SDK gameStart", async () => {
      const s = await open(game, "success");
      try {
        expect(await startPlay(s.page), "tapping down the middle of the frame changed the picture").toBe(true);
        await s.page.waitForTimeout(800);
        expect(await sdkCalls(s.page), "gameStart() once play begins").toContain("gameStart");
        expect(s.errors, "console and page errors").toEqual([]);
      } finally {
        await closeSession(s);
      }
    });

    test("stops drawing when the tab is hidden", async ({}, testInfo) => {
      const s = await open(game, "success");
      try {
        expect(await startPlay(s.page), "could not start play").toBe(true);
        await s.page.waitForTimeout(1500);
        const a = await shot(s.page);
        await s.page.waitForTimeout(500);
        const moving = await diffShare(s.page, a, await shot(s.page));
        if (moving < 0.003) {
          testInfo.annotations.push({ type: "inconclusive", description: "the picture is still while playing, so a pause cannot be seen" });
          return;
        }
        const frame = s.page.frame({ url: /\/game\// })!;
        await frame.evaluate(() => {
          Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event("blur"));
        });
        await s.page.waitForTimeout(500);
        const c = await shot(s.page);
        await s.page.waitForTimeout(600);
        // A paused game either freezes, or shows a pause panel over a scene that keeps drawing its background
        // (Merge Dock animates the water behind "Paused"). Black-box, both count; running on with no change does not.
        const stillness = await diffShare(s.page, c, await shot(s.page));
        const panelAppeared = await diffShare(s.page, a, c);
        expect(stillness < 0.003 || panelAppeared > 0.03, `picture kept moving (${stillness.toFixed(4)}) and no pause panel appeared (${panelAppeared.toFixed(4)}) after the tab was hidden`).toBe(true);
      } finally {
        await closeSession(s);
      }
    });

    // PR3 (runtime half): what a player or reviewer can read on screen must not name any portal. The static scan of
    // the files is in scan.spec.ts. GamePix asks for no portal names at all, its own included.
    test("shows no portal name in the page text", async () => {
      const s = await open(game, "success");
      try {
        const frame = s.page.frame({ url: /\/game\// })!;
        const seen = await frame.evaluate(() => `${document.title}\n${document.body.innerText}\n${Array.from(document.querySelectorAll("[alt],[title],[aria-label]")).map((e) => `${e.getAttribute("alt")} ${e.getAttribute("title")} ${e.getAttribute("aria-label")}`).join("\n")}`);
        const hits = PORTAL_NAMES.filter((p) => p.re.test(seen)).map((p) => `${p.id}: "${seen.split("\n").find((l) => p.re.test(l))?.trim().slice(0, 120)}"`);
        expect(hits, "portal names in visible text").toEqual([]);
      } finally {
        await closeSession(s);
      }
    });

    // PR5: the orientation we declare on the portal's Info form must be what the game really is. Observed from
    // outside: in a phone held upright, a landscape game either shows its "turn sideways" notice or draws a
    // letterboxed wide picture; a portrait game would draw a tall one.
    test("declared orientation matches the game", async ({}, testInfo) => {
      const declared = DECLARED[PORTAL]?.[game.folder];
      expect(declared, `e2e-portal/declarations.json has no ${PORTAL} orientation for ${game.folder}: add what the Info form says`).toBeTruthy();
      const s = await open(game, "success", { w: 390, h: 844 }, true);
      try {
        const notice = await s.page.frame({ url: /\/game\// })!.evaluate(() => Array.from(document.querySelectorAll("[role=status]")).some((e) => getComputedStyle(e).display !== "none" && /turn your device/i.test(e.textContent ?? "")));
        let observed = "landscape";
        if (!notice) {
          // Measure the canvas alone (a footer strip under it would count as content). The content box comes back as
          // fractions of the canvas, so scale by the canvas size to get its real aspect.
          const canvas = s.page.frame({ url: /\/game\// })!.locator("canvas").first();
          const box = (await canvas.boundingBox())!;
          const c = (await analyseScreen(s.page, await canvas.screenshot())).content;
          if (c && (c.h * box.height) / Math.max(1, c.w * box.width) > 1.2) observed = "portrait";
          testInfo.annotations.push({ type: "portrait-view", description: "no rotate notice; picture is letterboxed" });
        } else {
          testInfo.annotations.push({ type: "portrait-view", description: "rotate notice shown" });
        }
        mkdirSync("test-results/portal-shots", { recursive: true });
        writeFileSync(`test-results/portal-shots/${game.folder}-portrait.png`, await shot(s.page));
        testInfo.annotations.push({ type: "observed-orientation", description: observed });
        // "any" (auto layout): the game adapts, so a phone held upright must get the portrait picture.
        expect(declared === "any" ? "portrait" : declared, `declared "${declared}" on the Info form, but the game behaves as ${observed}`).toBe(observed);
      } finally {
        await closeSession(s);
      }
    });

    test("loads and plays with the SDK missing", async () => {
      const s = await open(game, "missing");
      try {
        expect(await contentShare(s.page, await shot(s.page)), "not black without the SDK").toBeGreaterThan(0.01);
        expect(await startPlay(s.page), "Play works without the SDK").toBe(true);
        expect(s.errors.filter((e) => !/gamepix/i.test(e)), "errors other than the missing SDK itself").toEqual([]);
      } finally {
        await closeSession(s);
      }
    });
  });
}

if (games.length === 0) {
  test("a game has a portal build", () => {
    throw new Error(`no games/*/.env.${PORTAL} found`);
  });
}
