// Static covers for the third-set games: a mid-play screenshot of the real game plus the title in the game's
// theme font, drawn on a canvas in headless Chrome (no ffmpeg, no image library).
//
// Usage (from the repo root, after the games are built into dist-display):
//   node scripts/preview-videos/covers.mjs [game ...]       every game in SCRIPTS, or the named ones
//   node scripts/preview-videos/covers.mjs hold-still --out release/itch-covers
// Output: <out>/<game>-cover-630x500.png, -1x1-1080x1080.png, -2x3-1080x1620.png, -16x9-1280x720.png
// (the 630x500 name matches the older itch covers; the other three follow the preview-video ratio names).
// The shot is taken `shotAt` seconds (default 7) into the same play script the preview videos use.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { FOCUS, SCRIPTS, TAUGHT_INIT, cropFor } from "./scripts.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const out = resolve(root, flag("out", "release/itch-covers"));
const named = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const games = named.length ? named : Object.keys(SCRIPTS);
mkdirSync(out, { recursive: true });

const SIZES = [
  { suffix: "cover-630x500", w: 630, h: 500 },
  { suffix: "cover-1x1-1080x1080", w: 1080, h: 1080 },
  { suffix: "cover-2x3-1080x1620", w: 1080, h: 1620 },
  { suffix: "cover-16x9-1280x720", w: 1280, h: 720 },
];

const port = 5200 + Math.floor(Math.random() * 3000); // random, so two runs (or another tool's server) never clash
const server = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore", cwd: root });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gpuArgs = process.platform === "win32" ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [];

/** Reads the title, colours and display font out of a game's generated theme.ts. */
function readTheme(game) {
  const src = readFileSync(join(root, "games", game, "src", "theme.ts"), "utf8");
  const pick = (re, fallback) => (src.match(re) ?? [])[1] ?? fallback;
  const family = pick(/display:\s*"([^"]+)"/);
  const fontUrl = src.match(new RegExp(`family:\\s*"${family}",\\s*weight:\\s*700,\\s*url:\\s*"\\./([^"]+)"`))?.[1];
  return {
    name: pick(/name:\s*"([^"]+)"/),
    family,
    fontFile: fontUrl ? join(root, "games", game, "public", fontUrl) : null,
    upper: pick(/titleCase:\s*"(\w+)"/) === "upper",
    text: pick(/\btext:\s*"(#[0-9a-fA-F]+)"/, "#ffffff"),
    ink: pick(/\bink:\s*"(#[0-9a-fA-F]+)"/, "#000000"),
    bg: pick(/\bbg:\s*"(#[0-9a-fA-F]+)"/, "#000000"),
    primary: pick(/\bprimary:\s*"(#[0-9a-fA-F]+)"/, "#ffffff"),
  };
}

/** Runs in a plain page: crops the shot to each size and draws the title band. */
async function compose({ shot, theme, fontB64, sizes, crops, top }) {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
  if (fontB64) {
    const bin = Uint8Array.from(atob(fontB64), (c) => c.charCodeAt(0));
    const face = new FontFace(theme.family, bin.buffer);
    await face.load();
    document.fonts.add(face);
  }
  const results = [];
  for (const [i, s] of sizes.entries()) {
    const c = crops[i];
    const cv = document.createElement("canvas");
    cv.width = s.w;
    cv.height = s.h;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, s.w, s.h);
    // Title band: a dark gradient from the bottom so the title reads on any scene, then the title with a heavy outline.
    // top: true (script.titleTop) puts the title at the top for games whose action sits at the bottom.
    const g = top ? ctx.createLinearGradient(0, s.h * 0.5, 0, 0) : ctx.createLinearGradient(0, s.h * 0.5, 0, s.h);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.78)");
    ctx.fillStyle = g;
    ctx.fillRect(0, top ? 0 : s.h * 0.5, s.w, s.h * 0.5);
    const title = theme.upper ? theme.name.toUpperCase() : theme.name;
    const maxW = s.w * 0.86;
    const words = title.split(" ");
    const half = Math.ceil(words.length / 2);
    const twoLines = words.length > 1 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : null;
    const fontAt = (px) => (ctx.font = `700 ${px}px "${theme.family}", sans-serif`);
    // One line if it fits at a readable size; otherwise two lines, sized so both stay inside the band.
    let size = Math.min(s.h * 0.2, s.w * 0.2);
    let lines = null;
    for (; size >= s.h * 0.1; size -= 2) {
      fontAt(size);
      if (ctx.measureText(title).width <= maxW) {
        lines = [title];
        break;
      }
    }
    if (!lines) {
      size = Math.min(s.h * 0.15, s.w * 0.17);
      for (; size > 16; size -= 2) {
        fontAt(size);
        if (!twoLines || Math.max(...twoLines.map((l) => ctx.measureText(l).width)) <= maxW) break;
      }
      lines = twoLines ?? [title];
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const lh = size * 1.05;
    const cy = (top ? s.h * 0.1 + size * 0.55 : s.h - s.h * 0.1 - size * 0.55) + (top ? 1 : -1) * ((lines.length - 1) * lh) / 2;
    lines.forEach((line, k) => {
      const y = cy + k * lh;
      ctx.lineWidth = Math.max(5, size * 0.12);
      ctx.strokeStyle = "#0a0a12";
      ctx.strokeText(line, s.w / 2, y + size * 0.04);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(line, s.w / 2, y);
    });
    results.push({ suffix: s.suffix, b64: cv.toDataURL("image/png").split(",")[1] });
  }
  return results;
}

