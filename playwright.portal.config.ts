import { defineConfig } from "@playwright/test";

/**
 * Portal reviewer simulation (epic #227). Builds the portal package for each game, unzips it, serves exactly
 * those files and checks them the way a portal reviewer would. Own config so the display tests never pick it up.
 * Env: PORTAL=gamepix (default)  GAMES=a,b  ZIPS=release (test the zips already in release/)  ZIP=<path>
 * Run: npm run test:portal. Report: test-results/portal-report.md.
 */
export default defineConfig({
  testDir: "e2e-portal",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results/portal-artifacts",
  // Each test builds or unpacks a package and starts its own browser; software WebGL is slow when crowded.
  workers: process.env.CI ? 2 : 3,
  retries: 0,
  timeout: 120_000,
  reporter: [["list"], ["json", { outputFile: "test-results/portal-results.json" }]],
});
