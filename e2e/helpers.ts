import type { BrowserContext, BrowserType, Page } from "@playwright/test";
import type { Device } from "./devices";

/**
 * How long to wait for a game to appear. A dev machine with a GPU needs a couple of seconds; CI renders
 * WebGL in software on a 2-vCPU runner and needs far longer.
 */
export const LOAD_TIMEOUT = process.env.CI ? 60_000 : 15_000;

const baseURL = `http://127.0.0.1:${process.env.DISPLAY_TEST_PORT ?? 4399}`;

/** Console messages we never treat as game errors. */
const IGNORED_ERRORS: RegExp[] = [
  /favicon/i,
  // Autoplay policy: audio unlocks on first tap, which headless tests never do.
  /AudioContext was not allowed to start/i,
];

/**
 * Typical landscape insets of a notched phone: left and right (notch side), bottom (home bar), in CSS px.
 * Headless Chromium reports no insets, so phone runs set them through the custom properties that
 * `@bg/core` reads next to `env(safe-area-inset-*)` (see packages/core/src/safe-area.ts). The game then
 * lays itself out exactly as it would on a notched phone.
 */
export const PHONE_INSETS = { left: 47, right: 47, bottom: 21, top: 0 };
/** The same phone held upright. */
export const PHONE_INSETS_PORTRAIT = { left: 0, right: 0, bottom: 34, top: 47 };

export interface OpenedGame {
  context: BrowserContext;
  page: Page;
  errors: string[];
  /** Closes the context and its browser. Always call it (use finally). */
  close: () => Promise<void>;
}

/**
 * Opens a game at the device's size and collects page and console errors.
 *
 * Each call launches its own browser rather than sharing the worker's. Games
 * render with software WebGL in headless Chromium; tests that shared one
 * browser (one GPU process) starved each other and timed out.
 */
export async function openGame(
  browserType: BrowserType,
  folder: string,
  device: Device,
  query = "",
  opts: { path?: string; viewport?: { width: number; height: number }; init?: () => void } = {},
): Promise<OpenedGame> {
  // Locally on Windows, use the real GPU for WebGL: software rendering was 6x
  // slower and made heavy games time out when run in parallel. CI has no GPU, so
  // it uses software rendering. Force with DISPLAY_TEST_GPU=1, disable with 0.
  const useGpu = process.env.DISPLAY_TEST_GPU
    ? process.env.DISPLAY_TEST_GPU === "1"
    : !process.env.CI && process.platform === "win32";
  const gpuArgs =
    useGpu && browserType.name() === "chromium"
      ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"]
      : [];
  const browser = await browserType.launch({ args: gpuArgs });
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: device.width, height: device.height },
    // Layout does not change above 1x, and software-rendered WebGL (CI) costs time per pixel, so CI renders
    // at 1x. Elsewhere cap at 2x.
    deviceScaleFactor: process.env.CI ? 1 : Math.min(device.dpr, 2),
    hasTouch: device.touch,
    isMobile: device.spec.group === "phone" || device.spec.group === "tablet",
  });
  if (device.spec.group === "phone") {
    // Insets follow the orientation, like a real notched phone: sides and a home bar in landscape, a notch at the top and a home bar in portrait.
    const css = `@media (orientation: landscape) { :root { --bg-safe-left: ${PHONE_INSETS.left}px; --bg-safe-right: ${PHONE_INSETS.right}px; --bg-safe-bottom: ${PHONE_INSETS.bottom}px; } }
@media (orientation: portrait) { :root { --bg-safe-top: ${PHONE_INSETS_PORTRAIT.top}px; --bg-safe-bottom: ${PHONE_INSETS_PORTRAIT.bottom}px; } }`;
    await context.addInitScript((text) => {
      // The init script can run before the page has a root element, so wait for it.
      const apply = (): boolean => {
        const root = document.documentElement;
        if (!root) return false;
        const style = document.createElement("style");
        style.textContent = text;
        root.appendChild(style);
        return true;
      };
      if (!apply()) {
        const watch = new MutationObserver(() => {
          if (apply()) watch.disconnect();
        });
        watch.observe(document, { childList: true });
      }
    }, css);
  }
  // Runs before any page script, so a test can break storage or an API before the game's first line.
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (IGNORED_ERRORS.some((re) => re.test(text))) return;
    errors.push(`console.error: ${text}`);
  });
  page.on("requestfailed", (r) => {
    if (/favicon/i.test(r.url())) return;
    errors.push(`requestfailed: ${r.url()} (${r.failure()?.errorText ?? "unknown"})`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !/favicon/i.test(r.url())) errors.push(`http ${r.status()}: ${r.url()}`);
  });
  await page.goto(`${baseURL}${opts.path ?? `/${folder}/${query}`}`, { waitUntil: "load" });
  return {
    context,
    page,
    errors,
    close: async () => {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    },
  };
}

