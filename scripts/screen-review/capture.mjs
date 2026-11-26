// Screens no one had seen (issue #158): captures them with Playwright and checks each one automatically.
//
//   node scripts/screen-review/capture.mjs [game ...] [--out release/screen-review]
//
// Needs the display builds (`npm run build:display`, or a build of the games named). For each screen it sets up a
// save where content is locked (days, maps, worlds), reaches the screen, takes a screenshot, and reports:
//   - text boxes that overlap each other by more than a third of the smaller one
//   - buttons that overlap each other
//   - text or buttons outside the stage
//   - text under the 14 px minimum at 852x393 (checked in the phone-size pass)
// Each screen runs at 1280x720 (screenshots are for looking at) and at 852x393 (phone landscape).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { SCREENS } from "./screens.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
const flagIdx = args.indexOf("--out");
const out = resolve(root, flagIdx >= 0 ? args[flagIdx + 1] : "release/screen-review");
const named = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1] === "--out"));
const games = named.length ? named : Object.keys(SCREENS);
mkdirSync(out, { recursive: true });

const port = 4860 + (process.pid % 100);
const server = spawn(process.execPath, ["e2e/serve.mjs", String(port)], { stdio: "ignore", cwd: root });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWPORTS = [
  { id: "desktop", width: 1280, height: 720 },
  { id: "phone", width: 852, height: 393 },
];

/** Overlap checks on what the test hook reports. Boxes are page pixels. */
function analyse(texts, buttons, view) {
  const findings = [];
  const area = (b) => Math.max(0, b.width) * Math.max(0, b.height);
  const inter = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const live = texts.filter((t) => t.text.trim() && area(t) > 0);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const small = Math.min(area(live[i]), area(live[j]));
      if (small > 0 && inter(live[i], live[j]) / small > 0.33) findings.push(`text overlaps text: "${live[i].text.trim().slice(0, 28)}" and "${live[j].text.trim().slice(0, 28)}"`);
    }
  }
  for (let i = 0; i < buttons.length; i++) {
    for (let j = i + 1; j < buttons.length; j++) {
      const small = Math.min(area(buttons[i]), area(buttons[j]));
      if (small > 0 && inter(buttons[i], buttons[j]) / small > 0.2) findings.push(`button overlaps button: "${buttons[i].label}" and "${buttons[j].label}"`);
    }
  }
  const a = view.area;
  const outside = (b) => b.x < a.x - 2 || b.y < a.y - 2 || b.x + b.width > a.x + a.width + 2 || b.y + b.height > a.y + a.height + 2;
  for (const t of live) if (outside(t)) findings.push(`text outside the stage: "${t.text.trim().slice(0, 28)}"`);
  for (const b of buttons) if (area(b) > 0 && outside(b)) findings.push(`button outside the stage: "${b.label}"`);
  return findings;
}

const report = [];
try {
  await sleep(1500);
  const browser = await chromium.launch({ args: process.platform === "win32" ? ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] : [] });
  for (const game of games) {
    const spec = SCREENS[game];
    if (!spec) {
      console.error(`no screens for ${game}`);
      continue;
    }
    for (const vp of VIEWPORTS) {
      for (const screen of spec.screens) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        // The save is written before the game loads, under the game's own key prefix.
        await page.addInitScript(([id, save]) => {
          try {
            for (const [key, value] of Object.entries(save)) if (localStorage.getItem(`${id}:${key}`) === null) localStorage.setItem(`${id}:${key}`, JSON.stringify(value));
          } catch {
            /* no storage */
          }
        }, [spec.id, screen.save ?? {}]);
        // A fresh context per screen is clean but slow to load under GPU rendering: retry a load that times out.
        let loaded = false;
        for (let attempt = 0; attempt < 3 && !loaded; attempt++) {
          try {
            await page.goto(`http://127.0.0.1:${port}/${game}/`, { timeout: 60000 });
            await page.waitForFunction(() => window.__bg && window.__bg.interactives, null, { timeout: 30000 });
            loaded = true;
          } catch (e) {
            console.log(`  load failed (${String(e.message).slice(0, 60).replace(/\s+/g, " ")}), attempt ${attempt + 1}`);
          }
        }
        if (!loaded) {
          report.push({ game, screen: screen.name, viewport: vp.id, file: "", note: "page did not load", findings: [] });
          await ctx.close();
          continue;
        }
        await sleep(1500);

        const view = await page.evaluate(() => window.__bg.view);
        const at = ([x, y]) => [view.area.x + x * view.scale, view.area.y + y * view.scale];
        const ctl = {
          page,
          sleep,
          clickText: async (re) => {
            const texts = await page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height })));
            const t = texts.find((x) => re.test(x.text.trim()));
            if (!t) throw new Error(`no text matching ${re}`);
            await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
          },
          click: async (p) => page.mouse.click(...at(p)),
          waitText: async (re, ms) => {
            const end = Date.now() + ms;
            while (Date.now() < end) {
              const found = await page.evaluate((src) => window.__bg.texts().some((t) => new RegExp(src, "i").test(t.text)), re.source);
              if (found) return true;
              await sleep(1000);
            }
            return false;
          },
        };

        let note = "";
        try {
          await screen.reach(ctl);
          await sleep(screen.settle ?? 900);
        } catch (e) {
          note = `could not reach: ${e.message}`;
        }
        const file = `${game}-${screen.name}-${vp.id}.png`;
        await page.screenshot({ path: join(out, file) });
        let findings = [];
        if (!note) {
          const texts = await page.evaluate(() => window.__bg.texts().map((t) => ({ text: t.text, x: t.x, y: t.y, width: t.width, height: t.height, fontSize: t.screenFontSize })));
          const buttons = await page.evaluate(() => window.__bg.interactives().map((b) => ({ label: b.label, x: b.x, y: b.y, width: b.width, height: b.height })));
          findings = analyse(texts, buttons, view);
          if (vp.id === "phone") {
            for (const t of texts) if (t.text.trim() && typeof t.fontSize === "number" && t.fontSize > 0 && t.fontSize < 14) findings.push(`text under 14 px at phone size: "${t.text.trim().slice(0, 28)}" (${t.fontSize.toFixed(1)} px)`);
          }
        }
        if (errors.length) findings.push(`page error: ${errors[0].slice(0, 120)}`);
        report.push({ game, screen: screen.name, viewport: vp.id, file, note, findings });
        console.log(`${game} / ${screen.name} / ${vp.id}: ${note || (findings.length ? `${findings.length} finding(s)` : "clean")}`);
        await ctx.close();
      }
    }
  }
  await browser.close();
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2));
  const issues = report.filter((r) => r.note || r.findings.length);
  console.log(`\n${report.length} captures, ${issues.length} with findings or not reached. Report: ${join(out, "report.json")}`);
} finally {
  server.kill();
}
