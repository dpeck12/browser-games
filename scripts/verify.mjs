// One local gate. Usage: npm run verify [-- --tier=0|1|2|3] [--keep-going]
//   T0 fast     typecheck, lint, conventions, Vitest on files changed since origin/main (uncommitted included)
//   T1 commit   T0 with the full Vitest suite, plus design checks (portfolio, source, design docs) and the script tests; T0 also checks asset licences
//   T2 release  T1 plus portal bundle check and the layout spec (needs Playwright browsers)
//   T3 extra    T2 plus frame-rate tests and the bundle size report
//   --committed  check a clean checkout of HEAD instead of the working tree, so other sessions' uncommitted edits cannot fail
//                your push (the pre-push hook uses this; it checks exactly what is being pushed)
// Writes test-results/summary.md (step, result, time, first error line). Run from PowerShell.
// The last tier run is also what the pre-push hook uses (tier 1 by default).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createWorktree, removeWorktree } from "./lib/clean-checkout.mjs";

// Git Bash starts Node with a lower-case drive letter (c:\...). Vitest then sees "c:\" and "C:\" as two different
// paths, loads itself twice and every suite fails with "Cannot read properties of undefined (reading 'config')".
// The pre-push hook runs under Git Bash, so children are always started from an upper-case-drive root.
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());
const args = process.argv.slice(2);
const tier = Number((args.find((a) => a.startsWith("--tier=")) ?? "--tier=1").split("=")[1]);
const keepGoing = args.includes("--keep-going");
const committed = args.includes("--committed");
if (![0, 1, 2, 3].includes(tier)) {
  console.error("--tier must be 0, 1, 2 or 3");
  process.exit(2);
}

function makeCleanCheckout() {
  return createWorktree(root, `C:/tmp/bg-verify-${process.pid}`);
}
const workRoot = committed ? makeCleanCheckout() : root;
if (committed) console.log(`(checking a clean checkout of HEAD at ${workRoot})`);
process.on("exit", () => { if (committed) removeWorktree(root, workRoot); });

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const steps = [
  { name: "typecheck", cmd: npm, args: ["run", "--silent", "typecheck"], tier: 0 },
  { name: "lint (Biome)", cmd: npm, args: ["run", "--silent", "lint"], tier: 0 },
  { name: "conventions", cmd: "node", args: ["scripts/check-conventions.mjs"], tier: 0 },
  { name: "unit tests (changed)", cmd: npx, args: ["vitest", "run", "--changed=origin/main", "--passWithNoTests"], tier: 0, onlyTier: 0 },
  { name: "unit tests (all)", cmd: npx, args: ["vitest", "run"], tier: 1 },
  { name: "design: portfolio", cmd: "node", args: ["scripts/design/check-portfolio.mjs"], tier: 1 },
  { name: "design: docs", cmd: "node", args: ["scripts/check-design-docs.mjs"], tier: 1 },
  { name: "asset licences", cmd: "node", args: ["scripts/assets.mjs"], tier: 0 },
  { name: "script tests", cmd: "node", args: ["--test", "scripts/*.test.mjs", "scripts/portal-checks/*.test.mjs"], tier: 1 },
  { name: "portal bundles", cmd: "node", args: ["scripts/check-portal-bundles.mjs"], tier: 2 },
  { name: "layout specs", cmd: npx, args: ["playwright", "test", "--project=chromium", "e2e/layout.spec.ts"], tier: 2 },
  { name: "frame rates", cmd: npm, args: ["run", "--silent", "test:frame-rates"], tier: 3 },
  { name: "bundle size", cmd: npm, args: ["run", "--silent", "perf:bundle"], tier: 3 },
].filter((s) => s.tier <= tier && (s.onlyTier === undefined || s.onlyTier === tier));

function run(step) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let out = "";
    const p = spawn(step.cmd, step.args, { cwd: workRoot, shell: process.platform === "win32", env: { ...process.env, FORCE_COLOR: "0", TEST_TIMEOUT_SCALE: process.env.TEST_TIMEOUT_SCALE ?? "3", PWD: workRoot, INIT_CWD: workRoot } });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve({ ...step, code, out, secs: (Date.now() - t0) / 1000 }));
  });
}

/** First line that looks like a failure, so the summary says what broke without a scroll. */
function firstError(out) {
  const lines = out.split("\n").map((l) => l.trim());
  return lines.find((l) => /(FAIL|error TS|Error:|×|✗|problem|not found|failed)/i.test(l)) ?? lines.filter(Boolean).at(-1) ?? "";
}

const results = [];
for (const step of steps) {
  process.stdout.write(`> ${step.name} ... `);
  const r = await run(step);
  results.push(r);
  console.log(`${r.code === 0 ? "ok" : "FAILED"} (${r.secs.toFixed(1)}s)`);
  if (r.code !== 0) {
    console.log(r.out.split("\n").slice(-40).join("\n"));
    if (!keepGoing) break;
  }
}

const failed = results.filter((r) => r.code !== 0);
let md = `# verify, tier ${tier}${committed ? " (clean checkout of HEAD)" : ""}: ${failed.length ? "FAILED" : "passed"}\n\n| Step | Result | Time | First error |\n|---|---|---:|---|\n`;
for (const r of results) md += `| ${r.name} | ${r.code === 0 ? "ok" : "FAILED"} | ${r.secs.toFixed(1)}s | ${r.code === 0 ? "" : firstError(r.out).replaceAll("|", "\\|")} |\n`;
if (results.length < steps.length) md += `\nStopped at the first failure; ${steps.length - results.length} step(s) not run (use --keep-going).\n`;
mkdirSync(`${root}test-results`, { recursive: true });
writeFileSync(`${root}test-results/summary.md`, md);
console.log(`\n${md}`);
process.exit(failed.length ? 1 : 0);
