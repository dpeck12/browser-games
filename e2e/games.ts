import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));

export interface GameEntry {
  /** Folder name under games/, also the URL path segment. */
  folder: string;
  /** Absolute path of the built site (contains index.html): dist-display/ if present, else dist/. */
  dist: string;
}

/**
 * The build the tests serve. `npm run build:display` writes the default (non-portal) build to
 * dist-display/. Portal builds go to dist/ and have no test hook, so they must not be what we test.
 */
export function distFor(folder: string): string {
  const display = join(ROOT, "games", folder, "dist-display");
  return existsSync(join(display, "index.html")) ? display : join(ROOT, "games", folder, "dist");
}

/**
 * Every game with a build in games/<folder>/dist. A new game is picked up
 * automatically once it has been built. Narrow with env GAMES=a,b.
 */
export function discoverGames(filter: string | undefined = process.env.GAMES): GameEntry[] {
  const only = filter ? filter.split(",").map((s) => s.trim()).filter(Boolean) : null;
  const gamesDir = join(ROOT, "games");
  return readdirSync(gamesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({ folder: d.name, dist: distFor(d.name) }))
    .filter((g) => existsSync(join(g.dist, "index.html")))
    .filter((g) => !only || only.includes(g.folder));
}
