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
const START_LABEL = /^(play|start|tap to (play|start)|new game|begin|go)\b/i;
/** Games without the hook. Empty: Wobble Wheels has its own DOM version (games/wobble-wheels/src/test-hook.ts). */
const NO_CORE = new Set<string>();

const games = discoverGames().filter((g) => !NO_CORE.has(g.folder));
const devices = selectDevices().filter((d) => d.orientation === "landscape" && d.touch && d.spec.group !== "portal" || d.id === "cg-mobile-800x450-landscape");

interface Snapshot {
  screen: "title" | "play";
  interactives: BgInteractive[];
  texts: BgText[];
}

async function snapshot(page: Page, screen: Snapshot["screen"]): Promise<Snapshot> {
  const data = await page.evaluate(() => {
    const bg = window.__bg as BgApi;
    return { interactives: bg.interactives(), texts: bg.texts() };
  });
  return { screen, ...data };
}

function check(device: Device, snaps: Snapshot[]): Record<Rule, string[]> {
  const out: Record<Rule, string[]> = { "tap-size": [], "off-screen": [], "safe-area": [], "text-size": [] };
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
    for (const device of devices) {
      test(`layout on ${device.id}`, async ({ playwright, browserName }, testInfo) => {
        const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
        try {
          await page.waitForFunction(() => window.__bg?.scene, undefined, { timeout: LOAD_TIMEOUT });
          await page.waitForTimeout(800);
          const snaps: Snapshot[] = [await snapshot(page, "title")];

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
