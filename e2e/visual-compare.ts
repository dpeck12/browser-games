import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Page } from "@playwright/test";
import { ROOT } from "./games";

/**
 * Baseline image comparison done inside the browser (decode with
 * createImageBitmap, compare on a canvas), so it needs no PNG library and does
 * not depend on Playwright's own screenshot comparer, which breaks on some
 * Node versions ("Class constructor Inflate cannot be invoked without 'new'").
 *
 * Baselines live in e2e/__screenshots__/<name>. With VISUAL_UPDATE=1 they are
 * written or replaced; otherwise a missing baseline is a failure. A failing
 * comparison writes the actual and a diff image to test-results/visual/.
 */
const BASELINES = join(ROOT, "e2e", "__screenshots__");
const FAILURES = join(ROOT, "test-results", "visual");

/** Per-pixel colour distance (sum of channel differences, 0..765) above which a pixel counts as different. */
const PIXEL_THRESHOLD = 60;

export interface VisualResult {
  ok: boolean;
  message: string;
}

export async function compareToBaseline(page: Page, name: string, tolerance: number): Promise<VisualResult> {
  const actual = await page.screenshot();
  const baselinePath = join(BASELINES, name);

  if (process.env.VISUAL_UPDATE) {
    mkdirSync(dirname(baselinePath), { recursive: true });
    writeFileSync(baselinePath, actual);
    return { ok: true, message: `baseline written: ${name}` };
  }
  if (!existsSync(baselinePath)) {
    return { ok: false, message: `no baseline for ${name}. Create it with: npm run test:display:visual -- --update-snapshots` };
  }

  const baseline = readFileSync(baselinePath);
  const r = await page.evaluate(
    async ({ a, b, threshold }) => {
      const load = async (b64: string) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        return createImageBitmap(new Blob([bytes], { type: "image/png" }));
      };
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      if (ia.width !== ib.width || ia.height !== ib.height) {
        return { sizeMismatch: `${ia.width}x${ia.height} vs baseline ${ib.width}x${ib.height}`, ratio: 1, diff: "" };
      }
      const w = ia.width;
      const h = ia.height;
      const read = (img: ImageBitmap) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, w, h);
      };
      const da = read(ia);
      const db = read(ib);
      const out = new ImageData(w, h);
      let diff = 0;
      for (let i = 0; i < da.data.length; i += 4) {
        const d = Math.abs(da.data[i]! - db.data[i]!) + Math.abs(da.data[i + 1]! - db.data[i + 1]!) + Math.abs(da.data[i + 2]! - db.data[i + 2]!);
        if (d > threshold) {
          diff++;
          out.data[i] = 255;
          out.data[i + 1] = 0;
          out.data[i + 2] = 60;
        } else {
          const g = (da.data[i]! + da.data[i + 1]! + da.data[i + 2]!) / 3;
          out.data[i] = out.data[i + 1] = out.data[i + 2] = 40 + g * 0.35;
        }
        out.data[i + 3] = 255;
      }
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d")!.putImageData(out, 0, 0);
      return { sizeMismatch: "", ratio: diff / (w * h), diff: c.toDataURL("image/png").split(",")[1]! };
    },
    { a: actual.toString("base64"), b: baseline.toString("base64"), threshold: PIXEL_THRESHOLD },
  );

  if (r.sizeMismatch) {
    saveFailure(name, actual, null);
    return { ok: false, message: `${name}: size differs, ${r.sizeMismatch}` };
  }
  if (r.ratio > tolerance) {
    saveFailure(name, actual, Buffer.from(r.diff, "base64"));
    return { ok: false, message: `${name}: ${(r.ratio * 100).toFixed(2)}% of pixels differ (allowed ${(tolerance * 100).toFixed(1)}%). See test-results/visual/${name.replace(/\.png$/, "")}-diff.png` };
  }
  return { ok: true, message: `${name}: ${(r.ratio * 100).toFixed(2)}% differ` };
}

function saveFailure(name: string, actual: Buffer, diff: Buffer | null): void {
  const base = join(FAILURES, name.replace(/\.png$/, ""));
  mkdirSync(dirname(base), { recursive: true });
  writeFileSync(`${base}-actual.png`, actual);
  if (diff) writeFileSync(`${base}-diff.png`, diff);
}
