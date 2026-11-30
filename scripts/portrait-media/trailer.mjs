// Portrait trailer / preview video for Merge Dock (#291): the frame-exact renderer of scripts/preview-videos/render-trailer.mjs
// (fake clock, WebCodecs H.264, own MP4 writer, the game's own sim bot), on the 720x1280 portrait stage. A copy, not an import,
// because render-trailer.mjs has the 1920x1080 stage built in; keep the two in step if the renderer changes.
//
//   node scripts/portrait-media/trailer.mjs [--layout portrait|auto|none] [--size 1080x1620|1080x1920] [--seconds 18] [--fps 60]
//        [--bitrate 10000000] [--crop-y 124] [--samples 6] [--take 1] [--out release/preview-videos]
//
// Sizes: 1080x1620 (2:3) is CrazyGames' mandatory portrait video slot (15 to 20 s, 50 MB max, no sound; docs.crazygames.com/
// requirements/game-covers). It is cut from the 9:16 stage starting at --crop-y (design units), so the header row is skipped.
// 1080x1920 (9:16) is the whole stage, for a phone-first trailer or Shorts-style clip. Build a test build first (see lib.mjs).
// Time note: one fake-clock step is 16 ms and each frame is labelled 1/60 s, so the game runs about 4% slower than real life.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { writeMp4 } from "../preview-videos/mp4-write.mjs";
import { SCRIPTS, TAUGHT_INIT } from "../preview-videos/scripts.mjs";
import { layoutQuery, parseSize } from "./lib.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const named = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const game = named[0] ?? "merge-dock";
const seconds = Number(flag("seconds", 18));
const fps = Number(flag("fps", 60));
const samples = Number(flag("samples", 0)); // also save this many evenly spaced JPEG frames, to look at
const take = Number(flag("take", 1)); // seeds the bot's human-like timing jitter: same take, same video
const out = resolve(root, flag("out", "release/preview-videos"));
const layout = flag("layout", "portrait");
const bitrate = Number(flag("bitrate", 10_000_000));
const cropY = Number(flag("crop-y", 124));
const { width: W, height: H } = parseSize(flag("size", "1080x1620"));
const DSF = W / 720; // the page is the 720x1280 stage; W/720 gives W pixels across
const CLIP = H === 1920 ? undefined : { x: 0, y: cropY, width: 720, height: H / DSF };
const STEP_MS = 16;
const script = SCRIPTS[game];
if (!script) throw new Error(`no play script for ${game} in scripts.mjs`);
mkdirSync(out, { recursive: true });

const port = 5200 + Math.floor(Math.random() * 3000);
const server = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore", cwd: root });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gpuArgs = process.platform === "win32" ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [];

/** Runs in the encoder page (a secure origin, or WebCodecs is hidden). */
function encoderPage() {
  window.enc = {
    async init(o) {
      const { w, h, fps } = o;
      this.chunks = [];
      this.desc = null;
      this.fps = fps;
      this.encoder = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description) this.desc = new Uint8Array(meta.decoderConfig.description);
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          this.chunks.push({ data, key: chunk.type === "key", ts: chunk.timestamp });
        },
        error: (e) => {
          this.err = String(e);
        },
      });
      const config = {
        codec: "avc1.64002a", // High, level 4.2: 1080p60
        width: w,
        height: h,
        bitrate: o.bitrate,
        framerate: fps,
        avc: { format: "avc" },
        latencyMode: "quality",
      };
      const s = await VideoEncoder.isConfigSupported(config);
      if (!s.supported) throw new Error("H.264 High 1080p60 not supported by this browser");
      this.encoder.configure(config);
    },
    async add(b64, i) {
      if (this.err) throw new Error(this.err);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
      const frame = new VideoFrame(bmp, { timestamp: Math.round((i * 1e6) / this.fps), duration: Math.round(1e6 / this.fps) });
      this.encoder.encode(frame, { keyFrame: i % this.fps === 0 });
      frame.close();
      bmp.close();
      while (this.encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 5));
    },
    async finish() {
      await this.encoder.flush();
      if (this.err) throw new Error(this.err);
      const total = this.chunks.reduce((a, c) => a + c.data.length, 0);
      this.blob = new Uint8Array(total);
      let o = 0;
      for (const c of this.chunks) {
        this.blob.set(c.data, o);
        o += c.data.length;
      }
      return {
        desc: Array.from(this.desc ?? []),
        sizes: this.chunks.map((c) => c.data.length),
        keys: this.chunks.map((c) => c.key),
        ts: this.chunks.map((c) => c.ts),
        total,
      };
    },
    /** The concatenated sample bytes, in slices small enough to pass through the protocol. */
    slice(from, to) {
      let bin = "";
      const part = this.blob.subarray(from, to);
      for (let i = 0; i < part.length; i += 0x8000) bin += String.fromCharCode(...part.subarray(i, i + 0x8000));
      return btoa(bin);
    },
  };
}

