import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type UserConfig } from "vite";

const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Every file under `dir` (relative paths with forward slashes). */
function filesUnder(dir: string, prefix = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const rel = prefix ? `${prefix}/${name}` : name;
    return statSync(join(dir, name)).isDirectory() ? filesUnder(join(dir, name), rel) : [rel];
  });
}

/**
 * Rosebud build only (`--mode rosebud`, #307). Rosebud accepts text files as HTML, JS, CSS and JSON, and binary media only
 * inside `assets/` (it rejects `fonts/barlow-600.woff2` with `media_path`). So after the bundle is written this moves the
 * public media folders under `assets/`, points the `./<folder>/` string constants in the bundle at the new place, and folds
 * every `.md` and `.txt` file (credits, licences; the Barlow font's OFL text must travel with it) into one `credits.html`.
 * `folders` are the public subfolders that hold media.
 */
export function rosebudLayoutPlugin(folders: readonly string[] = ["fonts", "music", "sfx"]): Plugin {
  return {
    name: "rosebud-layout",
    apply: "build",
    writeBundle(options) {
      const dir = options.dir;
      if (!dir) return;
      // 1. Text notices into one page.
      const notices = filesUnder(dir).filter((f) => /\.(md|txt)$/i.test(f)).sort();
      const sections = notices.map((f) => `<h2>${escapeHtml(f)}</h2>\n<pre>${escapeHtml(readFileSync(join(dir, f), "utf8"))}</pre>`);
      for (const f of notices) rmSync(join(dir, f));
      for (const sub of readdirSync(dir)) {
        const p = join(dir, sub);
        if (statSync(p).isDirectory() && sub !== "assets" && filesUnder(p).length === 0) rmSync(p, { recursive: true });
      }
      if (sections.length) {
        const html = `<!doctype html>\n<html lang="en"><head><meta charset="UTF-8"><title>Credits and licences</title></head><body>\n<h1>Credits and licences</h1>\n${sections.join("\n")}\n</body></html>\n`;
        writeFileSync(join(dir, "credits.html"), html);
      }
      // 2. Media under assets/.
      mkdirSync(join(dir, "assets"), { recursive: true });
      const moved = folders.filter((f) => existsSync(join(dir, f)));
      for (const f of moved) renameSync(join(dir, f), join(dir, "assets", f));
      // 3. References.
      for (const rel of filesUnder(dir).filter((f) => /\.(js|css|html)$/.test(f))) {
        const file = join(dir, rel);
        let text = readFileSync(file, "utf8");
        const before = text;
        for (const f of moved) text = text.split(`./${f}/`).join(`./assets/${f}/`);
        if (text !== before) writeFileSync(file, text);
      }
    },
  };
}

/**
 * Playgama build only (`--mode playgama`). Their Bridge SDK must be the FIRST script in `<head>`, loaded
 * normally (not async) and not added from code, and `playgama-bridge-config.json` must ship next to
 * index.html (https://wiki.playgama.com/playgama/bridge-sdk/api.md, required steps 1 and 2). The config has
 * no required keys, so an empty object is valid. A game with a Bridge SaaS leaderboard passes `leaderboard`
 * (https://wiki.playgama.com/playgama/bridge-sdk/saas/leaderboards.md): the game's public token and the id the
 * game code uses. The token is public by design (it is shown in the developer dashboard and ships in the build).
 */
export interface PlaygamaLeaderboardConfig {
  publicToken: string;
  id: string;
}

/** The `playgama-bridge-config.json` text for a build: `{}` unless a SaaS leaderboard is configured. */
export function playgamaBridgeConfig(options: { leaderboard?: PlaygamaLeaderboardConfig } = {}): string {
  const lb = options.leaderboard;
  if (!lb) return "{}\n";
  const config = {
    saas: { publicToken: lb.publicToken, leaderboards: { platforms: ["playgama", "qa_tool"] } },
    leaderboards: [{ id: lb.id }],
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

export function playgamaPlugin(options: { leaderboard?: PlaygamaLeaderboardConfig } = {}): Plugin {
  return {
    name: "playgama-bridge",
    transformIndexHtml: {
      order: "post",
      handler: () => [
        { tag: "script", attrs: { src: "https://bridge.playgama.com/v2/stable/playgama-bridge.js" }, injectTo: "head-prepend" },
      ],
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "playgama-bridge-config.json", source: playgamaBridgeConfig(options) });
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
