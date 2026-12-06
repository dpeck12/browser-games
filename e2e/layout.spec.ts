import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { BgApi, BgInteractive, BgText } from "../packages/core/src/test-hook-types";
import { selectDevices, type Device } from "./devices";
import { discoverGames, ROOT } from "./games";
import { openGame, PHONE_INSETS, LOAD_TIMEOUT } from "./helpers";
import { KNOWN, type Rule } from "./known-issues";

/**
 * Layout checks per game x touch device, on the title screen and on the first
 * gameplay screen (reached by tapping Play by its text, when there is one):
 *
 *   tap-size    every tap target is at least MIN_TAP_DESIGN design px on its short side (the project rule, #30)
 *   off-screen  every tap target lies fully inside the viewport
 *   safe-area   no tap target sits inside the notch / home-bar insets of a phone
 *   text-size   no canvas text is smaller than MIN_TEXT on-screen px (screens 800 px wide and up)
 *   edge-strip  the title screen is painted to both side edges of the canvas: with the legal footer (or a wide phone) the
 *               view is wider than 16:9, and a dim or backdrop drawn only to 1280 design px leaves a light strip (#178)
 *
 * Known failures are listed in known-issues.ts with an issue number. They pass
 * with an annotation. If a known failure stops happening the test fails, so the
 * list cannot go stale. Raw measurements go to test-results/layout/.
 */

/**
 * Project rule (#30): tap targets are at least 88 design px. On the smallest
 * phone this is about 41 CSS px; Apple suggests 44 pt, Google 48 dp.
 */
const MIN_TAP_DESIGN = 88;
/** Smallest readable canvas text on screen, per docs/crazygames-checklist.md. */
const MIN_TEXT = 14;
/** Insets the phone runs pretend to have (the game is told the same values through CSS, see helpers.ts). */
const INSETS = PHONE_INSETS;
// "quick run" is Ring Keep's title button: without it this test never reached its play screen and missed its 24 px text (#175).
const START_LABEL = /^(play|start|quick run|tap to (play|start)|new game|begin|go)\b/i;
/** Games without the hook. Empty. */
const NO_CORE = new Set<string>();

const games = discoverGames().filter((g) => !NO_CORE.has(g.folder));
const devices = selectDevices().filter((d) => d.orientation === "landscape" && d.touch && d.spec.group !== "portal" || d.id === "cg-mobile-800x450-landscape");

/** Games with a portrait layout that the display build only shows with ?layout=auto (#318): their phone-upright cases run too. */
const PORTRAIT_GAMES = new Set(["hearthwick"]);
const portraitDevices = selectDevices("small-android,iphone-se,iphone-15").filter((d) => d.orientation === "portrait" && d.touch);

interface Snapshot {
  screen: "title" | "play";
  interactives: BgInteractive[];
  texts: BgText[];
}

/**
 * Compares a 2 px column at the left edge of the canvas with one at the right edge, on three rows clear of the HUD.
 * A symmetric game matches on at least one row; a strip of page background on one side matches on none (#178).
 * Returns a description of the mismatch, or null.
 */
async function edgeStrip(page: Page): Promise<string | null> {
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  return page.evaluate(async (b64) => {
    const c = document.querySelector("canvas")?.getBoundingClientRect();
    if (!c) return null;
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const scale = img.width / window.innerWidth;
    const cv = document.createElement("canvas");
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const px = (x: number, y: number) => ctx.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data;
    // A strip is ONE edge showing the PAGE background while the other edge does not. Both edges on the page background is
    // ordinary letterboxing, and two different game colours is a scene that differs left to right. (An earlier version
    // compared the two edges with each other, which wrongly failed Merge Dock's sea on the left and planks on the right
    // whenever the stage filled the viewport width, #273.)
    const bg = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g)?.slice(0, 3).map(Number);
    if (!bg || bg.length < 3) return null;
    const dist = (p: Uint8ClampedArray) => Math.abs(p[0]! - bg[0]!) + Math.abs(p[1]! - bg[1]!) + Math.abs(p[2]! - bg[2]!);
    const found: string[] = [];
    for (const f of [0.35, 0.55, 0.85]) {
      const y = c.y + c.height * f;
      const l = dist(px(c.x + 2, y));
      const r = dist(px(c.x + c.width - 3, y));
      if ((l <= 12) !== (r <= 12)) found.push(`the ${l <= 12 ? "left" : "right"} edge of the canvas shows the page background and the other edge does not (strip of page background; edge distances ${l} and ${r})`);
    }
    return found[0] ?? null;
  }, png);
}

async function snapshot(page: Page, screen: Snapshot["screen"]): Promise<Snapshot> {
  const data = await page.evaluate(() => {
    const bg = window.__bg as BgApi;
    return { interactives: bg.interactives(), texts: bg.texts() };
  });
  return { screen, ...data };
}

