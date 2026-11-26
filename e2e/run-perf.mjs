// Cross-platform wrapper: run the perf spec alone (PERF=1, one worker), then write docs/display-test-perf.md.
//   npm run test:display:perf       local, real GPU, CPU slowed 4x
//   npm run test:display:perf:ci    the CI load-time check: CPU not slowed (the runner's software WebGL is slower
//                                   than a phone GPU already), frame time not checked, report not rewritten
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (cmd, args, env = {}) =>
  spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });

const ci = process.argv.includes("--ci");
const rest = process.argv.slice(2).filter((a) => a !== "--ci");
const pw = run("npx", ["playwright", "test", "e2e/perf.spec.ts", "--project=chromium", "--workers=1", "--reporter=line", ...rest], {
  PERF: "1",
  ...(ci ? { PERF_CPU: "1", PERF_SKIP_FRAMES: "1" } : {}),
});
if (ci) process.exit(pw.status ?? 1);
const report = run("node", ["e2e/perf-report.mjs"]);
process.exit(pw.status || report.status || 0);
