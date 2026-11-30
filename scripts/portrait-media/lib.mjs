// Shared helpers for the portrait media tools (#291): a static server for the built game, a phone-sized page, text and drag helpers.
//
// Layout option. Merge Dock picks its stage at page load. Today that is `?layout=portrait` (#286). #290 adds `auto` and a
// build-time default (`VITE_MERGE_DOCK_LAYOUT`). So every tool takes `--layout <value>`, default `portrait`, and puts it in the
// URL as `?layout=<value>`; `--layout none` adds nothing to the URL, which shows whatever the build defaults to (use that to
// check a build made with VITE_MERGE_DOCK_LAYOUT=portrait).
//
// The game must be a test build (no VITE_PORTAL), because the tools use window.__bg. Build one with:
//   cd games/merge-dock && npx vite build --outDir dist-display      (e2e/serve.mjs prefers dist-display over dist)
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

export const root = fileURLToPath(new URL("../..", import.meta.url));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const gpuArgs = process.platform === "win32" ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [];

/** `--name value` flags and bare words. */
export function parseArgs(argv = process.argv.slice(2)) {
  const flags = {};
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) flags[argv[i].slice(2)] = true;
      else flags[argv[i].slice(2)] = argv[++i];
    } else words.push(argv[i]);
  }
  return { flags, words };
}

/** Phone profiles (CSS pixels). 390x844 is the iPhone 15 profile the e2e portrait spec uses; the others are taller. */
export const PHONES = {
  "iphone-15": { width: 393, height: 852 },
  "iphone-14": { width: 390, height: 844 },
  "android-small": { width: 360, height: 800 },
  "pixel-tall": { width: 412, height: 915 },
  "tall-20x9": { width: 360, height: 800 },
  "tall-21x9": { width: 360, height: 840 },
};

export function layoutQuery(layout) {
  return layout === "none" || layout === false ? "" : `?layout=${encodeURIComponent(layout ?? "portrait")}`;
}

/** Start e2e/serve.mjs on a random port. Returns { port, stop }. */
export async function startServer() {
  const port = 5200 + Math.floor(Math.random() * 3000);
  const proc = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore", cwd: root });
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break;
    } catch {
      /* not up yet */
    }
    await sleep(150);
  }
  return { port, stop: () => proc.kill() };
}

/** Marks the teach demos as seen, so the first day plays without the Skip pills. */
export function taughtInit() {
  const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) {
    return String(key).includes("taught:") ? "true" : get.call(this, key);
  };
}

/**
 * Open Merge Dock on a phone. Options: port, layout, width, height, dsf (device scale factor), taught (skip teach demos), save
 * (object written under merge-dock:<key> before load), hideLegal (hide the page footer so only the stage is in view).
 */
export async function openGame(browser, o) {
  const ctx = await browser.newContext({
    viewport: { width: o.width, height: o.height },
    deviceScaleFactor: o.dsf ?? 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (o.taught) await page.addInitScript(taughtInit);
  if (o.save) {
    await page.addInitScript((save) => {
      try {
        for (const [k, v] of Object.entries(save)) if (localStorage.getItem(`merge-dock:${k}`) === null) localStorage.setItem(`merge-dock:${k}`, JSON.stringify(v));
      } catch {
        /* no storage */
      }
    }, o.save);
  }
  await page.goto(`http://127.0.0.1:${o.port}/merge-dock/${layoutQuery(o.layout)}`, { timeout: 60000 });
  await page.waitForFunction(() => window.__bg && window.__bg.interactives, null, { timeout: 30000 });
  if (o.hideLegal) {
    await page.addStyleTag({ content: "#legal{display:none !important}" });
    await page.evaluate(() => window.dispatchEvent(new Event("resize"))); // the game measures its box on resize
  }
  await sleep(1500);
  const view = await page.evaluate(() => window.__bg.view);
  return { ctx, page, errors, view };
}

export const texts = (page) => page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })));

export async function hasText(page, re) {
  return (await texts(page)).some((t) => re.test(t.text));
}

/** Tap the first visible text matching a RegExp (held for ~100 ms: the game samples the pointer once per frame). */
export async function tapText(page, re) {
  const t = (await texts(page)).find((x) => re.test(x.text));
  if (!t) return false;
  const x = t.x + t.width / 2;
  const y = t.y + t.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await sleep(110);
  await page.mouse.up();
  return true;
}

export async function waitText(page, re, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await hasText(page, re)) return true;
    await sleep(250);
  }
  return false;
}

/** One bot move from window.__bg.autoplay.step(), played with real pointer events. Returns the step, or null when no move is wanted. */
export async function botMove(page) {
  const s = await page.evaluate(() => window.__bg.autoplay?.step() ?? null);
  if (!s) return null;
  if (s.toX !== undefined) {
    await page.mouse.move(s.x, s.y);
    await sleep(50);
    await page.mouse.down();
    await sleep(100);
    const n = 6;
    for (let i = 1; i <= n; i++) {
      await page.mouse.move(s.x + ((s.toX - s.x) * i) / n, s.y + ((s.toY - s.y) * i) / n);
      await sleep(35);
    }
    await sleep(80);
    await page.mouse.up();
  } else {
    await page.mouse.move(s.x, s.y);
    await page.mouse.down();
    await sleep(110);
    await page.mouse.up();
  }
  return s;
}

export async function launch() {
  return chromium.launch({ args: gpuArgs });
}

/** "WxH" -> { width, height }. */
export function parseSize(s) {
  const m = /^(\d+)x(\d+)$/.exec(s);
  if (!m) throw new Error(`bad size ${s}, want WxH`);
  return { width: Number(m[1]), height: Number(m[2]) };
}
