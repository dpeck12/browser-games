// Screenshots each theme row of test-results/design/preview.html to theme-<n>.png.
// Run render-preview.mjs first.
import { chromium } from "@playwright/test";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = join(process.cwd(), "test-results", "design");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2480, height: 1000 } });
await page.goto(pathToFileURL(join(dir, "preview.html")).href);
const rows = await page.$$(".row");
for (let i = 0; i < rows.length; i++) await rows[i].screenshot({ path: join(dir, `theme-${i}.png`) });
await browser.close();
console.log(`${rows.length} screenshots in ${dir}`);
