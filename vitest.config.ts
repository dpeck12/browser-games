import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "games/*/src/**/*.test.ts"],
    environment: "node",
    // Sim tests are pure and share no global state, so reusing module graphs between files saves about 30 s.
    // If a test ever needs a clean module registry, call vi.resetModules() in that file.
    isolate: false,
    // Level solvers and AI-vs-AI matches run thousands of physics steps;
    // they take a few seconds each, longer when test files run in parallel.
    testTimeout: 60_000 * Number(process.env.TEST_TIMEOUT_SCALE ?? 1), // verify.mjs sets 3: the gate often runs while other sessions load the machine
    coverage: {
      provider: "v8",
      include: ["games/*/src/sim/**/*.ts", "packages/*/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/test-*.ts", "**/*.d.ts"],
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: "test-results/coverage",
    },
  },
});
