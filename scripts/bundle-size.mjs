// Bundle size and download-time estimate for every game that has portal builds, on every portal build.
// Usage: node scripts/bundle-size.mjs [--no-build] [--games a,b] [--portals itch,crazygames] [--budget-kb N] [--fail]
// The default budget comes from the 5 s load rule (docs/game-quality-framework.md): the most gzip bytes that
// the slow 4G link below can fetch in 5 s once the two round trips are paid, about 918 KB. CI runs it with --fail.
// Builds each game with `vite build --mode <portal> --outDir <tmp>` (never touches the games' own dist folders),
// then reports raw and gzip size per asset and total. Download times are PURE ARITHMETIC
// (bytes / bandwidth + round trips), NOT a measured load. No browser is used. Measured load times (a real browser,
// CPU slowed 4x, 4 Mbit/s) are in docs/display-test-perf.md.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

// Files a game fetches only after it is running (not needed to start). They count in the file list but not in the
// load budget. Keep this in step with the game's own loading code.
const DEFERRED = { "merge-dock": ["music/music.ogg"] };

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const noBuild = args.includes("--no-build");
const fail = args.includes("--fail");
const root = resolve(import.meta.dirname, "..");
const PORTALS = ["crazygames", "gamedistribution", "itch", "y8", "gamemonetize", "gamepix"];
const portals = opt("--portals", PORTALS.join(",")).split(",");
// Games that have the portal build scripts (anything without a `build:itch` script is left out).
const discovered = readdirSync(join(root, "games"), { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(root, "games", e.name, "vite.config.ts")) && existsSync(join(root, "games", e.name, "package.json")))
  .map((e) => e.name)
  .filter((g) => readFileSync(join(root, "games", g, "package.json"), "utf8").includes('"build:itch"'));
const GAMES = opt("--games", discovered.join(",")).split(",").filter(Boolean);
const outRoot = join(tmpdir(), "bg-bundle-size");

// Links: label, bits per second, round-trip seconds. The first one sets the budget.
const LINKS = [
  { label: "slow 4G (1.6 Mbps, 150 ms RTT)", bps: 1.6e6, rtt: 0.15 },
  { label: "10 Mbps (40 ms RTT)", bps: 10e6, rtt: 0.04 },
];
const LOAD_BUDGET_S = 5;
const SLOW = LINKS[0];
const budgetBytes =
  opt("--budget-kb", null) !== null ? Number(opt("--budget-kb", "0")) * 1024 : Math.floor(((LOAD_BUDGET_S - 2 * SLOW.rtt) * SLOW.bps) / 8);
// Estimate: 1 RTT for html + 1 RTT for the dependency wave (js/css/assets, parallel) + transfer of all gzip bytes.
const est = (bytes, l) => 2 * l.rtt + (bytes * 8) / l.bps;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}
const kb = (b) => (b / 1024).toFixed(1).padStart(8) + " KB";

const VITE = join(root, "node_modules", "vite", "bin", "vite.js");

// Builds one game for one portal into a temp folder. Resolves with an error text, or null.
function build(game, portal, outDir) {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [VITE, "build", "--mode", portal, "--outDir", outDir, "--emptyOutDir"],
      { cwd: join(root, "games", game), maxBuffer: 16 * 1024 * 1024 },
      (err, _out, stderr) => done(err ? String(stderr || err.message).split("\n").slice(0, 4).join(" | ") : null),
    );
  });
}

// Build everything first, four at a time: a build is mostly Rollup, so this uses the cores and keeps CI short.
const jobs = GAMES.flatMap((game) => portals.map((portal) => ({ game, portal, outDir: join(outRoot, game, portal), error: null })));
if (!noBuild) {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      job.error = await build(job.game, job.portal, job.outDir);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
}

let over = false;
const summary = [];
for (const { game, portal, outDir, error } of jobs) {
  if (error) {
    console.log(`\n${game} [${portal}] BUILD FAILED: ${error}`);
    summary.push({ game, portal, failed: true });
    over = true;
    continue;
  }
  if (!existsSync(outDir)) {
    console.log(`\n${game} [${portal}] no build at ${outDir}`);
    continue;
  }
  const files = walk(outDir)
    .map((f) => {
      const buf = readFileSync(f);
      return { name: relative(outDir, f).split(sep).join("/"), raw: buf.length, gz: gzipSync(buf, { level: 9 }).length };
    })
    .sort((a, b) => b.gz - a.gz);
  for (const f of files) f.deferred = (DEFERRED[game] ?? []).includes(f.name);
  const raw = files.filter((f) => !f.deferred).reduce((s, f) => s + f.raw, 0);
  const gz = files.filter((f) => !f.deferred).reduce((s, f) => s + f.gz, 0);
  const deferredGz = files.filter((f) => f.deferred).reduce((s, f) => s + f.gz, 0);
  const flag = gz > budgetBytes;
  if (flag) over = true;
  console.log(`\n${game} [${portal}]  total raw ${kb(raw)}  gzip ${kb(gz)}  ${flag ? "OVER BUDGET" : "ok"}${deferredGz ? `  (+ ${kb(deferredGz)} gzip loaded after start, not counted)` : ""}`);
  for (const f of files) {
    console.log(`  ${kb(f.raw)} raw ${kb(f.gz)} gz  ${f.deferred ? "[deferred] " : f.gz > budgetBytes / 2 ? "[>50% of budget] " : ""}${f.name}`);
  }
  summary.push({ game, portal, raw, gz, files: files.length, flag });
}

console.log(`\n=== Summary (gzip budget ${(budgetBytes / 1024).toFixed(0)} KB per build: the most slow 4G fetches in ${LOAD_BUDGET_S} s) ===`);
console.log("ESTIMATE ONLY: arithmetic from gzip bytes, 2 round trips + transfer; no server, TLS, parse or boot time. NOT a measured load-to-interactive.");
console.log(["game".padEnd(16), "portal".padEnd(17), "files", "raw KB".padStart(9), "gzip KB".padStart(9), ...LINKS.map((l) => l.label.split(" (")[0].padStart(10)), "budget"].join(" "));
for (const s of summary) {
  if (s.failed) {
    console.log(`${s.game.padEnd(16)} ${s.portal.padEnd(17)} BUILD FAILED`);
    continue;
  }
  console.log(
    [
      s.game.padEnd(16),
      s.portal.padEnd(17),
      String(s.files).padStart(5),
      (s.raw / 1024).toFixed(1).padStart(9),
      (s.gz / 1024).toFixed(1).padStart(9),
      ...LINKS.map((l) => (est(s.gz, l).toFixed(2) + " s").padStart(10)),
      s.flag ? "OVER" : "ok",
    ].join(" "),
  );
}
for (const l of LINKS) console.log(`  link: ${l.label}`);
const ok = summary.filter((s) => !s.failed && !s.flag).length;
console.log(`\n${ok} of ${summary.length} builds within budget${over ? " (SOME OVER OR FAILED)" : ""}.`);
if (fail && over) process.exit(1);
