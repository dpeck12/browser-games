// Phone-portrait screenshots of Merge Dock for listings and review (#291). Same idea as scripts/screen-review/capture.mjs:
// a fresh page per screen, a save written first where content is locked, a screenshot, and a plain check of what is on screen.
//
//   node scripts/portrait-media/screenshots.mjs [--layout portrait|auto|none] [--phones iphone-14,pixel-tall] [--size 390x844]
//        [--screens title,play-start,play-mid,pause,shop,day-clear] [--out release/portrait-media/screenshots] [--dsf 2] [--legal]
//
// Needs a test build in games/merge-dock/dist-display (see lib.mjs). Output: <out>/merge-dock-portrait-<screen>-<phone>-<W>x<H>.png
// (pixels = viewport x dsf, so 390x844 at dsf 2 is 780x1688). `--legal` keeps the page footer in the shot (default hides it).
// Re-run after #290 lands with `--layout auto` or `--layout none` (build made with VITE_MERGE_DOCK_LAYOUT=portrait), and add the
// tall profiles (`--phones pixel-tall,tall-21x9`) to see the tall-phone fill.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PHONES, botMove, hasText, launch, openGame, parseArgs, parseSize, root, sleep, startServer, tapText, texts, waitText } from "./lib.mjs";

const { flags } = parseArgs();
const layout = flags.layout ?? "portrait";
const dsf = Number(flags.dsf ?? 2);
const out = resolve(root, flags.out ?? "release/portrait-media/screenshots");
const phoneIds = flags.size ? ["custom"] : String(flags.phones ?? "iphone-14").split(",");
const wanted = flags.screens ? String(flags.screens).split(",") : null;
mkdirSync(out, { recursive: true });

const unlocked = (n, extra = {}) => ({ "progress-v1": { unlocked: n, coins: 900, bestRush: {}, upgrades: { slots: 1, tide: 1, crane: 0, lucky: 0 }, ...extra } });

/** Each screen: a save, whether the teach demos are skipped, and a function that reaches it from the loaded title. */
const SCREENS = [
  { name: "title", reach: async () => {} },
  {
    name: "play-start",
    taught: true,
    reach: async (page) => {
      await tapText(page, /^play\b/i);
      await sleep(2500);
    },
  },
  {
    name: "play-mid",
    taught: true,
    save: unlocked(3),
    reach: async (page) => {
      await tapText(page, /^play\b/i);
      await sleep(1500);
      const end = Date.now() + 25000;
      while (Date.now() < end) {
        if (!(await botMove(page))) {
          // a panel is up ("Tap to start" at the top of a day): dismiss it and carry on
          await tapText(page, /^(tap to start|no thanks)/i);
        }
        await sleep(300);
      }
    },
  },
  {
    name: "pause",
    taught: true,
    reach: async (page) => {
      await tapText(page, /^play\b/i);
      await sleep(2500);
      // the pause button is a text-labelled control; fall back to Escape (portal builds disable Esc, this is a test build)
      if (!(await tapText(page, /^(pause|II|❚❚|\|\|)$/i))) await page.keyboard.press("Escape");
      await sleep(800);
    },
  },
  {
    name: "shop",
    save: unlocked(9),
    reach: async (page) => {
      await tapText(page, /^upgrades/i);
      await sleep(1200);
    },
  },
  {
    name: "day-clear",
    taught: true,
    save: unlocked(1),
    reach: async (page) => {
      await tapText(page, /^play\b/i);
      await sleep(1500);
      const end = Date.now() + 150000;
      while (Date.now() < end) {
        if (await hasText(page, /next day|day clear|well done/i)) break;
        if (!(await botMove(page))) await tapText(page, /^(tap to start|no thanks)/i);
        await sleep(250);
      }
      await sleep(1500);
    },
  },
];

const server = await startServer();
const report = [];
try {
  const browser = await launch();
  for (const id of phoneIds) {
    const size = id === "custom" ? parseSize(flags.size) : PHONES[id];
    if (!size) throw new Error(`unknown phone ${id}; known: ${Object.keys(PHONES).join(", ")}`);
    for (const screen of SCREENS) {
      if (wanted && !wanted.includes(screen.name)) continue;
      const { ctx, page, errors, view } = await openGame(browser, { port: server.port, layout, ...size, dsf, taught: screen.taught, save: screen.save, hideLegal: !flags.legal });
      let note = "";
      try {
        await screen.reach(page);
        await sleep(400);
        const shot = await page.screenshot();
        const file = join(out, `merge-dock-portrait-${screen.name}-${id}-${size.width * dsf}x${size.height * dsf}.png`);
        writeFileSync(file, shot);
        // Text outside the visible window is the cheap check; the stage geometry is reported so tall-phone bars are visible.
        const outside = (await texts(page)).filter((t) => t.text && (t.x < -1 || t.x + t.width > size.width + 1 || t.y < -1 || t.y + t.height > size.height + 1));
        const v = await page.evaluate(() => window.__bg.view);
        note = `stage ${v.designWidth}x${v.designHeight} scale ${v.scale.toFixed(3)} area ${Math.round(v.area.x)},${Math.round(v.area.y)} ${Math.round(v.area.width)}x${Math.round(v.area.height)}; blocked=${await page.evaluate(() => window.__bg.blocked)}; text outside window: ${outside.length ? outside.map((t) => `"${t.text.slice(0, 24)}"`).join(", ") : "none"}`;
        report.push({ screen: screen.name, phone: id, file, note, errors });
        console.log(`${screen.name} ${id}: ${file}\n  ${note}${errors.length ? `\n  page errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
      } catch (e) {
        console.log(`${screen.name} ${id}: FAILED ${String(e.message).slice(0, 120)}`);
      }
      await ctx.close();
    }
  }
  await browser.close();
  writeFileSync(join(out, "report.json"), JSON.stringify({ layout, dsf, report }, null, 2));
} finally {
  server.stop();
}
