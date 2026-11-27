import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { END_RE, frames, pickSeed, randomAction, rng, RETRY_RE, START_RE, tapText, texts } from "./bot";
import { LOAD_TIMEOUT } from "./helpers";

/**
 * 10-minute soak (issue #206). Tier T3, run on request: `npm run test:soak` (all games, SOAK_MINUTES=10) or
 * `GAMES=merge-dock SOAK_MINUTES=2 npm run test:soak`.
 *
 * A bot plays (taps start, plays, retries on the end screen) while every 10 s we sample the JS heap (after a forced GC),
 * the DOM node count and the average frame time. It fails on:
 *  - heap growth: a least-squares slope above SOAK_HEAP_MB_PER_MIN (default 3 MB a minute) after a 1 minute warm-up,
 *    or a last-third mean more than 40% above the middle third
 *  - DOM growth: 200 or more extra nodes at the end than after warm-up
 *  - frame time drift: the last-third mean frame time 50% above the middle third (and 4 ms or more)
 *  - any page error
 * The samples go to test-results/soak/<game>.csv so a slow leak can be charted.
 *
 * Chromium only: it needs `performance.memory` and `gc()`, so the spec starts its own browser with --expose-gc.
 */
const MINUTES = Number(process.env.SOAK_MINUTES ?? 10);
const SAMPLE_MS = 10_000;
const HEAP_SLOPE_MB_PER_MIN = Number(process.env.SOAK_HEAP_MB_PER_MIN ?? 3);

const device = selectDevices(process.env.SOAK_DEVICE ?? "iphone-15").find((d) => d.orientation === "landscape")!;
const games = discoverGames();

interface Sample {
  t: number;
  heapMB: number;
  nodes: number;
  frameMs: number;
}

function slope(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

if (games.length === 0) {
  test("games are built", () => {
    throw new Error("No games/*/dist found. Run `npm run build:display` first.");
  });
}

for (const game of games) {
  const seed = pickSeed(game.folder);
  test(`${game.folder}: ${MINUTES} minute soak`, async ({ playwright }) => {
    test.setTimeout((MINUTES + 3) * 60_000);
    // Same GPU choice as openGame (helpers.ts): software WebGL on Windows made frame times meaningless and slow.
    const gpu = process.platform === "win32" && !process.env.CI && process.env.DISPLAY_TEST_GPU !== "0" ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [];
    const browser = await playwright.chromium.launch({ args: ["--js-flags=--expose-gc", "--enable-precise-memory-info", ...gpu] });
    const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, hasTouch: device.touch });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !/favicon|AudioContext was not allowed/i.test(m.text())) errors.push(`console.error: ${m.text()}`);
    });
    const rand = rng(seed);
    const samples: Sample[] = [];
    const fail = (msg: string) => `${msg}\n  seed ${seed}; samples in test-results/soak/${game.folder}.csv`;
    try {
      await page.goto(`http://127.0.0.1:${process.env.DISPLAY_TEST_PORT ?? 4399}/${game.folder}/`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
      await page.waitForTimeout(800);
      for (let i = 0; i < 3; i++) if (await tapText(page, START_RE)) await page.waitForTimeout(500);

      const t0 = Date.now();
      let nextSample = t0 + SAMPLE_MS;
      let lastFrames = await frames(page);
      let lastAt = t0;
      while (Date.now() - t0 < MINUTES * 60_000) {
        const flat = (await texts(page)).map((t) => t.text.replace(/\s+/g, " ").trim());
        if (flat.some((t) => END_RE.test(t)) && flat.some((t) => RETRY_RE.test(t))) await tapText(page, RETRY_RE);
        else if (flat.some((t) => START_RE.test(t))) await tapText(page, START_RE);
        else await randomAction(page, rand, { allowDisruptions: false, base: { width: device.width, height: device.height } });
        await page.waitForTimeout(60 + rand() * 120);

        if (Date.now() >= nextSample) {
          nextSample += SAMPLE_MS;
          const now = Date.now();
          const f = await frames(page);
          const m = await page.evaluate(() => {
            (window as unknown as { gc?: () => void }).gc?.();
            const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
            return { heap: mem ? mem.usedJSHeapSize / 1048576 : 0, nodes: document.getElementsByTagName("*").length };
          });
          const frameMs = f !== null && lastFrames !== null && f > lastFrames ? (now - lastAt) / (f - lastFrames) : 0;
          lastFrames = f;
          lastAt = now;
          samples.push({ t: (now - t0) / 1000, heapMB: m.heap, nodes: m.nodes, frameMs });
        }
      }

      mkdirSync("test-results/soak", { recursive: true });
      writeFileSync(
        `test-results/soak/${game.folder}.csv`,
        ["seconds,heap_mb,dom_nodes,frame_ms", ...samples.map((s) => `${s.t.toFixed(0)},${s.heapMB.toFixed(2)},${s.nodes},${s.frameMs.toFixed(2)}`)].join("\n") + "\n",
      );

      expect(errors, fail("page or console error")).toEqual([]);
      const warm = samples.filter((s) => s.t >= 60);
      // A run too short to judge (a smoke use of the spec) only checks for errors.
      if (warm.length >= 6) {
        const third = Math.floor(warm.length / 3);
        const mid = warm.slice(third, 2 * third);
        const last = warm.slice(2 * third);
        const perMin = slope(warm.map((s) => s.t / 60), warm.map((s) => s.heapMB));
        if (warm[0]!.heapMB > 0) {
          expect(perMin, fail(`heap grows ${perMin.toFixed(2)} MB/min (limit ${HEAP_SLOPE_MB_PER_MIN})`)).toBeLessThan(HEAP_SLOPE_MB_PER_MIN);
          expect(mean(last.map((s) => s.heapMB)), fail("heap in the last third is more than 40% above the middle third")).toBeLessThan(mean(mid.map((s) => s.heapMB)) * 1.4 + 2);
        }
        expect(warm[warm.length - 1]!.nodes - warm[0]!.nodes, fail("DOM node count keeps growing")).toBeLessThan(200);
        const ftMid = mean(mid.map((s) => s.frameMs).filter((x) => x > 0));
        const ftLast = mean(last.map((s) => s.frameMs).filter((x) => x > 0));
        if (ftMid > 0 && ftLast > 0) {
          expect(ftLast - ftMid < 4 || ftLast < ftMid * 1.5, fail(`frame time drifted from ${ftMid.toFixed(1)} ms to ${ftLast.toFixed(1)} ms`)).toBe(true);
        }
        test.info().annotations.push({ type: "soak", description: `heap ${perMin.toFixed(2)} MB/min, frame ${ftLast.toFixed(1)} ms, ${warm[warm.length - 1]!.nodes} nodes` });
      }
    } finally {
      await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 10_000))]);
      await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 10_000))]);
    }
  });
}
