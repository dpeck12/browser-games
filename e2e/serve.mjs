// Static server for display tests: serves every games/<folder>/dist at /<folder>/.
// Usage: node e2e/serve.mjs [port]
import { createServer } from "node:http";
import { existsSync, readdirSync, statSync, createReadStream } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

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
  const parts = decodeURIComponent(url.pathname).split("/").filter(Boolean);
  const folder = parts.shift();
  if (!folder || !games.has(folder)) {
    res.writeHead(404).end("unknown game");
    return;
  }
  const dist = join(root, "games", folder, "dist");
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
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "Cache-Control": "no-store",
  });
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`display-test server on http://127.0.0.1:${port}/<game>/`));
