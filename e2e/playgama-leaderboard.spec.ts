import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { ROOT } from "./games";

/**
 * Beam Blend's Playgama leaderboard of total stars (#309). Portal builds have no test hook (`window.__bg`), so this
 * builds the Playgama and itch variants itself, serves them, replaces the Bridge script with a fake that records
 * its calls, and clicks by design coordinates on a 1280 x 720 view (scale 1):
 *   Leaderboard button (640, 668), Close (640, 650), level 1 (118, 218), Play (640, 598).
 * What it proves: the button works where Bridge reports an `in_game` leaderboard (stars are sent at start, the
 * list is asked for, a failed answer leaves the game usable), and nothing happens on any other build.
 */
const GAME = join(ROOT, "games", "light-puzzle");
const VITE = join(ROOT, "node_modules", "vite", "bin", "vite.js");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };

// One worker, so the two builds below happen once, not once per worker.
test.describe.configure({ mode: "serial" });

let dir = "";
let server: Server;
let origin = "";

test.beforeAll(() => {
  test.setTimeout(240_000);
  dir = mkdtempSync(join(tmpdir(), "bg-leaderboard-"));
  for (const mode of ["playgama", "itch"]) {
    execFileSync(process.execPath, [VITE, "build", "--mode", mode, "--outDir", join(dir, mode), "--emptyOutDir"], { cwd: GAME, stdio: "pipe" });
  }
  server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    let file = normalize(join(dir, path));
    if (!file.startsWith(dir + sep)) return void res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return void res.writeHead(404).end("not found");
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    }),
  );
});