try {
  await sleep(1500);
  const browser = await chromium.launch({ args: gpuArgs });
  const encBrowser = await chromium.launch();

  /** One take: play and record. Returns false (nothing written) if the bot lost, so the caller tries the next take. */
  async function attempt(take) {
    // --- encoder page ---------------------------------------------------------------------------------------------------
    const enc = await encBrowser.newPage();
    await enc.route("**/enc.html", (r) => r.fulfill({ contentType: "text/html", body: "<body></body>" }));
    await enc.goto(`http://127.0.0.1:${port}/enc.html`);
    await enc.evaluate(encoderPage);
    await enc.evaluate((o) => window.enc.init(o), { w: W, h: H, fps, bitrate });

    // --- game page on a fake clock --------------------------------------------------------------------------------------
    const ctx = await browser.newContext({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: DSF });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.addInitScript(TAUGHT_INIT);
    await page.clock.install({ time: 0 });
    await page.goto(`http://127.0.0.1:${port}/${game}/${layoutQuery(layout)}`);
    // Boot: network and decoding run in real time, so alternate fake-clock steps with short real waits.
    let booted = false;
    for (let i = 0; i < 600 && !booted; i++) {
      await page.clock.runFor(50);
      booted = await page.evaluate(() => !!(window.__bg && window.__bg.interactives));
      if (!booted) await sleep(30);
    }
    if (!booted) throw new Error("game did not boot");
    // Boot length depends on real network speed, and the game seeds things from Date.now(): pad the fake clock to a fixed
    // moment (plus a per-take offset) so the same take always plays out the same.
    const now = await page.evaluate(() => Date.now());
    if (now > 60000) throw new Error(`boot took ${now} ms of fake time, over the 60 s padding`);
    await page.clock.runFor(60000 - now + take * 1237);

    /** Click the first visible text matching a RegExp, or a predicate on its trimmed text. */
    const clickText = async (match) => {
      const texts = await page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height })));
      const t = texts.find((x) => (typeof match === "function" ? match(x.text.trim()) : match.test(x.text.trim())));
      if (!t) return false;
      await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
      return true;
    };
    // Hide the legal footer (it is page text, not game art) so the stage fills the frame; check it landed exactly on 720x1280.
    await page.addStyleTag({ content: "#legal{display:none !important}" });
    await page.evaluate(() => window.dispatchEvent(new Event("resize"))); // the game measures its box on resize
    await page.clock.runFor(400);
    const area = await page.evaluate(() => window.__bg.view.area);
    if (Math.abs(area.x) > 0.5 || Math.abs(area.y) > 0.5 || Math.abs(area.width - 720) > 0.5 || Math.abs(area.height - 1280) > 0.5) {
      throw new Error(`stage is not 720x1280 at 0,0 (got ${JSON.stringify(area)}): the frame would have bars`);
    }
    // Does one 16 ms step give one game tick? (Frame pacing check, over 200 steps, printed so a drift is visible.)
    const f0 = await page.evaluate(() => window.__bg.frames ?? 0);
    for (let i = 0; i < 200; i++) await page.clock.runFor(STEP_MS);
    const ticks = ((await page.evaluate(() => window.__bg.frames ?? 0)) - f0) / 200;
    console.log(`${game}: ${ticks.toFixed(3)} game ticks per ${STEP_MS} ms step (1.000 is exact)`);

    // Press Play and start recording at once, so the trailer opens on the game starting and the bot plays from frame 0.
    if (!(await clickText(/^play$/i))) throw new Error("no Play button found");

    // --- record ---------------------------------------------------------------------------------------------------------
    const total = Math.round(seconds * fps);
    const sampleAt = new Set(Array.from({ length: samples }, (_, k) => Math.round(((k + 0.5) * total) / samples)));
    const ease = (t) => t * t * (3 - 2 * t);
    let lcg = (take * 2654435761) >>> 0;
    const rand = (n) => ((lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0), (lcg >>> 8) % n); // 0..n-1, seeded
    let drag = null; // { from, to, frame, frames }
    let idle = 0;
    let moves = 0;
    let panelFrames = 0;
    const t0 = Date.now();
    for (let i = 0; i < total; i++) {
      // Mouse: continue a drag, or ask the bot what to do next once the pause is over.
      if (drag) {
        drag.frame++;
        const k = ease(Math.min(1, drag.frame / drag.frames));
        await page.mouse.move(drag.from.x + (drag.to.x - drag.from.x) * k, drag.from.y + (drag.to.y - drag.from.y) * k);
        if (drag.frame >= drag.frames) {
          await page.mouse.up();
          drag = null;
          idle = 1 + rand(4); // a short beat so each merge reads
        }
      } else if (idle > 0) {
        idle--;
      } else {
        const s = await page.evaluate(() => window.__bg.autoplay?.step() ?? null);
        if (s && s.toX !== undefined) {
          await page.mouse.move(s.x, s.y);
          await page.mouse.down();
          drag = { from: { x: s.x, y: s.y }, to: { x: s.toX, y: s.toY }, frame: 0, frames: 7 + rand(3) };
          moves++;
        } else if (s) {
          await page.mouse.click(s.x, s.y);
          idle = 10;
          moves++;
        } else {
          // Nothing to do: a panel is up. Hold it a beat so it reads, then carry on: Next day after a clear, "Tap to start"
          // at the top of a day, Try again after a loss (counted, so a losing take can be spotted and re-rendered).
          const panel = await page.evaluate(() => window.__bg.texts().map((t) => t.text.trim()).find((t) => /^(next day|try again|tap to start|no thanks)/i.test(t)));
          if (panel && ++panelFrames > (/^(tap|no thanks)/i.test(panel) ? 30 : 50)) {
            if (/try again/i.test(panel)) {
              console.log(`  take ${take} lost at frame ${i}: discarding it`);
              await ctx.close();
              await enc.close();
              return false;
            }
            console.log(`  frame ${i}: ${panel}`);
            await clickText((t) => t === panel);
            panelFrames = 0;
          } else if (!panel) panelFrames = 0;
          idle = 1;
        }
      }
      await page.clock.runFor(STEP_MS);
      const shot = await page.screenshot({ type: "jpeg", quality: 95, clip: CLIP });
      if (sampleAt.has(i)) writeFileSync(join(out, `${game}-portrait-sample-${String(i).padStart(4, "0")}.jpg`), shot);
      await enc.evaluate(([b, n]) => window.enc.add(b, n), [shot.toString("base64"), i]);
      if (i % 120 === 0) console.log(`  frame ${i}/${total} (${moves} moves, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }

    // --- finish and mux -------------------------------------------------------------------------------------------------
    const info = await enc.evaluate(() => window.enc.finish());
    if (info.sizes.length !== total) throw new Error(`encoder returned ${info.sizes.length} samples for ${total} frames`);
    for (let i = 1; i < info.ts.length; i++) if (info.ts[i] <= info.ts[i - 1]) throw new Error("encoder reordered frames (B-frames): not supported by mp4-write.mjs");
    const bytes = Buffer.alloc(info.total);
    const SLICE = 3_000_000;
    for (let from = 0; from < info.total; from += SLICE) {
      Buffer.from(await enc.evaluate(([a, b]) => window.enc.slice(a, b), [from, Math.min(info.total, from + SLICE)]), "base64").copy(bytes, from);
    }
    let off = 0;
    const parts = info.sizes.map((size, i) => {
      const data = new Uint8Array(bytes.buffer, bytes.byteOffset + off, size);
      off += size;
      return { data, key: info.keys[i] };
    });
    const mp4 = writeMp4({ width: W, height: H, fps, avcC: Uint8Array.from(info.desc), samples: parts });
    const file = join(out, `${game}-portrait-trailer-${W}x${H}-${fps}fps.mp4`);
    writeFileSync(file, mp4);
    console.log(`${file}: ${total} frames, ${seconds} s, ${(mp4.length / 1048576).toFixed(1)} MB, ${((mp4.length * 8) / seconds / 1e6).toFixed(1)} Mbit/s, ${moves} moves`);
    if (errors.length) console.log(`page errors: ${errors.slice(0, 3).join(" | ")}`);
    await ctx.close();
    await enc.close();
    return true;
  }
  const first = take;
  let done = false;
  for (let t = first; t < first + 8 && !done; t++) done = await attempt(t);
  if (!done) throw new Error("8 takes in a row lost: the bot cannot clear this game fast enough for a trailer");
  await browser.close();
  await encBrowser.close();
} finally {
  server.kill();
}
