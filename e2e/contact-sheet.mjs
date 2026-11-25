// Builds test-results/shots/index.html: one section per game, one thumbnail per device.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(fileURLToPath(new URL("..", import.meta.url)), "test-results", "shots");
if (!existsSync(dir)) {
  console.error("No screenshots yet. Run npm run test:display:shots first.");
  process.exit(1);
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const games = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

const sections = games
  .map((g) => {
    const shots = readdirSync(join(dir, g)).filter((f) => f.endsWith(".png")).sort();
    const cells = shots
      .map((f) => {
        const id = f.replace(/\.png$/, "");
        return `<figure><a href="${esc(g)}/${esc(f)}"><img loading="lazy" src="${esc(g)}/${esc(f)}" alt="${esc(g)} ${esc(id)}"></a><figcaption>${esc(id)}</figcaption></figure>`;
      })
      .join("");
    return `<section><h2>${esc(g)}</h2><div class="row">${cells}</div></section>`;
  })
  .join("\n");

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Display test contact sheet</title>
<style>
  body{margin:0;padding:16px;font:14px system-ui,sans-serif;background:#12151c;color:#e6e9f2}
  h1{font-size:20px} h2{font-size:16px;margin:24px 0 8px;border-bottom:1px solid #2a3040;padding-bottom:4px}
  .row{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}
  figure{margin:0} img{display:block;height:220px;width:auto;border:1px solid #2a3040;background:#000}
  figcaption{font-size:11px;color:#9aa6d6;margin-top:2px}
</style></head><body>
<h1>Display test contact sheet</h1><p>${games.length} games. Click a thumbnail for the full-size capture.</p>
${sections}
</body></html>`;

writeFileSync(join(dir, "index.html"), html);
console.log(`Wrote ${join(dir, "index.html")}`);
