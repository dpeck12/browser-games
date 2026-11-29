// Downloads the fonts used by the design system preview into test-results/design/fonts (gitignored).
// Each is an OFL-1.1 @fontsource package; only the latin woff2 of the weight we use is kept.
// Usage: node scripts/design/fetch-fonts.mjs
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ART_DIRECTIONS } from "../../packages/core/src/art-directions.ts";
import { BODY_FONT, FONTS } from "./derive-theme.mjs";

const out = join(process.cwd(), "test-results", "design", "fonts");
mkdirSync(out, { recursive: true });

const wanted = new Map([[BODY_FONT.package, BODY_FONT.weight]]);
for (const f of Object.values(FONTS)) wanted.set(f.package, f.weight);
for (const d of Object.values(ART_DIRECTIONS)) for (const f of [d.display, d.body, d.longText]) if (f) wanted.set(f.package, f.weight);

for (const [pkg, weight] of wanted) {
  const target = join(out, `${pkg}-${weight}.woff2`);
  const licTarget = join(out, `${pkg}-OFL.txt`);
  if (existsSync(target) && existsSync(licTarget)) continue;
  const work = mkdtempSync(join(tmpdir(), `font-${pkg}-`)); // each download goes in its own new, empty folder
  const run = (cmd, args) => spawnSync(cmd, args, { cwd: work, encoding: "utf8", shell: process.platform === "win32" });
  const pack = run("npm", ["pack", `@fontsource/${pkg}`, "--silent"]);
  const tgz = readdirSync(work).find((f) => f.endsWith(".tgz"));
  if (pack.status !== 0 || !tgz) { console.error(`failed to download ${pkg}`); continue; }
  run("tar", ["-xzf", tgz]);
  const src = join(work, "package", "files", `${pkg}-latin-${weight}-normal.woff2`);
  if (!existsSync(src)) { console.error(`no latin ${weight} file in ${pkg}`); continue; }
  copyFileSync(src, target);
  const lic = join(work, "package", "LICENSE");
  if (existsSync(lic)) copyFileSync(lic, licTarget);
  console.log("fetched", target);
}
console.log("fonts ready in", out);
