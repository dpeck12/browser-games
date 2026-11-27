import { defineConfig } from "@playwright/test";

/** Long-running specs have their own config (playwright.long.config.ts): monkey, saves, autoplay, soak. */
export const LONG_SPECS = ["**/monkey.spec.ts", "**/saves.spec.ts", "**/autoplay.spec.ts", "**/soak.spec.ts"];

const PORT = Number(process.env.DISPLAY_TEST_PORT ?? 4399);

/**
 * Display tests: every built game x a matrix of screen sizes.
 * Build first (npm run build), then npm run test:display.
 * Env: GAMES=a,b  DEVICES=quick|all|phone,tablet,...  See docs/display-testing.md.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  // Perf numbers only mean something on an idle machine with the real GPU, so the perf spec runs
  // on its own: npm run test:display:perf.
  testIgnore: [...(process.env.PERF ? [] : ["**/perf.spec.ts"]), ...LONG_SPECS],
  outputDir: "test-results/artifacts",
  fullyParallel: true,
  // Games render with software WebGL in headless Chromium; more workers than
  // about a third of the cores makes heavy games time out.
  workers: process.env.CI ? 2 : 4,
  // One retry everywhere: the first few tests of a big run sometimes time out while several
  // browsers start at once. A retried pass is reported as "flaky", so it stays visible.
  retries: 1,
  reporter: [["list"], ["html", { outputFolder: "test-results/report", open: "never" }]],
  // CI renders WebGL in software on a small runner, so a test there needs much longer.
  timeout: process.env.CI ? 150_000 : 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `node e2e/serve.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
