import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * The long specs: monkey (#200), saves (#201), autoplay (#202), soak (#206). They play a real build for a
 * minute or more per game, so they stay out of the default display run. Run one with
 * `npm run test:monkey`, `test:saves`, `test:autoplay` or `test:soak`; narrow with GAMES=a,b.
 * Needs `npm run build:display` first.
 */
// One base seed for the whole run, shared with the workers through the environment. Replay a failure with MONKEY_SEED=<n>.
process.env.MONKEY_SEED ??= String(Math.floor(Math.random() * 2 ** 32));
console.log(`MONKEY_SEED=${process.env.MONKEY_SEED}`);

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: ["**/monkey.spec.ts", "**/saves.spec.ts", "**/autoplay.spec.ts", "**/soak.spec.ts"],
  // A failed monkey run should show its seed once, not retry into a different random run.
  retries: 0,
  // Games start slowly when several browsers share one GPU; two at a time keeps the timings honest.
  workers: 2,
  timeout: 15 * 60_000,
  reporter: [["list"], ["html", { outputFolder: "test-results/report-long", open: "never" }]],
});
