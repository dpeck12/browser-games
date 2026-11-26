import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { BgApi } from "../packages/core/src/test-hook-types";
import { discoverGames, ROOT } from "./games";
import { openGame } from "./helpers";
import { selectDevices } from "./devices";

/**
 * Low-end phone approximation (Chromium only, via the DevTools protocol):
 * CPU slowed 4x and a "regular 4G" connection (4 Mbit/s down, 70 ms latency).
 * For each game it measures
 *   - transferred bytes (gzip, like a portal CDN)
 *   - load-to-interactive: from navigation start until the first screen has
 *     drawn text (games with the test hook) or a canvas exists (others)
 *   - frame time over 3 s of the idle title screen: median and 95th percentile
 * and fails over the load budget. Numbers go to test-results/perf/ and
 * `npm run test:display:perf-report` writes docs/display-test-perf.md.
 *
 * Budget: CrazyGames wants a game to load in under 5 s, and never over 30 s.
 */
const LOAD_BUDGET_MS = 5_000;
const HARD_LIMIT_MS = 30_000;
/** Median frame time above this under 4x CPU means the title screen runs below 20 fps. */
const FRAME_MEDIAN_LIMIT_MS = 50;
/**
 * CI (npm run test:display:perf:ci, the load-time job in .github/workflows/ci.yml) runs this with PERF_CPU=1:
 * a CI runner has no GPU, so WebGL is software-rendered, which is already slower than a phone's GPU
 * for the same work. Only the load budget is checked there; frame time needs a real GPU.
 */
const CPU_SLOWDOWN = Number(process.env.PERF_CPU ?? 4);
const CHECK_FRAMES = !process.env.PERF_SKIP_FRAMES;
const NETWORK = { offline: false, latency: 70, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1 * 1024 * 1024) / 8 };

const NO_CORE = new Set(["wobble-wheels"]);
const device = selectDevices("iphone-15").find((d) => d.orientation === "landscape")!;
const OUT = join(ROOT, "test-results", "perf");

for (const game of discoverGames()) {
  test(`${game.folder}: load and frame time under ${CPU_SLOWDOWN}x CPU on 4G`, async ({ playwright, browserName }) => {
    test.skip(browserName !== "chromium", "CPU and network throttling use the Chromium DevTools protocol");
    test.setTimeout(HARD_LIMIT_MS + 30_000);

    const { close, context, page, errors } = await openGame(playwright.chromium, game.folder, device, "", {
      // Open about:blank first; the timed navigation happens below with throttling already on.
      path: "/",
    });
    try {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Network.emulateNetworkConditions", NETWORK);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });

      let bytes = 0;
      cdp.on("Network.loadingFinished", (e: { encodedDataLength: number }) => {
        bytes += e.encodedDataLength;
      });

      const t0 = Date.now();
      await page.goto(`/${game.folder}/`, { waitUntil: "commit" });
      if (NO_CORE.has(game.folder)) {
        await page.waitForSelector("canvas", { state: "attached", timeout: HARD_LIMIT_MS });
      } else {
        await page.waitForFunction(
          () => {
            const bg = window.__bg as BgApi | undefined;
            return !!bg && bg.scene !== null && bg.texts().length > 0;
          },
          undefined,
          { timeout: HARD_LIMIT_MS, polling: 50 },
        );
      }
      const loadMs = Date.now() - t0;

      // Frame times on the idle first screen, still throttled.
      await page.waitForTimeout(500);
      const frames = await page.evaluate(
        () =>
          new Promise<number[]>((resolve) => {
            const out: number[] = [];
            let last = performance.now();
            const end = last + 3000;
            const tick = (now: number) => {
              out.push(now - last);
              last = now;
              if (now < end) requestAnimationFrame(tick);
              else resolve(out);
            };
            requestAnimationFrame(tick);
          }),
      );
      frames.shift(); // the first interval includes the wait for the first frame
      const sorted = [...frames].sort((a, b) => a - b);
      const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
      const result = {
        game: game.folder,
        device: device.id,
        cpuSlowdown: CPU_SLOWDOWN,
        network: "4 Mbit/s, 70 ms latency",
        loadMs,
        transferredKB: Math.round(bytes / 1024),
        frameMedianMs: Math.round(at(0.5) * 10) / 10,
        frameP95Ms: Math.round(at(0.95) * 10) / 10,
        frames: frames.length,
      };
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, `${game.folder}.json`), JSON.stringify(result, null, 1));
      test.info().annotations.push({
        type: "perf",
        description: `load ${(loadMs / 1000).toFixed(1)} s, ${result.transferredKB} KB, frame median ${result.frameMedianMs} ms, p95 ${result.frameP95Ms} ms`,
      });

      expect(loadMs, `load-to-interactive over the ${HARD_LIMIT_MS / 1000} s hard limit`).toBeLessThan(HARD_LIMIT_MS);
      expect(loadMs, `load-to-interactive over the ${LOAD_BUDGET_MS / 1000} s budget`).toBeLessThan(LOAD_BUDGET_MS);
      if (CHECK_FRAMES) expect(result.frameMedianMs, "median frame time on the title screen under 4x CPU").toBeLessThan(FRAME_MEDIAN_LIMIT_MS);
      expect(errors, "console/page/network errors").toEqual([]);
    } finally {
      await close();
    }
  });
}
