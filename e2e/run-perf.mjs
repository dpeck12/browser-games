// Cross-platform wrapper: run the perf spec alone (PERF=1, one worker), then write docs/display-test-perf.md.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (cmd, args, env = {}) =>
  spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });

const pw = run("npx", ["playwright", "test", "e2e/perf.spec.ts", "--project=chromium", "--workers=1", "--reporter=line", ...process.argv.slice(2)], { PERF: "1" });
const report = run("node", ["e2e/perf-report.mjs"]);
process.exit(pw.status || report.status || 0);