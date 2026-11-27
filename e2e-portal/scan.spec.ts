import { expect, test } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { listFiles, packageFor, PORTAL, PORTAL_NAMES, portalGames } from "./lib";

/**
 * PR3: scan the package for portal names that do not belong in it. Three layers, strictest first:
 *   1. File names: no portal name at all.
 *   2. The static index.html as a reviewer reads it (text, title, alt and meta, no scripts): no portal name at all,
 *      the portal's own included. GamePix rejected a build for "GamePix" in the footer.
 *   3. Every other text file (JS, CSS, JSON, credits): no OTHER portal's name. The portal's own name is allowed
 *      there because its SDK URL has to be in the driver code.
 * Images cannot be read without OCR, so they are listed in the test output for a manual look (cover, icon, promo art).
 * The page text after the game has run is checked in reviewer.spec.ts.
 */
const TEXT = /\.(html|js|mjs|css|json|txt|md|svg|webmanifest)$/i;
const IMAGE = /\.(png|jpe?g|webp|gif|ico)$/i;
const games = await portalGames();

for (const game of games) {
  test(`${PORTAL}: ${game.folder} has no foreign portal names`, async ({}, testInfo) => {
    const pkg = packageFor(game);
    const files = listFiles(pkg.dir);
    testInfo.annotations.push({ type: "package", description: pkg.source });
    const findings: string[] = [];

    for (const f of files) for (const p of PORTAL_NAMES) if (p.re.test(f)) findings.push(`file name "${f}" names ${p.id}`);

    const html = readFileSync(join(pkg.dir, "index.html"), "utf8");
    const visible = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<(?!\/?(?:img|meta|title)\b)[^>]*>/gi, " ");
    for (const p of PORTAL_NAMES) {
      const m = visible.match(new RegExp(`.{0,60}${p.re.source}.{0,60}`, "i"));
      if (m) findings.push(`index.html names ${p.id}: "${m[0].replace(/\s+/g, " ").trim()}"`);
    }

    for (const f of files) {
      if (f === "index.html" || !TEXT.test(f)) continue;
      const text = readFileSync(join(pkg.dir, f), "utf8");
      for (const p of PORTAL_NAMES) {
        if (p.id === PORTAL) continue;
        const m = text.match(new RegExp(`.{0,50}${p.re.source}.{0,50}`, "i"));
        if (!m) continue;
        const line = `${f} names ${p.id}: "${m[0].replace(/\s+/g, " ").trim()}"`;
        // Credits cite asset authors' own pages (for example tallbeard.itch.io). A reviewer only meets them by opening
        // the file, so they are listed for a manual look rather than failed.
        if (/^(credits\.md|credits\/)/i.test(f)) testInfo.annotations.push({ type: "credits-mention", description: line });
        else findings.push(line);
      }
    }

    const images = files.filter((f) => IMAGE.test(f)).map((f) => `${f} (${Math.round(statSync(join(pkg.dir, f)).size / 1024)} KB)`);
    testInfo.annotations.push({ type: "images-for-manual-look", description: images.join("; ") || "none" });
    expect(findings, "portal names found in the package").toEqual([]);
  });
}
