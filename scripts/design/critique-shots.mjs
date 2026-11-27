// Visual quality gate (#224). Screenshots a BUILT game's title, play and end screens at three sizes, builds one contact
// sheet, measures how flat the thumbnail is, and writes a critique file with the rubric ready to score.
//
//   node scripts/design/critique-shots.mjs <folder> [outDir] [portOffset]    capture (builds dist-display first)
//   node scripts/design/critique-shots.mjs --check <critique.md>             check a filled-in critique
//
// Rubric and pass line: docs/visual-quality-rubric.md. The numbers here are hints; the score comes from LOOKING at
// contact-sheet.png and the PNGs, and writing one line of evidence per dimension in critique.md.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const DIMENSIONS = ["hierarchy", "depth", "cohesion", "thumbnail"];
export const SIZES = [
  { name: "desktop", width: 1280, height: 720 },
  { name: "phone", width: 852, height: 393 }, // iPhone 15 landscape
  { name: "thumb", width: 315, height: 250 }, // itch.io cover size
];
export const PASS_TOTAL = 8; // of 12
export const PASS_MIN = 1; // no dimension below this

/** Parses `hierarchy: 2 - evidence` lines from a critique and returns the problems found (empty means it passes). */
export function checkCritique(text) {
  const problems = [];
  const scores = {};
  for (const d of DIMENSIONS) {
    const m = text.match(new RegExp(`^\\s*[-*]?\\s*${d}\\s*:\\s*([0-3])\\s*(?:[-–:]\\s*(.+))?$`, "im"));
    if (!m) {
      problems.push(`no score for "${d}" (write "${d}: 0-3 - evidence")`);
      continue;
    }
    scores[d] = Number(m[1]);
    if (!m[2] || m[2].trim().length < 12) problems.push(`"${d}" needs a line of evidence (what you saw, in which screenshot)`);
  }
  const have = Object.values(scores);
  if (have.length === DIMENSIONS.length) {
    const total = have.reduce((a, b) => a + b, 0);
    if (total < PASS_TOTAL) problems.push(`total ${total}/12 is below the pass line ${PASS_TOTAL}`);
    for (const d of DIMENSIONS) if (scores[d] < PASS_MIN) problems.push(`"${d}" scored ${scores[d]}; no dimension may be below ${PASS_MIN}`);
  }
  return problems;
}

