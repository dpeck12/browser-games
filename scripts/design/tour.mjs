// Drives a BUILT game (games/<folder>/dist) through its screens and saves screenshots, so a restyle can be judged
// on the title, play, pause and later screens, not only the title.
// Usage: node scripts/design/tour.mjs <folder> <outDir> [portOffset]
//   Run from the repo (or worktree) root after building the game. It starts its own static server on a free-ish
//   port (4500 + offset, offset defaults to a number from the process id) so it never reuses another process's build.
// Steps: title, click the Play-like button, tap and press Space, keep tapping, Escape (pause), keep going, final.
// Games differ, so check the PNGs: a step that did not reach a new screen shows the previous one again.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [folder, outDir, offsetArg] = process.argv.slice(2);
if (!folder || !outDir) {
  console.error("usage: node scripts/design/tour.mjs <folder> <outDir> [portOffset]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const port = 4500 + (offsetArg ? Number(offsetArg) : process.pid % 400);
const server = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  await sleep(1200);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/${folder}/`);
  await page.waitForFunction(() => window.__bg && window.__bg.interactives, null, { timeout: 15000 });
  await sleep(1500);

  const shots = [];
  const shot = async (name) => {
    const file = join(outDir, `${String(shots.length + 1).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const centre = async () => {
    const a = await page.evaluate(() => window.__bg.view.area);
    return { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  };
  const clickStart = async () => {
    const items = await page.evaluate(() => window.__bg.interactives().map((i) => ({ label: i.label, x: i.x, y: i.y, width: i.width, height: i.height })));
    const pick = items.find((i) => /play|start|begin|quick|new|go|tap/i.test(i.label)) ?? items.find((i) => i.label) ?? items[0];
    // Some buttons report a bounding box that includes the origin, so click the button's own label text when it can be found.
    const texts = pick ? await page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height }))) : [];
    const label = pick && texts.find((t) => t.text.trim().toLowerCase() === pick.label.trim().toLowerCase());
    if (label) await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
    else if (pick) await page.mouse.click(pick.x + pick.width / 2, pick.y + pick.height / 2);
    else { const c = await centre(); await page.mouse.click(c.x, c.y); }
  };

  await shot("title");
  // Some games ignore Play until they are ready, so keep clicking until the scene changes (up to about 10 s).
  const serial0 = await page.evaluate(() => window.__bg.sceneSerial);
  for (let i = 0; i < 10; i++) {
    await clickStart();
    await sleep(1000);
    if ((await page.evaluate(() => window.__bg.sceneSerial)) !== serial0) break;
  }
  await shot("after-play-click");
  const c = await centre();
  await page.keyboard.press("Space");
  await page.mouse.click(c.x, c.y);
  await sleep(1500);
  await shot("play-1");
  for (let i = 0; i < 8; i++) { await page.mouse.click(c.x + (i % 2 ? 120 : -120), c.y); await sleep(500); }
  await shot("play-2");
  await page.keyboard.press("Escape");
  await sleep(700);
  await shot("pause");
  await page.keyboard.press("Escape");
  await sleep(500);
  for (let i = 0; i < 30; i++) { await page.mouse.click(c.x + ((i * 97) % 500) - 250, c.y + ((i * 53) % 200) - 100); await sleep(450); }
  await shot("later");
  await browser.close();
  console.log(`${shots.length} screenshots in ${outDir}`);
  for (const s of shots) console.log(" ", s);
  if (errors.length) console.log("page errors:", errors.slice(0, 3).join(" | "));
} finally {
  server.kill();
}
