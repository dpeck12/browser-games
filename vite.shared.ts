import { defineConfig, type UserConfig } from "vite";

/**
 * Shared Vite config for every game.
 *
 * Portal rules (Poki, CrazyGames) require a self-contained build: no CDN
 * scripts, fonts or assets fetched at runtime. Relative `base` lets the build
 * run from whatever path the portal serves it under.
 */
export function gameConfig(overrides: UserConfig = {}): UserConfig {
  return defineConfig({
    base: "./",
    build: {
      target: "es2022",
      assetsInlineLimit: 4096,
      sourcemap: false,
    },
    server: { host: true },
    ...overrides,
  });
}
