import { defineConfig } from "vitest/config";

/** Vitest config for mutation testing (stryker.config.json): Merge Dock's tests only, no coverage, no parallel module reuse. */
export default defineConfig({
  test: {
    // Only the fast rule tests. The bot-simulation tuning tests (days, dock-full, rate-audit, economy, curve, modes) run
    // for seconds each and prove balance, not rules; mutation testing reruns the suite per mutant, so they stay out.
    include: [
      "games/merge-dock/src/sim/dock.test.ts",
      "games/merge-dock/src/upgrades.test.ts",
      "games/merge-dock/src/progress.test.ts",
      "games/merge-dock/src/property.test.ts",
      "games/merge-dock/src/coverage-gaps.test.ts",
      "games/merge-dock/src/rules.test.ts",
      "games/merge-dock/src/cargo.test.ts",
      "games/merge-dock/src/goal.test.ts",
    ],
    environment: "node",
    testTimeout: 60_000,
  },
});
