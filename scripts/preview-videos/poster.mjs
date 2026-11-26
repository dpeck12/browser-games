// Contact sheet of a preview video, to check a clip by eye without a video player: plays the 16:9 WebM of each
// named game in headless Chrome and draws frames at 1.5 s, 6 s and 11 s side by side into one PNG.
// Usage: node scripts/preview-videos/poster.mjs hold-still tidal-merge [--ratio 16x9-1280x720]
// Output: release/cover-work/<game>-video-check.png (release/ is not tracked).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const ri = args.indexOf("--ratio");
const ratio = ri >= 0 ? args[ri + 1] : "16x9-1280x720";
const games = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1] === "--ratio"));
mkdirSync(join(root, "release", "cover-work"), { recursive: true });

async function sheet({ b64, times }) {
  const v = document.createElement("video");
  v.muted = true;
  v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "video/webm" }));
  await v.play();
  const w = 480;
  const h = Math.round((w * v.videoHeight) / v.videoWidth);
  const cv = document.createElement("canvas");
  cv.width = w * times.length;
  cv.height = h;
  const ctx = cv.getContext("2d");
  const t0 = performance.now();
  for (const [i, t] of times.entries()) {
    const wait = t * 1000 - (performance.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    ctx.drawImage(v, i * w, 0, w, h);
  }
  return { png: cv.toDataURL("image/png").split(",")[1], duration: v.duration, size: `${v.videoWidth}x${v.videoHeight}` };
}

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
for (const game of games) {
  try {
    const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
    await page.setContent("<body></body>");
    const b64 = readFileSync(join(root, "release", "preview-videos", "webm", `${game}-${ratio}.webm`)).toString("base64");
    const r = await page.evaluate(sheet, { b64, times: [1.5, 6, 11] });
    writeFileSync(join(root, "release", "cover-work", `${game}-video-check.png`), Buffer.from(r.png, "base64"));
    console.log(`${game}: ${r.size}, duration ${r.duration}`);
    await page.close();
  } catch (e) {
    console.log(`${game}: FAILED ${e.message}`);
  }
}
await browser.close();
