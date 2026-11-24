import { fileURLToPath } from "node:url";
import { defineConfig, type UserConfig } from "vite";

/**
 * PixiJS's own prebuilt single-file bundle. Bundling PixiJS from source with
 * Vite 8 (Rolldown) split its lazily loaded renderer code across chunks in a
 * way that left Text unregistered in production builds: all text vanished,
 * while dev mode worked. The prebuilt file has no lazy imports to split.
 * Used in dev too, so what we test is what ships.
 */
const PIXI_BUNDLE = fileURLToPath(new URL("./node_modules/pixi.js/dist/pixi.min.mjs", import.meta.url));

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
    resolve: {
      alias: [{ find: /^pixi\.js$/, replacement: PIXI_BUNDLE }],
    },
    build: {
      target: "es2022",
      assetsInlineLimit: 4096,
      sourcemap: false,
    },
    server: { host: true },
    ...overrides,
  });
}
