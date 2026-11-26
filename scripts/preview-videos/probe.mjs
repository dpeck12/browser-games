// Dev helper: load each game, skip the teach demo, click through the menu, dump scene/texts/interactives and a screenshot.
// usage: node scripts/preview-videos/probe.mjs <game> [clickText-regex ...]   (screenshots to release/cover-work/)
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
const root = fileURLToPath(new URL("../..", import.meta.url));
const [game, ...clicks] = process.argv.slice(2);
mkdirSync(`${root}release/cover-work`, { recursive: true });
const port = 4860 + (process.pid % 100);
const server = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore", cwd: root });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await sleep(1200);
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.addInitScript(() => {
    const g = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { return String(k).includes("taught:") ? "true" : g.call(this, k); };
  });
  p.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 200)));
  await p.goto(`http://127.0.0.1:${port}/${game}/`);
  await p.waitForFunction(() => window.__bg && window.__bg.interactives, null, { timeout: 20000 });
  await sleep(1500);
  const dump = async (tag) => {
    const r = await p.evaluate(() => ({ scene: window.__bg.scene, view: window.__bg.view.scale, area: window.__bg.view.area, texts: window.__bg.texts().map((t) => `${t.text}@${Math.round(t.x)},${Math.round(t.y)}`), ints: window.__bg.interactives().map((i) => `${i.label}@${Math.round(i.x)},${Math.round(i.y)} ${Math.round(i.width)}x${Math.round(i.height)}`) }));
    console.log(`--- ${tag} scene=${r.scene} scale=${r.view} area=${JSON.stringify(r.area)}\nTEXTS: ${r.texts.join(" | ")}\nINTS: ${r.ints.join(" | ")}`);
    await p.screenshot({ path: `${root}release/cover-work/${game}-${tag}.png` });
  };
  await dump("0menu");
  let n = 1;
  for (const c of clicks) {
    const re = new RegExp(c, "i");
    const ok = await p.evaluate((src) => {
      const re = new RegExp(src[0], src[1]);
      const t = window.__bg.texts().find((x) => re.test(x.text.trim()));
      return t ? [t.x + t.width / 2, t.y + t.height / 2] : null;
    }, [re.source, re.flags]);
    if (ok) await p.mouse.click(...ok); else console.log("no text", c);
    await sleep(1800);
    await dump(`${n++}`);
  }
  await b.close();
} finally { server.kill(); }