test.afterAll(() => {
  server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

/**
 * Progress for a returning player: the first three levels solved at their par (ids and pars from `levels.ts`:
 * first-light 1, two-turns 2, detour 3), so each earns 3 stars and Play opens the select screen. This file does not
 * import game code: the e2e type check has no Vite types, and `@bg/core` needs them.
 */
function seededProgress(): { progress: { unlocked: number; best: Record<string, number>; assisted: Record<string, boolean> }; stars: number } {
  const progress = { unlocked: 3, best: { "first-light": 1, "two-turns": 2, detour: 3 }, assisted: {} };
  return { progress, stars: 9 };
}

interface FakeOptions {
  /** `bridge.leaderboards.type`; undefined means an old Bridge with no leaderboards module. */
  type?: string;
  entries?: unknown[];
  /** Make `getEntries` reject. */
  failEntries?: boolean;
  /** The Bridge storage contents (the whole save map as one JSON string), if any. */
  saved?: string;
}

/** The fake Bridge script that replaces `bridge.playgama.com/.../playgama-bridge.js`; it records every call on `window.__calls`. */
function fakeBridgeScript(o: FakeOptions): string {
  return `(function () {
  var calls = { setScore: [], getEntries: [], messages: [] };
  window.__calls = calls;
  var cfg = ${JSON.stringify({ type: o.type ?? null, entries: o.entries ?? [], fail: o.failEntries ?? false, saved: o.saved ?? null })};
  var none = function () {};
  window.bridge = {
    initialize: function () { return Promise.resolve(); },
    EVENT_NAME: { PAUSE_STATE_CHANGED: "p", AUDIO_STATE_CHANGED: "a", INTERSTITIAL_STATE_CHANGED: "i", REWARDED_STATE_CHANGED: "r" },
    platform: { isAudioEnabled: true, isPaused: false, sendMessage: function (m) { calls.messages.push(m); }, on: none },
    advertisement: { isInterstitialSupported: false, isRewardedSupported: false, showInterstitial: none, showRewarded: none, on: none },
    storage: { get: function () { return Promise.resolve([cfg.saved]); }, set: function () { return Promise.resolve(); } },
    leaderboards: cfg.type ? {
      type: cfg.type,
      setScore: function (id, score) { calls.setScore.push([id, score]); return Promise.resolve(); },
      getEntries: function (id) { calls.getEntries.push(id); return cfg.fail ? Promise.reject(new Error("offline")) : Promise.resolve(cfg.entries); }
    } : undefined
  };
})();`;
}

interface Calls {
  setScore: [string, number][];
  getEntries: string[];
  messages: string[];
}
const callsOf = (page: Page): Promise<Calls> => page.evaluate(() => (window as unknown as { __calls: Calls }).__calls);

/** Opens the Playgama build with a fake Bridge and returns once the game has sent its start-up messages. */
async function openPlaygama(page: Page, o: FakeOptions): Promise<void> {
  await page.route("https://bridge.playgama.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: fakeBridgeScript(o) }));
  await page.goto(`${origin}/playgama/`, { waitUntil: "load" });
  // `game_ready` is sent once the game is up and Play is enabled.
  await page.waitForFunction(() => (window as unknown as { __calls?: Calls }).__calls?.messages.includes("game_ready"), undefined, { timeout: 30_000 });
}

const click = async (page: Page, x: number, y: number) => {
  await page.mouse.click(x, y);
  await page.waitForTimeout(400);
};

/** Same GPU choice as e2e/helpers.ts: software WebGL is several times slower, so use the real GPU on a Windows dev machine. */
const useGpu = process.env.DISPLAY_TEST_GPU ? process.env.DISPLAY_TEST_GPU === "1" : !process.env.CI && process.platform === "win32";

test.use({ launchOptions: { args: useGpu ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [] } });

test.describe("Beam Blend leaderboard", () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test.skip(({ browserName }) => browserName !== "chromium", "builds and drives the real game once, in chromium");

  test("Playgama with an in_game leaderboard: stars are sent, the button opens the list, Close returns", async ({ page }, info) => {
    const { progress, stars } = seededProgress();
    expect(stars, "seeded progress has stars").toBeGreaterThan(0);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openPlaygama(page, {
      type: "in_game",
      entries: [{ rank: 1, name: "Ann", score: 42 }, { rank: 2, name: "Bo", score: 30 }, { rank: 3, name: "Cy", score: stars }],
      saved: JSON.stringify({ "beam-blend:progress-v1": JSON.stringify(progress) }),
    });
    // A returning player joins the board at start without solving anything.
    expect((await callsOf(page)).setScore).toEqual([["total_stars", stars]]);

    await click(page, 640, 598); // Play: a returning player lands on the select screen
    await page.waitForTimeout(600);
    expect((await callsOf(page)).getEntries).toEqual([]);
    await click(page, 640, 668); // Leaderboard
    await page.waitForTimeout(800);
    expect((await callsOf(page)).getEntries).toEqual(["total_stars"]);
    await page.screenshot({ path: info.outputPath("leaderboard-open.png") });

    await click(page, 640, 650); // Close
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath("leaderboard-closed.png") });
    await click(page, 640, 668); // and it opens again
    expect((await callsOf(page)).getEntries).toEqual(["total_stars", "total_stars"]);
    expect(errors).toEqual([]);
  });

  test("phone landscape (852 x 393): the button and the list are on screen and tappable", async ({ page }, info) => {
    await page.setViewportSize({ width: 852, height: 393 });
    const { progress } = seededProgress();
    await openPlaygama(page, { type: "in_game", entries: [{ rank: 1, name: "Ann", score: 42 }], saved: JSON.stringify({ "beam-blend:progress-v1": JSON.stringify(progress) }) });
    // The stage is 720 design px tall, scaled to the 393 px page height and centred: x is the page centre.
    const s = 393 / 720;
    await click(page, 426, 598 * s); // Play
    await page.waitForTimeout(600);
    await page.screenshot({ path: info.outputPath("phone-select.png") });
    await click(page, 426, 668 * s); // Leaderboard
    await page.waitForTimeout(800);
    expect((await callsOf(page)).getEntries).toEqual(["total_stars"]);
    await page.screenshot({ path: info.outputPath("phone-open.png") });
    await click(page, 426, 650 * s); // Close
    await click(page, 426, 668 * s); // opens again
    expect((await callsOf(page)).getEntries).toHaveLength(2);
  });

  test("a failed answer leaves the game usable: Close works and a level still opens", async ({ page }, info) => {
    const { progress } = seededProgress();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openPlaygama(page, { type: "in_game", failEntries: true, saved: JSON.stringify({ "beam-blend:progress-v1": JSON.stringify(progress) }) });
    await click(page, 640, 598);
    await page.waitForTimeout(600);
    await click(page, 640, 668);
    await page.waitForTimeout(800);
    expect((await callsOf(page)).getEntries).toHaveLength(1);
    await page.screenshot({ path: info.outputPath("leaderboard-error.png") });
    await click(page, 640, 650); // Close
    await click(page, 118, 218); // level 1 opens (ready), the next tap starts play and sends level_started
    await click(page, 640, 360);
    expect((await callsOf(page)).messages).toContain("level_started");
    expect(errors).toEqual([]);
  });

  test("a fresh save sends nothing at start; solving level 1 sends its stars as the total", async ({ page }) => {
    await openPlaygama(page, { type: "in_game" });
    expect((await callsOf(page)).setScore).toEqual([]);
    await click(page, 640, 598); // Play: a fresh player goes straight into level 1
    await page.waitForTimeout(800);
    // This build has no test hook, so find the piece by sweeping clicks over the board (below the 136 px HUD) until
    // the lantern lights; a click only turns a piece, and the level ends the moment it is lit.
    outer: for (let y = 190; y <= 650; y += 70) {
      for (let x = 200; x <= 1100; x += 90) {
        await page.mouse.click(x, y);
        await page.waitForTimeout(120);
        if ((await callsOf(page)).setScore.length > 0) break outer;
      }
    }
    const sent = (await callsOf(page)).setScore;
    expect(sent, "the solve sent a score").toHaveLength(1);
    expect(sent[0]![0]).toBe("total_stars");
    expect(sent[0]![1]).toBeGreaterThanOrEqual(1);
    expect(sent[0]![1]).toBeLessThanOrEqual(3);
  });

  test("Playgama with a native or missing leaderboard: no button, no calls, play still works", async ({ page }) => {
    const { progress } = seededProgress();
    const saved = JSON.stringify({ "beam-blend:progress-v1": JSON.stringify(progress) });
    await openPlaygama(page, { type: "native", saved });
    await click(page, 640, 598);
    await page.waitForTimeout(600);
    await click(page, 640, 668);
    let calls = await callsOf(page);
    expect(calls.getEntries).toEqual([]);
    expect(calls.setScore).toEqual([]);
    await click(page, 118, 218); // the select screen is still live: level 1 opens
    await click(page, 640, 360);
    calls = await callsOf(page);
    expect(calls.messages).toContain("level_started");
  });

  test("itch build: no Bridge, no leaderboard button, play still works", async ({ page }) => {
    const { progress } = seededProgress();
    await page.addInitScript((save) => localStorage.setItem("beam-blend:progress-v1", save), JSON.stringify(progress));
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto(`${origin}/itch/`, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => "bridge" in window)).toBe(false);
    expect(requests.some((u) => /playgama/i.test(u))).toBe(false);
    await click(page, 640, 598); // Play -> select
    await page.waitForTimeout(600);
    await click(page, 640, 668); // nothing there
    await click(page, 118, 218); // level 1 still opens
    await page.waitForTimeout(500);
  });
});