export interface CanvasInfo {
  count: number;
  visibleCount: number;
  box: { x: number; y: number; width: number; height: number } | null;
  viewport: { width: number; height: number };
  scrollOverflowX: number;
  scrollOverflowY: number;
}

/** Anything that can run code in a page or in one of its frames. */
export type Runner = { evaluate: Page["evaluate"] };

export async function canvasInfo(page: Runner): Promise<CanvasInfo> {
  return page.evaluate(() => {
    const canvases = Array.from(document.querySelectorAll("canvas"));
    const visible = canvases.filter((c) => {
      const r = c.getBoundingClientRect();
      const s = getComputedStyle(c);
      return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none";
    });
    const biggest = visible.sort(
      (a, b) =>
        b.getBoundingClientRect().width * b.getBoundingClientRect().height -
        a.getBoundingClientRect().width * a.getBoundingClientRect().height,
    )[0];
    const r = biggest?.getBoundingClientRect();
    const el = document.scrollingElement ?? document.documentElement;
    // The game sizes itself to the viewport minus the safe-area insets (packages/core/src/safe-area.ts), so that is
    // the area the canvas is expected to fill. The insets reach the page through the same custom properties.
    const root = getComputedStyle(document.documentElement);
    // Games that do not use @bg/core (no test hook) have no inset handling, so they fill the whole viewport.
    const usesCore = Boolean((window as unknown as { __bg?: { insetAware?: boolean } }).__bg) && (window as unknown as { __bg: { insetAware?: boolean } }).__bg.insetAware !== false;
    const inset = (side: string): number => (usesCore ? Number.parseFloat(root.getPropertyValue(`--bg-safe-${side}`)) || 0 : 0);
    return {
      count: canvases.length,
      visibleCount: visible.length,
      box: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null,
      viewport: { width: window.innerWidth - inset("left") - inset("right"), height: window.innerHeight - inset("top") - inset("bottom") },
      scrollOverflowX: el.scrollWidth - window.innerWidth,
      scrollOverflowY: el.scrollHeight - window.innerHeight,
    };
  });
}

export interface ScreenAnalysis {
  /** Share (0..1) of sampled pixels clearly different from the dominant colour. ~0 means blank. */
  contentShare: number;
  /** Bounding box of those pixels as fractions of the screenshot (0..1), or null if none. */
  content: { x: number; y: number; w: number; h: number } | null;
}

/**
 * Finds the dominant colour of a screenshot and reports how much differs from
 * it and where. A blank or flat screen has contentShare near 0. For a
 * letterboxed game the bounding box shows how much of the screen it really
 * uses. Decoded inside the page, so no image library is needed.
 */
export async function analyseScreen(page: Page, png: Buffer): Promise<ScreenAnalysis> {
  const b64 = png.toString("base64");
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
      const key = ((px[i]! >> 3) << 10) | ((px[i + 1]! >> 3) << 5) | (px[i + 2]! >> 3);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let modalKey = 0;
    let modalCount = 0;
    for (const [k, n] of counts) if (n > modalCount) { modalKey = k; modalCount = n; }
    const mr = ((modalKey >> 10) << 3) + 4;
    const mg = (((modalKey >> 5) & 31) << 3) + 4;
    const mb = ((modalKey & 31) << 3) + 4;
    let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (Math.abs(px[i]! - mr) + Math.abs(px[i + 1]! - mg) + Math.abs(px[i + 2]! - mb) > 48) {
          n++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    return {
      contentShare: n / (w * h),
      content: n ? { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h } : null,
    };
  }, b64);
}
