import { defineConfig } from "vitest/config";

// Separate config so the root include globs stay untouched. Run: npm run test:frame-rates
export default defineConfig({
  test: { include: ["scripts/**/*.test.ts"], environment: "node" },
});
