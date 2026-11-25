// Static server for display tests: serves every games/<folder>/dist at /<folder>/.
// Usage: node e2e/serve.mjs [port]
import { createServer } from "node:http";
import { existsSync, readdirSync, statSync, createReadStream } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.argv[2] ?? process.env.DISPLAY_TEST_PORT ?? 4399);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain",
};

const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".wasm", ".txt"]);

const games = new Set(
  readdirSync(join(root, "games"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name),
);

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/plain" }).end("display-test server");
    return;
  }
  // Portal-embed harness: /_harness/frame?g=<game>&w=907&h=510 puts the game in an iframe of that size.
  if (url.pathname === "/_harness/frame") {
    const g = url.searchParams.get("g") ?? "";
    const w = Number(url.searchParams.get("w"));
    const h = Number(url.searchParams.get("h"));
    if (!games.has(g) || !(w > 0) || !(h > 0)) {
      res.writeHead(400).end("need g=<game>&w=<px>&h=<px>");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(
      `<!doctype html><meta charset="utf-8"><title>${g} in ${w}x${h}</title>` +
        `<body style="margin:0;padding:40px;background:#2b2f3a"><iframe id="game" src="/${g}/" style="display:block;border:0;width:${w}px;height:${h}px;background:#000" allow="autoplay; fullscreen"></iframe></body>`,
    );
    return;
  }
  const parts = decodeURIComponent(url.pathname).split("/").filter(Boolean);
  const folder = parts.shift();
  if (!folder || !games.has(folder)) {
    res.writeHead(404).end("unknown game");
    return;
  }
  // dist-display/ (npm run build:display, always the default non-portal build) wins over dist/,
  // which portal builds overwrite and which then has no test hook.
  const display = join(root, "games", folder, "dist-display");
  const dist = existsSync(join(display, "index.html")) ? display : join(root, "games", folder, "dist");
  if (url.pathname === `/${folder}`) {
    res.writeHead(301, { Location: `/${folder}/` }).end();
    return;
  }
  let file = normalize(join(dist, ...parts));
  if (!file.startsWith(dist + sep) && file !== dist) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    res.writeHead(404).end("not found");
    return;
  }
  // Portals serve compressed text, so compress here too: transfer sizes and load times then
  // resemble a real CDN instead of the raw files.
  const ext = extname(file);
  const gzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
  res.writeHead(200, {
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
    "Cache-Control": "no-store",
    ...(gzip ? { "Content-Encoding": "gzip", Vary: "Accept-Encoding" } : {}),
  });
  // A file can vanish mid-stream (a rebuild empties dist/). Drop that request; do not crash the server.
  const src = createReadStream(file);
  const fail = () => res.destroy();
  src.on("error", fail);
  res.on("error", () => src.destroy());
  if (gzip) {
    const z = createGzip({ level: 6 });
    z.on("error", fail);
    src.pipe(z).pipe(res);
  } else src.pipe(res);
})
  .on("error", (e) => console.error("display-test server error:", e.message))
  .listen(port, "127.0.0.1", () => console.log(`display-test server on http://127.0.0.1:${port}/<game>/`));