async function capture(folder, outDirArg, offsetArg) {
  const { chromium } = await import("@playwright/test");
  // e2e/serve.mjs serves games/<folder>/dist-display when it exists, so a stale one would be screenshotted instead of the
  // current source (this happened while building the script). Always rebuild it first.
  const built = spawnSync("npm", ["run", "build", "-w", `games/${folder}`, "--", "--outDir", "dist-display", "--emptyOutDir"], { stdio: "ignore", shell: process.platform === "win32" });
  if (built.status !== 0) throw new Error(`building games/${folder} (dist-display) failed`);
  const outDir = resolve(outDirArg ?? join("test-results", "critique", folder));
  mkdirSync(outDir, { recursive: true });
  const port = 4900 + (offsetArg ? Number(offsetArg) : process.pid % 400);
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

    const files = []; // { state, size, file }
    const shootAll = async (state) => {
      for (const s of SIZES) {
        await page.setViewportSize({ width: s.width, height: s.height });
        await sleep(450);
        const file = join(outDir, `${state}-${s.name}.png`);
        await page.screenshot({ path: file });
        files.push({ state, size: s.name, file });
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await sleep(300);
    };
    const area = () => page.evaluate(() => window.__bg.view.area);
    const clickPlay = async () => {
      const items = await page.evaluate(() => window.__bg.interactives().map((i) => ({ label: i.label, x: i.x, y: i.y, width: i.width, height: i.height })));
      const pick = items.find((i) => /play|start|begin|quick|new|go|tap/i.test(i.label)) ?? items.find((i) => i.label) ?? items[0];
      // A button's reported box can include the origin, so click its own label text when it can be found (as tour.mjs does).
      const texts = await page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height })));
      const label = pick && texts.find((t) => t.text.trim().toLowerCase() === pick.label.trim().toLowerCase());
      const a = await area();
      const p = label ? { x: label.x + label.width / 2, y: label.y + label.height / 2 } : pick ? { x: pick.x + pick.width / 2, y: pick.y + pick.height / 2 } : { x: a.x + a.width / 2, y: a.y + a.height / 2 };
      await page.mouse.click(p.x, p.y);
    };
    const overShown = () => page.evaluate(() => window.__bg.texts().some((t) => /game over|you lost|caught|try again|retry|play again|new best/i.test(t.text)));

    await shootAll("title");
    const serial0 = await page.evaluate(() => window.__bg.sceneSerial);
    for (let i = 0; i < 10; i++) {
      await clickPlay();
      await sleep(900);
      if ((await page.evaluate(() => window.__bg.sceneSerial)) !== serial0) break;
    }
    const a = await area();
    const cx = a.x + a.width / 2;
    const cy = a.y + a.height / 2;
    await page.keyboard.press("Space");
    await page.mouse.click(cx, cy);
    await sleep(1500);
    // Shoot early: random taps are poor play, and a run that has already ended would be scored as the play screen.
    await shootAll("play");

    // End screen: let the run end on its own (random taps are poor play), up to about 60 s.
    let ended = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 40000) {
      if (await overShown()) {
        ended = true;
        break;
      }
      await page.mouse.click(cx + ((Date.now() % 7) - 3) * 60, cy);
      await sleep(700);
    }
    await sleep(900);
    await shootAll("end");
    await browser.close();

    // Contact sheet: one row per state, one column per size, drawn in a plain page so no image library is needed.
    const b2 = await chromium.launch();
    const sheetPage = await b2.newPage({ viewport: { width: 1700, height: 1100 } });
    const cell = (f) => `<figure><img src="data:image/png;base64,${readFileSync(f.file).toString("base64")}" style="max-width:${f.size === "desktop" ? 640 : f.size === "phone" ? 426 : 315}px"><figcaption>${f.state} / ${f.size}</figcaption></figure>`;
    await sheetPage.setContent(`<body style="margin:12px;background:#222;color:#ddd;font:14px sans-serif"><div style="display:grid;grid-template-columns:660px 446px 335px;gap:8px;align-items:start">${files.map(cell).join("")}</div></body>`);
    await sheetPage.waitForTimeout(500);
    await sheetPage.screenshot({ path: join(outDir, "contact-sheet.png"), fullPage: true });

    // Flatness hint on the title and play thumbnails: share of pixels in the most common colour bucket, and colour buckets used.
    const hints = {};
    for (const f of files.filter((x) => x.size === "thumb")) {
      const data = readFileSync(f.file).toString("base64");
      hints[f.state] = await sheetPage.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(0, 0, c.width, c.height).data;
        const buckets = new Map();
        for (let i = 0; i < px.length; i += 4) {
          const k = ((px[i] >> 5) << 6) | ((px[i + 1] >> 5) << 3) | (px[i + 2] >> 5);
          buckets.set(k, (buckets.get(k) ?? 0) + 1);
        }
        const top = Math.max(...buckets.values());
        return { topBucketShare: Math.round((top / (px.length / 4)) * 100), colourBuckets: buckets.size };
      }, data);
    }
    await b2.close();

    const hintLines = Object.entries(hints).map(([s, h]) => `- ${s} thumbnail: ${h.topBucketShare}% of pixels in one colour bucket, ${h.colourBuckets} colour buckets used (a very high share or very few buckets reads flat)`);
    const md = `# Visual critique: ${folder}

Captured ${new Date().toISOString().slice(0, 10)}. Sizes: ${SIZES.map((s) => `${s.name} ${s.width}x${s.height}`).join(", ")}. End screen reached: ${ended ? "yes" : "NO (the run did not end by itself; the last frame is shown)"}.
Look at contact-sheet.png and the individual PNGs in this folder. Rubric: docs/visual-quality-rubric.md.

## Hints (numbers, not scores)
${hintLines.join("\n")}
${errors.length ? `- page errors: ${errors.slice(0, 3).join(" | ")}\n` : ""}
## Scores (0 to 3, then a dash and one line of evidence naming the screenshot)
- hierarchy: 
- depth: 
- cohesion: 
- thumbnail: 

Pass: total at least ${PASS_TOTAL} of 12 and no dimension below ${PASS_MIN}. Check with: node scripts/design/critique-shots.mjs --check <this file>

## Fixes to make before shipping
- 
`;
    writeFileSync(join(outDir, "critique.md"), md);
    console.log(`Wrote ${files.length} screenshots, contact-sheet.png and critique.md to ${outDir}`);
    if (!ended) console.log("The run did not reach an end screen by itself: capture that screen by hand.");
  } finally {
    server.kill();
  }
}

const args = process.argv.slice(2);
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (args[0] === "--check") {
    const file = args[1];
    if (!file) {
      console.error("usage: node scripts/design/critique-shots.mjs --check <critique.md>");
      process.exit(2);
    }
    const problems = checkCritique(readFileSync(file, "utf8"));
    if (problems.length) {
      console.error(problems.map((p) => `FAIL ${p}`).join("\n"));
      process.exit(1);
    }
    console.log("critique passes");
  } else if (!args[0]) {
    console.error("usage: node scripts/design/critique-shots.mjs <folder> [outDir] [portOffset]");
    process.exit(2);
  } else {
    await capture(args[0], args[1], args[2]);
  }
}
