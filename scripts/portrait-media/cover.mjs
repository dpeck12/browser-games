// Portrait covers for Merge Dock (#291), drawn from a live frame of the game, in the game's own look (docs/art-rules.md, not the
// house brand: this is game art). Naming follows release/itch-covers: <game>-portrait-cover-<ratio>-<W>x<H>.png.
//
//   node scripts/portrait-media/cover.mjs [--layout portrait|auto|none] [--sizes 1080x1920,800x1200,1080x1620]
//        [--source play|title] [--seconds 20] [--crop-y 124] [--band 0.16] [--title "Merge Dock"] [--out release/itch-covers]
//
// Which size is for which portal (see docs/merge-dock-portrait-portals.md):
//   800x1200  2:3  CrazyGames portrait cover (docs.crazygames.com/requirements/game-covers)
//   1080x1620 2:3  the itch-covers 2x3 convention (the same shape as CrazyGames' portrait video, 1080x1620)
//   1080x1920 9:16 the release/platform-art 1080x1920 convention (portal not recorded there: unconfirmed)
//
// How: the game is captured on a 720x1280 phone page (exactly its portrait stage, scale 1, dsf 2 so the downscale is clean).
// The cover is a band of the game's sky colour with the title in the game's own display font and accent colour, and under it
// the game cropped from `--crop-y` (design units; 124 skips the header row and keeps the order board, ship and crate rows).
// `--source title` uses the title card as the frame instead (shows the Play button; not for covers that forbid CTAs).
// After #290 (tall phones, final geometry) re-run with the new layout and check `--crop-y` against the final stage.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { botMove, launch, openGame, parseArgs, parseSize, root, sleep, startServer, tapText } from "./lib.mjs";

const { flags } = parseArgs();
const layout = flags.layout ?? "portrait";
const sizes = String(flags.sizes ?? "1080x1920,800x1200,1080x1620").split(",").map(parseSize);
const source = flags.source ?? "play";
const seconds = Number(flags.seconds ?? 20);
const cropY = Number(flags["crop-y"] ?? 124);
const band = Number(flags.band ?? 0.16);
const title = String(flags.title ?? "Merge Dock");
const out = resolve(root, flags.out ?? "release/itch-covers");
mkdirSync(out, { recursive: true });

// The game's own colours (games/merge-dock/src/theme.ts: bg and accent).
const SKY = "#c0eefa";
const ACCENT = "#05635b";

const ratioName = ({ width, height }) => {
  const g = (a, b) => (b ? g(b, a % b) : a);
  const d = g(width, height);
  return `${width / d}x${height / d}`;
};

const server = await startServer();
try {
  const browser = await launch();
  const { ctx, page, errors } = await openGame(browser, { port: server.port, layout, width: 720, height: 1280, dsf: 2, taught: true, save: source === "play" ? { "progress-v1": { unlocked: 3, coins: 900, bestRush: {}, upgrades: { slots: 1, tide: 1, crane: 0, lucky: 0 } } } : undefined, hideLegal: true });
  const stage = await page.evaluate(() => window.__bg.view);
  if (stage.designWidth !== 720 || stage.designHeight !== 1280) throw new Error(`expected the 720x1280 portrait stage, got ${stage.designWidth}x${stage.designHeight}: is the layout option right (--layout ${layout})?`);
  if (Math.abs(stage.area.x) > 1 || Math.abs(stage.area.y) > 1 || Math.abs(stage.scale - 1) > 0.01) throw new Error(`stage is not at 0,0 scale 1: ${JSON.stringify(stage)} (a build that fits differently needs its own crop)`);
  let best = null;
  if (source === "play") {
    await tapText(page, /^play\b/i);
    await sleep(1500);
    // Candidate frames every ~1.5 s after the first 6 s; the largest PNG is the busiest picture (most crates and detail).
    const end = Date.now() + seconds * 1000;
    const start = Date.now();
    let nextShot = start + 6000;
    while (Date.now() < end) {
      if (!(await botMove(page))) await tapText(page, /^(tap to start|no thanks)/i);
      if (Date.now() >= nextShot) {
        const buf = await page.screenshot();
        if (!best || buf.length > best.length) best = buf;
        nextShot = Date.now() + 1500;
      }
      await sleep(300);
    }
  }
  await sleep(500);
  const frame = (best ?? (await page.screenshot())).toString("base64"); // 1440x2560
  await ctx.close();

  // Compose on a page of the served origin, so the game's font loads from its fonts folder.
  const compose = await browser.newPage();
  await compose.route("**/_compose.html", (r) => r.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await compose.goto(`http://127.0.0.1:${server.port}/merge-dock/_compose.html`);
  for (const size of sizes) {
    const png = await compose.evaluate(
      async ({ frame, W, H, band, cropY, title, SKY, ACCENT, fontUrl }) => {
        const font = new FontFace("Barlow Semi Condensed", `url(${fontUrl})`, { weight: "700" });
        await font.load();
        document.fonts.add(font);
        const img = new Image();
        img.src = `data:image/png;base64,${frame}`;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        const g = c.getContext("2d");
        const bandH = Math.round(H * band);
        g.fillStyle = SKY;
        g.fillRect(0, 0, W, H);
        // Game crop: full stage width (720 design units) scaled to W, from cropY down, filling the rest of the height.
        const k = W / 720;
        const designH = (H - bandH) / k;
        g.drawImage(img, 0, cropY * 2, 1440, designH * 2, 0, bandH, W, H - bandH);
        // Title in the band, centred, in the game's display font and accent colour.
        const px = Math.round(bandH * 0.62);
        g.font = `700 ${px}px "Barlow Semi Condensed"`;
        g.fillStyle = ACCENT;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(title, W / 2, bandH / 2 + px * 0.04, W * 0.9);
        return c.toDataURL("image/png").split(",")[1];
      },
      { frame, W: size.width, H: size.height, band, cropY, title, SKY, ACCENT, fontUrl: `http://127.0.0.1:${server.port}/merge-dock/fonts/barlow-semi-condensed-700.woff2` },
    );
    const file = join(out, `merge-dock-portrait-cover-${ratioName(size)}-${size.width}x${size.height}.png`);
    writeFileSync(file, Buffer.from(png, "base64"));
    console.log(file);
  }
  if (errors.length) console.log(`page errors: ${errors.slice(0, 2).join(" | ")}`);
  await browser.close();
} finally {
  server.stop();
}
