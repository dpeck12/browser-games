import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Portal reviewer simulation (epic #227). Takes the zip a portal would get, unpacks it, serves exactly those
 * files in a portal-sized iframe and lets the specs look at it the way a reviewer does: from outside, with no
 * test hook (portal builds have none).
 */
export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const PORTAL = process.env.PORTAL ?? "gamepix";

export interface PortalGame {
  folder: string;
  title: string;
  /** File-name prefix of the release zips: the title in kebab case ("Beam Blend" -> "beam-blend"). */
  slug: string;
}

/** Every game that has a `.env.<portal>` file, i.e. one the portal build exists for. Narrow with GAMES=a,b. */
export async function portalGames(portal = PORTAL): Promise<PortalGame[]> {
  const { BRIEFS } = (await import(pathToFileURL(join(ROOT, "scripts/design/briefs.mjs")).href)) as {
    BRIEFS: Record<string, { title: string }>;
  };
  // Merge Dock only until it is perfect (decision 2026-11-27). GAMES=all or GAMES=a,b widens it.
  const wanted = process.env.GAMES ?? "merge-dock";
  const only = wanted === "all" ? undefined : wanted.split(",").map((s) => s.trim()).filter(Boolean);
  return Object.entries(BRIEFS)
    .filter(([folder]) => existsSync(join(ROOT, "games", folder, `.env.${portal}`)))
    .filter(([folder]) => !only || only.includes(folder))
    .map(([folder, v]) => ({ folder, title: v.title, slug: v.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }));
}

/** bsdtar ships with Windows 10+ and reads and writes zips; Git's GNU tar does not. */
function zipTool(): string {
  return process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
}

export interface Package {
  /** Directory the zip was unpacked into: exactly what the portal serves. */
  dir: string;
  zip: string;
  /** "release/<file>" for an existing zip, "fresh build" for one built just now. */
  source: string;
}

const cache = new Map<string, Package>();

/**
 * The package for a game on a portal. By default a fresh portal build of the current code, zipped with forward
 * slashes and unpacked again, so what is tested is what would be uploaded today. With ZIPS=release it takes the
 * newest `release/<slug>-<portal>-*.zip` instead (what was already uploaded). With ZIP=<path> it takes that file.
 */
export function packageFor(game: PortalGame, portal = PORTAL): Package {
  const key = `${game.folder}:${portal}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const work = mkdtempSync(join(tmpdir(), `portal-review-${game.folder}-`));
  let zip: string;
  let source: string;
  const given = process.env.ZIP;
  if (given) {
    zip = given;
    source = given;
  } else if (process.env.ZIPS === "release") {
    const rel = join(ROOT, "release");
    const found = readdirSync(rel)
      .filter((f) => f.startsWith(`${game.slug}-${portal}-`) && f.endsWith(".zip"))
      .map((f) => ({ f, t: statSync(join(rel, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)[0];
    if (!found) throw new Error(`no release/${game.slug}-${portal}-*.zip`);
    zip = join(rel, found.f);
    source = `release/${found.f}`;
  } else {
    const out = join(work, "build");
    execFileSync("npx", ["vite", "build", "--mode", portal, "--outDir", out, "--emptyOutDir"], {
      cwd: join(ROOT, "games", game.folder),
      stdio: "pipe",
      shell: true,
    });
    zip = join(work, `${game.slug}-${portal}.zip`);
    // Name the top-level entries instead of "." so the zip has no "./" prefix (portals and Game Jolt choke on it).
    execFileSync(zipTool(), ["-a", "-cf", zip, "-C", out, ...readdirSync(out)], { stdio: "pipe" });
    source = "fresh build";
  }
  const dir = join(work, "unzipped");
  mkdirSync(dir, { recursive: true });
  execFileSync(zipTool(), ["-xf", zip, "-C", dir], { stdio: "pipe" });
  if (!existsSync(join(dir, "index.html"))) throw new Error(`${zip}: no index.html at the zip root`);
  const pkg = { dir, zip, source };
  cache.set(key, pkg);
  return pkg;
}

/** All files under a directory, as zip-style relative paths with forward slashes. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff2": "font/woff2",
  ".woff": "font/woff", ".txt": "text/plain", ".md": "text/plain",
};

export interface ZipServer {
  url: string;
  /** Request paths that answered 404, so a file missing from the zip is a failure, not a silent gap. */
  missing: string[];
  close(): Promise<void>;
}

/** Serves a package at /game/ and a portal-style frame page at /_frame?w=&h=. Nothing else is reachable. */
export function serveZip(dir: string): Promise<ZipServer> {
  const missing: string[] = [];
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname === "/_frame") {
      const w = Number(url.searchParams.get("w"));
      const h = Number(url.searchParams.get("h"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(
        `<!doctype html><meta charset="utf-8"><title>portal frame ${w}x${h}</title>` +
          `<body style="margin:0;background:#2b2f3a"><iframe id="game" src="/game/" style="display:block;border:0;width:${w}px;height:${h}px;background:#000" allow="autoplay; fullscreen"></iframe></body>`,
      );
      return;
    }
    if (!url.pathname.startsWith("/game/")) {
      res.writeHead(404).end();
      return;
    }
    let file = normalize(join(dir, decodeURIComponent(url.pathname.slice("/game/".length))));
    if (!file.startsWith(dir)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) {
      if (!/favicon/i.test(url.pathname)) missing.push(url.pathname);
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({ url: `http://127.0.0.1:${port}`, missing, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

/** Other portals' names. A build for one portal must not show any of them to a player or a reviewer. */
export const PORTAL_NAMES: { id: string; re: RegExp }[] = [
  { id: "crazygames", re: /crazy\s?games/i },
  { id: "gamepix", re: /game\s?pix/i },
  { id: "poki", re: /\bpoki\b/i },
  { id: "itch", re: /\bitch(\.io)?\b/i },
  { id: "gamedistribution", re: /game\s?distribution/i },
  { id: "gamemonetize", re: /game\s?monetize/i },
  { id: "y8", re: /\by8(\.com)?\b/i },
  { id: "kongregate", re: /kongregate/i },
  { id: "newgrounds", re: /newgrounds/i },
  { id: "gamejolt", re: /game\s?jolt/i },
  { id: "playgama", re: /playgama/i },
];

/** Same GPU choice as e2e/helpers.ts: software WebGL is several times slower, so use the real GPU on a Windows dev machine. */
export function launchArgs(): string[] {
  const useGpu = process.env.DISPLAY_TEST_GPU ? process.env.DISPLAY_TEST_GPU === "1" : !process.env.CI && process.platform === "win32";
  return useGpu ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [];
}