try {
  await sleep(1500);
  const browser = await chromium.launch({ args: gpuArgs });
  const plain = await chromium.launch();
  for (const game of games) {
    try {
      const script = SCRIPTS[game];
      if (!script) throw new Error("no script");
      const theme = readTheme(game);
      const page = await (script.noGpu ? plain : browser).newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
      await page.addInitScript(TAUGHT_INIT);
      page.on("pageerror", () => {});
      await page.goto(`http://127.0.0.1:${port}/${game}/${script.query ?? ""}`);
      await page.waitForFunction(() => window.__bg && window.__bg.interactives, null, { timeout: 20000 });
      await sleep(1500);
      const view = await page.evaluate(() => ({ area: window.__bg.view.area, scale: window.__bg.view.scale }));
      const at = ([x, y]) => [view.area.x + x * view.scale, view.area.y + y * view.scale];
      const clickText = async (re) => {
        const texts = await page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height })));
        const t = texts.find((x) => re.test(x.text.trim()));
        if (!t) return false;
        await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
        return true;
      };
      const drag = async (a, b) => {
        await page.mouse.move(...at(a));
        await page.mouse.down();
        await page.mouse.move(...at(b), { steps: 10 });
        await page.mouse.up();
      };
      const hold = async (p, ms, to) => {
        await page.mouse.move(...at(p));
        await page.mouse.down();
        if (to) await page.mouse.move(...at(to), { steps: 12 });
        await sleep(ms);
        await page.mouse.up();
      };
      const ctl = { click: (p) => page.mouse.click(...at(p)), clickText, drag, hold, key: (k, h = 40) => page.keyboard.press(k, { delay: h }), sleep, page, at };
      await script.enter(ctl);
      const shotAt = (script.shotAt ?? 7) * 1000;
      const start = Date.now();
      let step = 0;
      while (Date.now() - start < shotAt) await script.act(ctl, step++, Date.now() - start);
      const shot = (await page.screenshot({ type: "png", clip: { x: view.area.x, y: view.area.y, width: 1280 * view.scale, height: 720 * view.scale } })).toString("base64");
      await page.close();
      const focus = FOCUS[game] ?? { cx: 640 };
      // Optional per-game framing for covers: script.frame = { cx, cy, h } crops to a window of height h (design units)
      // centred on (cx, cy), so a small board fills the cover instead of sitting in the middle of empty space.
      const crops = SIZES.map((s) => {
        const k = 2 * view.scale; // the shot is the 1280x720 design stage at device scale 2
        const f = script.frame;
        if (!f) {
          const c = cropFor({ w: s.w, h: s.h }, focus);
          return { sx: c.sx * k, sy: c.sy * k, sw: c.sw * k, sh: c.sh * k };
        }
        const aspect = s.w / s.h;
        let h = Math.min(720, f.h);
        let w = h * aspect;
        if (w > 1280) {
          w = 1280;
          h = w / aspect;
        }
        const sx = Math.max(0, Math.min(1280 - w, f.cx - w / 2));
        const sy = Math.max(0, Math.min(720 - h, f.cy - h / 2));
        return { sx: sx * k, sy: sy * k, sw: w * k, sh: h * k };
      });
      const enc = await plain.newPage();
      await enc.setContent("<body></body>");
      const fontB64 = theme.fontFile ? readFileSync(theme.fontFile).toString("base64") : null;
      const res = await enc.evaluate(compose, { shot, theme, fontB64, sizes: SIZES, crops, top: !!script.titleTop });
      await enc.close();
      mkdirSync(join(root, "release", "cover-work"), { recursive: true });
      writeFileSync(join(root, "release", "cover-work", `${game}-source-2560x1440.png`), Buffer.from(shot, "base64"));
      for (const r of res) {
        const path = join(out, `${game}-${r.suffix}.png`);
        writeFileSync(path, Buffer.from(r.b64, "base64"));
        console.log(path);
      }
    } catch (e) {
      console.log(`${game}: FAILED ${e.message}`);
    }
  }
  await browser.close();
  await plain.close();
} finally {
  server.kill();
}
