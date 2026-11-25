import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));

export interface GameEntry {
  /** Folder name under games/, also the URL path segment. */
  folder: string;
  /** Absolute path of the built site (contains index.html). */
  dist: string;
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
    .map((d) => ({ folder: d.name, dist: join(gamesDir, d.name, "dist") }))
    .filter((g) => existsSync(join(g.dist, "index.html")))
    .filter((g) => !only || only.includes(g.folder));
}