function check(device: Device, snaps: Snapshot[]): Record<Rule, string[]> {
  const out: Record<Rule, string[]> = { "tap-size": [], "off-screen": [], "safe-area": [], "text-size": [], "edge-strip": [] };
  const name = (b: BgInteractive) => b.label || "(icon)";
  for (const s of snaps) {
    for (const b of s.interactives) {
      const shortDesign = Math.min(b.designWidth, b.designHeight);
      if (shortDesign < MIN_TAP_DESIGN - 1) {
        out["tap-size"].push(`${s.screen}: ${name(b)} is ${Math.round(b.designWidth)}x${Math.round(b.designHeight)} design px (${Math.round(b.width)}x${Math.round(b.height)} px on screen)`);
      }
      const outside = b.x < -1 || b.y < -1 || b.x + b.width > device.width + 1 || b.y + b.height > device.height + 1;
      if (outside) out["off-screen"].push(`${s.screen}: ${name(b)} at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`);
      if (device.spec.group === "phone") {
        const inInset = b.x < INSETS.left || b.x + b.width > device.width - INSETS.right || b.y + b.height > device.height - INSETS.bottom;
        if (inInset) out["safe-area"].push(`${s.screen}: ${name(b)} reaches into the notch or home-bar inset`);
      }
    }
    if (device.width >= 800) {
      for (const t of s.texts) {
        if (t.screenFontSize < MIN_TEXT) out["text-size"].push(`${s.screen}: "${t.text.slice(0, 40)}" is ${t.screenFontSize.toFixed(1)} px`);
      }
    }
  }
  return out;
}

for (const game of games) {
  test.describe(game.folder, () => {
    for (const device of [...devices, ...(PORTRAIT_GAMES.has(game.folder) ? portraitDevices : [])]) {
      test(`layout on ${device.id}`, async ({ playwright, browserName }, testInfo) => {
        const { close, page, errors } = await openGame(playwright[browserName], game.folder, device, device.orientation === "portrait" ? "?layout=auto" : "");
        try {
          await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(800);
          const snaps: Snapshot[] = [await snapshot(page, "title")];
          const strip = await edgeStrip(page);

          const start = snaps[0]!.texts.find((t) => START_LABEL.test(t.text));
          if (start) {
            const before = snaps[0]!.texts.map((t) => t.text).join("|");
            await page.mouse.click(start.x + start.width / 2, start.y + start.height / 2);
            await page.waitForFunction((b) => (window.__bg?.texts().map((t) => t.text).join("|") ?? b) !== b, before, { timeout: LOAD_TIMEOUT });
            await page.waitForTimeout(600);
            snaps.push(await snapshot(page, "play"));
          }

          // The legal footer must sit outside the canvas, never over the game's own hints (#78).
          const legalOverlap = await page.evaluate(() => {
            const l = document.getElementById("legal")?.getBoundingClientRect();
            const c = document.querySelector("canvas")?.getBoundingClientRect();
            if (!l || !c || l.height === 0) return 0;
            return Math.max(0, Math.min(l.bottom, c.bottom) - Math.max(l.top, c.top));
          });
          const found = check(device, snaps);
          if (strip) found["edge-strip"].push(`title: ${strip}`);
          if (legalOverlap > 1) found["off-screen"].push(`legal footer covers ${Math.round(legalOverlap)} px of the canvas`);
          const dir = join(ROOT, "test-results", "layout");
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, `${game.folder}__${device.id}.json`), JSON.stringify({ game: game.folder, device: device.id, found, snaps }, null, 1));

          const known = KNOWN[game.folder] ?? {};
          const failures: string[] = [];
          for (const rule of Object.keys(found) as Rule[]) {
            const list = found[rule];
            const issue = known[rule];
            if (list.length > 0 && issue) {
              testInfo.annotations.push({ type: `known ${rule}`, description: `${issue}: ${list.length} finding(s), e.g. ${list[0]}` });
            } else if (list.length > 0) {
              failures.push(`${rule}:\n    ${list.join("\n    ")}`);
            } else if (issue && isCanary(rule, device)) {
              failures.push(`${rule}: listed as a known issue (${issue}) but nothing failed on ${device.id}. Remove it from e2e/known-issues.ts.`);
            }
          }
          expect(failures, failures.join("\n")).toEqual([]);
          expect(errors, "console/page/network errors").toEqual([]);
        } finally {
          await close();
        }
      });
    }
  });
}

/**
 * A known issue is only proven fixed on the device where it shows up worst:
 * the smallest screen the rule is measured on. Elsewhere it may pass by luck
 * (a bigger screen scales text up), which says nothing about a fix.
 */
function isCanary(rule: Rule, device: Device): boolean {
  // 852x393 draws the stage smaller than 800x450, so text is smallest there.
  if (rule === "text-size") return device.id === "iphone-15-landscape";
  return device.id === "iphone-se-landscape";
}
