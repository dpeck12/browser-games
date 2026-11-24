import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "games/*/src/**/*.test.ts"],
    environment: "node",
    // Level solvers and AI-vs-AI matches run thousands of physics steps;
    // they take a few seconds each, longer when test files run in parallel.
    testTimeout: 60_000,
  },
});
