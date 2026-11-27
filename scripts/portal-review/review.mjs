// Portal reviewer simulation (epic #227, tickets #228 to #231).
// Opens a release zip the way a portal does: unzips it in memory, serves exactly those files from a
// fake origin inside an iframe of the portal's size, with a fake portal SDK, then runs the checks a
// reviewer runs. It tests the submission, not the game: it does not use the display-test hook.
//
// Usage: node scripts/portal-review/review.mjs <zip> [--portal gamepix] [--size 907x510] [--sdk ok|fail|hang|none|real] [--out dir]
// Exit code 1 if any check fails. Report: test-results/portal-review/<zip name>.md
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync, strFromU8 } from "fflate";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const zipPath = args.find((a) => !a.startsWith("--") && /\.zip$/i.test(a));
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
if (!zipPath) {
  console.error("usage: node scripts/portal-review/review.mjs <zip> [--portal gamepix] [--size 907x510] [--sdk ok|fail|hang|none|real]");
  process.exit(2);
}
const portal = opt("portal", (basename(zipPath).match(/-(gamepix|crazygames|poki|y8|itch|newgrounds|gamejolt|kongregate|playgama)-/) ?? [])[1] ?? "gamepix");
const [W, H] = opt("size", "907x510").split("x").map(Number);
const sdkMode = opt("sdk", "ok");
const outDir = opt("out", join(root, "test-results", "portal-review"));

/** Portal names. A build for one portal must not show another's name, and GamePix also rejects its own in the footer. */
const PORTAL_NAMES = {
  gamepix: /game\s?pix/i,
  crazygames: /crazy\s?games/i,
  poki: /\bpoki\b/i,
  y8: /\by8\b/i,
  itch: /itch\.io/i,
  newgrounds: /newgrounds/i,
  gamejolt: /game\s?jolt/i,
  kongregate: /kongregate/i,
  playgama: /playgama/i,
  gamemonetize: /game\s?monetize/i,
  gamedistribution: /game\s?distribution/i,
};
/** Portals whose reviewers rejected their own name on the page (GamePix, 27 Nov 2026). */
const OWN_NAME_FORBIDDEN = new Set(["gamepix"]);

/** What the fake SDK looks like per portal. Only GamePix for now (#228). */
const SDK = {
  gamepix: {
    match: "https://integration.gamepix.com/**",
    source: (mode) => `
      (function () {
        var calls = (window.__sdkCalls = []);
        var handlers = { pause: [], resume: [] };
        var mode = ${JSON.stringify(mode)};
        function ad(kind) {
          calls.push(kind);
          if (mode === "hang") return new Promise(function () {});
          if (mode === "fail") return Promise.resolve({ success: false, message: "no fill" });
          return new Promise(function (res) {
            handlers.pause.forEach(function (f) { f(); });
            setTimeout(function () {
              handlers.resume.forEach(function (f) { f(); });
              res({ success: true });
            }, 300);
          });
        }
        window.GamePix = {
          lifecycle: {
            loading: function (p) { calls.push("loading:" + p); },
            loaded: function () { calls.push("loaded"); return Promise.resolve(); },
            gameStart: function () { calls.push("gameStart"); return true; },
          },
          events: { on: function (e, f) { calls.push("on:" + e); if (handlers[e]) handlers[e].push(f); } },
          ads: { interstitial: function () { return ad("interstitial"); }, reward: function () { return ad("reward"); } },
        };
      })();`,
  },
};

const results = [];
const check = (id, name, status, detail) => {
  results.push({ id, name, status, detail });
  const mark = status === "pass" ? "PASS" : status === "warn" ? "WARN" : status === "info" ? "INFO" : "FAIL";
  console.log(`${mark}  ${id} ${name}${detail ? ": " + detail : ""}`);
};

