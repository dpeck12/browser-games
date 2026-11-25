// Bundle size and download-time estimate for the five second-set games.
// Usage: node scripts/bundle-size.mjs [--no-build] [--portals itch,crazygames] [--budget-kb 1536] [--fail]
// Builds each game with `vite build --mode <portal> --outDir <tmp>` (never touches games/*/dist),
// then reports raw and gzip size per asset and total. Download times are PURE ARITHMETIC
// (bytes / bandwidth + round trips), NOT a measured load. No browser is used.
import { execSync } from "node:child_process";
import { readdirSync, statSync, readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const noBuild = args.includes("--no-build");
const fail = args.includes("--fail");
const portals = opt("--portals", "itch,crazygames").split(",");
const budgetBytes = Number(opt("--budget-kb", "1536")) * 1024;
const GAMES = ["orbit-arcade", "light-puzzle", "merge-dock", "ring-defense", "idle-colony"];
const root = resolve(import.meta.dirname, "..");
const outRoot = join(tmpdir(), "bg-bundle-size");
// Links: label, bits per second, round-trip seconds.
const LINKS = [
  { label: "slow 4G (1.6 Mbps, 150 ms RTT)", bps: 1.6e6, rtt: 0.15 },
  { label: "10 Mbps (40 ms RTT)", bps: 10e6, rtt: 0.04 },
];
// Estimate: 1 RTT for html + 1 RTT for the dependency wave (js/css/assets, parallel) + transfer of all gzip bytes.
const est = (bytes, l) => 2 * l.rtt + (bytes * 8) / l.bps;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}
const kb = (b) => (b / 1024).toFixed(1).padStart(8) + " KB";

let over = false;
const summary = [];
for (const game of GAMES) {
  for (const portal of portals) {
    const outDir = join(outRoot, game, portal);
    if (!noBuild) {
      try {
        execSync(`npx vite build --mode ${portal} --outDir "${outDir}" --emptyOutDir`,
          { cwd: join(root, "games", game), stdio: "pipe" });
      } catch (e) {
        console.log(`\n${game} [${portal}] BUILD FAILED: ${String(e.stderr || e.message).split("\n").slice(0, 4).join(" | ")}`);
        summary.push({ game, portal, failed: true });
        over = true;
        continue;
      }
    }
    if (!existsSync(outDir)) { console.log(`\n${game} [${portal}] no build at ${outDir}`); continue; }
    const files = walk(outDir).map((f) => {
      const buf = readFileSync(f);
      return { name: relative(outDir, f).split(sep).join("/"), raw: buf.length, gz: gzipSync(buf, { level: 9 }).length };
    }).sort((a, b) => b.gz - a.gz);
    const raw = files.reduce((s, f) => s + f.raw, 0);
    const gz = files.reduce((s, f) => s + f.gz, 0);
    const flag = gz > budgetBytes;
    if (flag) over = true;
    console.log(`\n${game} [${portal}]  total raw ${kb(raw)}  gzip ${kb(gz)}  ${flag ? "OVER BUDGET" : "ok"}`);
    for (const f of files) {
      console.log(`  ${kb(f.raw)} raw ${kb(f.gz)} gz  ${f.gz > budgetBytes / 2 ? "[>50% of budget] " : ""}${f.name}`);
    }
    summary.push({ game, portal, raw, gz, files: files.length, flag });
  }
}
console.log(`\n=== Summary (gzip budget ${(budgetBytes / 1024).toFixed(0)} KB per build) ===`);
console.log("ESTIMATE ONLY: arithmetic from gzip bytes, 2 round trips + transfer; no server, TLS, parse or boot time. NOT a measured load-to-interactive.");
console.log(["game".padEnd(14), "portal".padEnd(11), "files", "raw KB".padStart(9), "gzip KB".padStart(9), ...LINKS.map((l) => l.label.split(" (")[0].padStart(10)), "budget"].join(" "));
for (const s of summary) {
  if (s.failed) { console.log(`${s.game.padEnd(14)} ${s.portal.padEnd(11)} BUILD FAILED`); continue; }
  console.log([s.game.padEnd(14), s.portal.padEnd(11), String(s.files).padStart(5), (s.raw / 1024).toFixed(1).padStart(9),
    (s.gz / 1024).toFixed(1).padStart(9), ...LINKS.map((l) => (est(s.gz, l).toFixed(2) + " s").padStart(10)), s.flag ? "OVER" : "ok"].join(" "));
}
for (const l of LINKS) console.log(`  link: ${l.label}`);
if (fail && over) process.exit(1);
