// Preview videos for portal listings (quality framework line 17), encoded by the browser itself with
// MediaRecorder: no ffmpeg, no encoder on disk (see issue #150 and #68).
//
// Usage (from the repo root, after `npm run build:display` or a build of the games you want):
//   node scripts/preview-videos/capture.mjs [game ...]          every game in scripts.mjs when none are named
//   node scripts/preview-videos/capture.mjs merge-dock --seconds 12 --out release/preview-videos/webm
//
// Two steps per game, kept apart on purpose. Recording while the game renders starved the encoders (a few frames
// in six seconds), so:
//   1. Play the game from a script and collect Chrome's screencast frames (JPEG, with timestamps).
//   2. Replay those frames in a clean second page at their original pace, drawing each into one canvas per ratio,
//      and let MediaRecorder encode the canvases. Nothing else runs in that page, so no frames are dropped.
// Output: <out>/<game>-16x9-1280x720.webm, -1x1-1080x1080.webm, -2x3-1080x1620.webm. 1:1 and 2:3 are crops around
// the action. The play scripts are simple on purpose (taps, drags, clicks in design coordinates).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { FOCUS, RATIOS, SCRIPTS, TAUGHT_INIT, cropFor } from "./scripts.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const seconds = Number(flag("seconds", 15));
const out = resolve(root, flag("out", "release/preview-videos/webm"));
const named = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const games = named.length ? named : Object.keys(SCRIPTS);
mkdirSync(out, { recursive: true });

const port = 5200 + Math.floor(Math.random() * 3000); // random, so two runs (or another tool's server) never clash
const server = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore", cwd: root });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gpuArgs = process.platform === "win32" ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [];

/** Runs in a clean page: replay timed JPEG frames into one canvas per ratio and encode each with MediaRecorder. */
async function encode({ frames, crops }) {
  const recs = crops.map((c) => {
    const o = document.createElement("canvas");
    o.width = c.w;
    o.height = c.h;
    const stream = o.captureStream(0);
    const mr = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 4_000_000 });
    const chunks = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    return { c, ctx: o.getContext("2d"), track: stream.getVideoTracks()[0], mr, chunks };
  });
  recs.forEach((r) => r.mr.start()); // one blob at stop: timed chunks gave an empty first recording in headless Chrome
  const t0 = performance.now();
  let lastT = -1e9;
  for (const f of frames) {
    // About 24 frames a second: the software VP8 encoder drops frames when fed faster (the 2:3 crop most of all).
    if (f.t - lastT < 41) continue;
    lastT = f.t;
    const wait = f.t - (performance.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const bin = atob(f.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
    for (const r of recs) {
      r.ctx.drawImage(bmp, r.c.sx, r.c.sy, r.c.sw, r.c.sh, 0, 0, r.c.w, r.c.h);
      r.track.requestFrame();
    }
    bmp.close();
  }
  // Hold the last frame a moment so the encoder flushes it.
  await new Promise((r) => setTimeout(r, 300));
  return Promise.all(
    recs.map(
      (r) =>
        new Promise((resolve) => {
          r.mr.onstop = async () => {
            const buf = new Uint8Array(await new Blob(r.chunks, { type: "video/webm" }).arrayBuffer());
            let bin = "";
            for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            resolve({ name: r.c.name, base64: btoa(bin) });
          };
          r.mr.stop();
        }),
    ),
  );
}

try {
  await sleep(1500);
  const browser = await chromium.launch({ args: gpuArgs });
  // The encoder page runs in a plain browser: with GPU flags its first recording came back empty.
  const encBrowser = await chromium.launch();
  for (const game of games) {
    const script = SCRIPTS[game];
    if (!script) {
      console.error(`no script for ${game}`);
      continue;
    }
    // --- 1. play and collect screencast frames ---------------------------------------------------------------
    // script.noGpu: a game whose pieces do not draw under the GPU flags (Tidal Merge) is played in the plain browser.
    const page = await (script.noGpu ? encBrowser : browser).newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.addInitScript(TAUGHT_INIT); // a new save would show the ghost-hand teach demo: pretend it was taught
    await page.goto(`http://127.0.0.1:${port}/${game}/${script.query ?? ""}`);
    await page.waitForFunction(() => window.__bg && window.__bg.interactives, null, { timeout: 20000 });
    await sleep(1500);

    const area = await page.evaluate(() => window.__bg.view.area);
    const scale = await page.evaluate(() => window.__bg.view.scale);
    // Design coordinates (1280x720 stage) to page pixels.
    const at = ([x, y]) => [area.x + x * scale, area.y + y * scale];
    const click = async (p) => page.mouse.click(...at(p));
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
    const ctl = { click, clickText, drag, hold, at, page, key: (k, hold = 40) => page.keyboard.press(k, { delay: hold }), sleep };

    await script.enter(ctl); // into play, not recorded

    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    let t0 = null;
    cdp.on("Page.screencastFrame", (f) => {
      const ts = f.metadata.timestamp * 1000;
      if (t0 === null) t0 = ts;
      frames.push({ t: ts - t0, data: f.data });
      cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
    const start = Date.now();
    let step = 0;
    while (Date.now() - start < seconds * 1000) await script.act(ctl, step++, Date.now() - start);
    await cdp.send("Page.stopScreencast");
    await page.close();
    const fps = frames.length / ((frames.at(-1)?.t ?? 1) / 1000);
    console.log(`${game}: ${frames.length} frames collected (${fps.toFixed(1)} fps)`);

    // --- 2. replay in a clean page and encode ----------------------------------------------------------------
    const crops = RATIOS.map((r) => {
      const c = cropFor(r, FOCUS[game] ?? { cx: 640 });
      return { name: r.name, w: r.w, h: r.h, sx: area.x + c.sx * scale, sy: area.y + c.sy * scale, sw: c.sw * scale, sh: c.sh * scale };
    });
    // One ratio at a time: three encoders at once halved the frame rate of each.
    const files = [];
    for (const crop of crops) {
      const enc = await encBrowser.newPage({ viewport: { width: 400, height: 300 } });
      await enc.setContent("<body></body>");
      files.push(...(await enc.evaluate(encode, { frames, crops: [crop] })));
      await enc.close();
    }
    for (const f of files) {
      const path = join(out, `${game}-${f.name}.webm`);
      writeFileSync(path, Buffer.from(f.base64, "base64"));
      console.log(`  ${path} (${(Buffer.byteLength(f.base64, "base64") / 1024).toFixed(0)} KB)`);
    }
    if (errors.length) console.log(`  page errors: ${errors.slice(0, 2).join(" | ")}`);
  }
  await browser.close();
  await encBrowser.close();
} finally {
  server.kill();
}