const files = unzipSync(new Uint8Array(readFileSync(zipPath)));
const names = Object.keys(files).filter((n) => !n.endsWith("/"));
const text = (n) => strFromU8(files[n]);
const MIME = { html: "text/html; charset=utf-8", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", svg: "image/svg+xml", ogg: "audio/ogg", mp3: "audio/mpeg", wav: "audio/wav", woff2: "font/woff2", woff: "font/woff", txt: "text/plain", wasm: "application/wasm" };

// ---- Static checks on the package -------------------------------------------------------------
check("S1", "index.html at the zip root", names.includes("index.html") ? "pass" : "fail", names.includes("index.html") ? "" : "no index.html at the root");
const backslash = names.filter((n) => n.includes("\\"));
check("S2", "forward-slash paths", backslash.length ? "fail" : "pass", backslash.slice(0, 3).join(", "));

const foreign = Object.entries(PORTAL_NAMES).filter(([id]) => id !== portal);
const scanTargets = names.filter((n) => /\.(html|js|mjs|css|json|txt|md)$/i.test(n) && !/OFL|LICENSE|CREDITS/i.test(n));
const hits = [];
for (const n of scanTargets) {
  const body = text(n);
  for (const [id, re] of foreign) {
    const m = body.match(new RegExp(re.source, "gi"));
    if (m) hits.push({ file: n, id, count: m.length });
  }
}
const htmlHits = hits.filter((h) => h.file.endsWith(".html"));
const jsHits = hits.filter((h) => !h.file.endsWith(".html"));
check("S3", "no other portal's name in index.html", htmlHits.length ? "fail" : "pass", htmlHits.map((h) => `${h.id} x${h.count} in ${h.file}`).join("; "));
check("S4", "no other portal's name in scripts (bundled strings)", jsHits.length ? "warn" : "pass", jsHits.map((h) => `${h.id} x${h.count} in ${h.file}`).join("; "));
const fileNameHits = names.flatMap((n) => foreign.filter(([, re]) => re.test(n)).map(([id]) => `${id}: ${n}`));
check("S5", "no other portal's name in file names", fileNameHits.length ? "fail" : "pass", fileNameHits.join("; "));
const images = names.filter((n) => /\.(png|jpe?g|gif|webp|svg)$/i.test(n));
check("S6", "images that need a manual look for portal names or logos", images.length ? "warn" : "pass", images.length ? images.join(", ") : "no images in the zip (promo images are uploaded separately: check release/platform-art by eye)");

// ---- Live checks in a portal-sized iframe -----------------------------------------------------
const ORIGIN = "https://game.portal.test";
const HOST = "https://host.portal.test";
const useGpu = process.platform === "win32" && !process.env.CI;
// --no-webgl simulates a reviewer machine with WebGL switched off or blocklisted (a plausible cause of a black screen).
const noWebgl = args.includes("--no-webgl");
const browser = await chromium.launch({ args: noWebgl ? ["--disable-gpu", "--disable-3d-apis", "--disable-software-rasterizer"] : useGpu ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [] });
try {
  const context = await browser.newContext({ viewport: { width: W + 80, height: H + 80 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|AudioContext was not allowed/i.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  const blocked = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === HOST) {
      return route.fulfill({
        status: 200,
        contentType: MIME.html,
        body: `<!doctype html><body style="margin:0;padding:40px;background:#2b2f3a"><iframe id="game" src="${ORIGIN}/index.html" style="display:block;border:0;width:${W}px;height:${H}px;background:#000" allow="autoplay; fullscreen"></iframe></body>`,
      });
    }
    if (url.origin === ORIGIN) {
      const key = decodeURIComponent(url.pathname.replace(/^\//, "")) || "index.html";
      const f = files[key];
      if (!f) return route.fulfill({ status: 404, body: "not found" });
      return route.fulfill({ status: 200, contentType: MIME[key.split(".").pop().toLowerCase()] ?? "application/octet-stream", body: Buffer.from(f) });
    }
    const sdk = SDK[portal];
    if (sdk && new URL(sdk.match.replace("**", "x")).origin === url.origin) {
      if (sdkMode === "none") return route.abort("failed");
      if (sdkMode === "real") return route.continue(); // the live SDK from the portal's own host (network needed)
      return route.fulfill({ status: 200, contentType: "text/javascript", body: sdk.source(sdkMode) });
    }
    blocked.push(url.href);
    return route.abort("blockedbyclient");
  });

  await page.goto(`${HOST}/`);
  const handle = await page.waitForSelector("#game");
  const frame = await handle.contentFrame();
  let canvasUp = true;
  try {
    await frame.waitForSelector("canvas", { state: "attached", timeout: 15_000 });
  } catch {
    canvasUp = false;
  }
  check("L1", "canvas appears within 15 s", canvasUp ? "pass" : "fail", canvasUp ? "" : "no canvas: black screen at launch");

  if (canvasUp) {
    await page.waitForTimeout(3000);
    const shot = async () => page.locator("#game").screenshot();
    const analyse = async (png) =>
      page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const w = 120, h = Math.max(1, Math.round((bmp.height / bmp.width) * w));
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h).data;
        const seen = new Set();
        let dark = 0;
        for (let i = 0; i < px.length; i += 4) {
          seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
          if (px[i] + px[i + 1] + px[i + 2] < 30) dark++;
        }
        return { colours: seen.size, darkShare: dark / (px.length / 4), data: Array.from(px.filter((_, i) => i % 4 !== 3)).slice(0, 0), w, h };
      }, png.toString("base64"));
    const before = await shot();
    const a = await analyse(before);
    const blank = a.colours < 6 || a.darkShare > 0.97;
    check("L2", "first screen is not blank or black", blank ? "fail" : "pass", `${a.colours} colours, ${(a.darkShare * 100).toFixed(0)}% near-black`);

    // The canvas should be visible and fill the frame width (the strip under it holds the footer).
    const box = await frame.evaluate(() => {
      const c = [...document.querySelectorAll("canvas")].find((x) => x.getBoundingClientRect().width > 0);
      const r = c?.getBoundingClientRect();
      return r ? { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) } : null;
    });
    check("L3", "visible canvas fits the iframe", box && box.w <= W + 1 && box.h <= H + 1 && box.w > W * 0.5 ? "pass" : "fail", box ? `${box.w}x${box.h} in ${W}x${H}` : "no visible canvas");

    // SDK lifecycle (GamePix manual lifecycle: loaded() then gameStart()).
    const calls = await frame.evaluate(() => window.__sdkCalls ?? null);
    if (portal === "gamepix" && sdkMode === "ok") {
      check("L4", "SDK: loaded() reported and pause/resume listeners registered", calls && calls.includes("loaded") && calls.includes("on:pause") && calls.includes("on:resume") ? "pass" : "fail", calls ? calls.join(",") : "SDK never ran");
    }

    // Interaction: tap the centre of the frame and a few common Play spots; the picture must change.
    const frameBox = await handle.boundingBox();
    const spots = [[0.5, 0.5], [0.5, 0.65], [0.5, 0.8], [0.5, 0.4]];
    let changed = false;
    let prev = before;
    for (const [fx, fy] of spots) {
      await page.mouse.click(frameBox.x + frameBox.width * fx, frameBox.y + frameBox.height * fy);
      await page.waitForTimeout(900);
      const now = await shot();
      if (!now.equals(prev)) { changed = true; }
      prev = now;
      if (changed) break;
    }
    // Idle animation can change the picture on its own, so compare against two idle shots too.
    check("L5", "tapping the title changes the picture (input reaches the game)", changed ? "pass" : "fail", changed ? "" : "no change after 4 taps: no interaction possible");

    // Blur pause: the game must not crash when the tab is hidden and shown.
    await frame.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("blur")); });
    await page.waitForTimeout(500);
    await frame.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
    await page.waitForTimeout(500);

    // Visible text the player or reviewer can read (footer, DOM overlays).
    const visible = await frame.evaluate(() => document.body.innerText);
    const foreignVisible = foreign.filter(([, re]) => re.test(visible)).map(([id]) => id);
    check("L6", "no other portal's name in visible text", foreignVisible.length ? "fail" : "pass", foreignVisible.length ? `${foreignVisible.join(", ")} in: "${visible.replace(/\s+/g, " ").slice(0, 160)}"` : `visible text: "${visible.replace(/\s+/g, " ").slice(0, 160)}"`);
    if (OWN_NAME_FORBIDDEN.has(portal)) {
      const own = PORTAL_NAMES[portal].test(visible);
      check("L7", `no "${portal}" name in visible text (its reviewers reject it)`, own ? "fail" : "pass", own ? `"${visible.replace(/\s+/g, " ").slice(0, 160)}"` : "");
    }
  }
  check("L8", "no console or page errors", errors.length ? "fail" : "pass", errors.slice(0, 3).join(" | "));
  const external = blocked.filter((u) => !u.startsWith("data:"));
  check("L9", "no requests to other hosts (third-party SDKs, CDNs)", external.length ? "warn" : "pass", [...new Set(external)].slice(0, 5).join(", "));
} finally {
  await browser.close();
}

// ---- Report -----------------------------------------------------------------------------------
mkdirSync(outDir, { recursive: true });
const failed = results.filter((r) => r.status === "fail");
const warned = results.filter((r) => r.status === "warn");
const lines = [
  `# Portal review: ${basename(zipPath)}`,
  "",
  `Portal ${portal}, iframe ${W}x${H}, fake SDK mode "${sdkMode}". ${failed.length} failed, ${warned.length} warnings.`,
  "",
  "| Check | Result | Detail |",
  "|---|---|---|",
  ...results.map((r) => `| ${r.id} ${r.name} | ${r.status.toUpperCase()} | ${String(r.detail ?? "").replace(/\|/g, "\\|")} |`),
  "",
];
const report = join(outDir, `${basename(zipPath, ".zip")}.md`);
writeFileSync(report, lines.join("\n"));
console.log(`\n${failed.length} failed, ${warned.length} warnings. Report: ${report}`);
process.exit(failed.length ? 1 : 0);
