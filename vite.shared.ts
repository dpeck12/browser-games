import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type UserConfig } from "vite";

/**
 * Playgama build only (`--mode playgama`). Their Bridge SDK must be the FIRST script in `<head>`, loaded
 * normally (not async) and not added from code, and `playgama-bridge-config.json` must ship next to
 * index.html (https://wiki.playgama.com/playgama/bridge-sdk/api.md, required steps 1 and 2). The config has
 * no required keys, so an empty object is valid; add module settings here if a game needs them.
 */
export function playgamaPlugin(): Plugin {
  return {
    name: "playgama-bridge",
    transformIndexHtml: {
      order: "post",
      handler: () => [
        { tag: "script", attrs: { src: "https://bridge.playgama.com/v2/stable/playgama-bridge.js" }, injectTo: "head-prepend" },
      ],
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "playgama-bridge-config.json", source: "{}\n" });
    },
  };
}

/**
 * PixiJS's own prebuilt single-file bundle. Bundling PixiJS from source with
 * Vite 8 (Rolldown) split its lazily loaded renderer code across chunks in a
 * way that left Text unregistered in production builds: all text vanished,
 * while dev mode worked. The prebuilt file has no lazy imports to split.
 * Used in dev too, so what we test is what ships.
 *
 * When this alias can go: re-test after any Vite, Rolldown or PixiJS upgrade.
 * Delete the `alias` entry below, run `npx vite build --mode itch` in one game
 * (Ringhop, games/orbit-arcade, is quick), serve the output and look at the title
 * screen in a real browser. If the title, subtitle and "Play" label draw, the
 * alias can be removed from here and from docs/architecture.md. If the screen
 * shows shapes but no text, keep it. A passing typecheck or unit test proves
 * nothing here: the failure is silent (no console error) and only in the
 * production build.
 * Last checked 2026-11-25 with Vite 8.3.8, Rolldown 1.2.19 and PixiJS 8.23.0:
 * without the alias all text is missing, so it is still needed.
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
      // Kept at es2022 on purpose (#219): `esnext` gives a byte-identical bundle (Ringhop, 29 Nov 2026, 893,688 bytes both
      // ways) and `es2020` is 0.7% bigger, so a newer target buys nothing and an older one costs size. The games use
      // top-level await in main.ts, which is ES2022 (Chrome 89, Safari 15, Firefox 89). Evidence: docs/testing-strategy.md.
      target: "es2022",
      assetsInlineLimit: 4096,
      sourcemap: false,
    },
    server: { host: true },
    ...overrides,
  });
}
