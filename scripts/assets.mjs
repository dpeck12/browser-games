// Asset licence manifest and size report (#212, #221).
//   npm run assets                 list rules and problems; exit 1 if a shipped file has no licence rule
//   npm run assets -- --sizes      add the size report: per game, per kind, biggest files, and what could be smaller
//   npm run assets -- --write      regenerate docs/asset-licences.md from docs/asset-manifest.json
// "Shipped" means a file in games/<game>/public/. Fonts also need their OFL text next to them. Add a rule to
// docs/asset-manifest.json when you add an asset; the pre-push gate (verify tier 0) fails without one.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BIG_FILE, checkAssets, kb, licenceMarkdown, scanAssets, sizeReport } from "./assets-lib.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());
const args = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(root, "docs", "asset-manifest.json"), "utf8"));
const files = scanAssets(root);
const problems = checkAssets(manifest, files, (p) => existsSync(join(root, p)));

console.log(`${files.length} shipped asset files, ${kb(files.reduce((n, f) => n + f.bytes, 0))}, ${manifest.rules.length} licence rules.`);

if (args.includes("--write")) {
  writeFileSync(join(root, "docs", "asset-licences.md"), licenceMarkdown(manifest, files));
  console.log("Wrote docs/asset-licences.md");
}

if (args.includes("--sizes")) {
  const r = sizeReport(files);
  console.log("\nBy kind:");
  for (const k of r.perKind) console.log(`  ${k.kind.padEnd(8)} ${kb(k.bytes).padStart(12)}`);
  console.log("\nBy game (shipped public/ only; the JS bundle is in `npm run perf:bundle`):");
  for (const g of r.perGame) console.log(`  ${g.game.padEnd(16)} ${String(g.files).padStart(3)} files ${kb(g.bytes).padStart(12)}`);
  console.log("\nBiggest files:");
  for (const f of r.biggest) console.log(`  ${kb(f.bytes).padStart(12)}  ${f.path}${f.bytes > BIG_FILE ? "   <- over " + kb(BIG_FILE) : ""}`);
  const images = files.filter((f) => f.kind === "image");
  console.log(`\nImages in public/: ${images.length}${images.length === 0 ? " (none: nothing to convert to WebP or AVIF; art is drawn in code)" : ""}`);
  for (const f of images) if (/\.(png|jpe?g|gif)$/i.test(f.path) && f.bytes > 50 * 1024) console.log(`  candidate for WebP: ${f.path} (${kb(f.bytes)})`);
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("Every shipped asset has a licence rule.");
