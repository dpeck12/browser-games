// Cross-platform wrapper: capture screenshots with SHOTS=1, then build the contact sheet.
// Extra args pass to Playwright, e.g. npm run test:display:shots -- --project=webkit
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (cmd, args, env = {}) =>
  spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });

const extra = process.argv.slice(2);
const hasProject = extra.some((a) => a.startsWith("--project"));
const pw = run("npx", ["playwright", "test", "e2e/shots.spec.ts", ...(hasProject ? [] : ["--project=chromium"]), "--reporter=line", ...extra], { SHOTS: "1" });
const sheet = run("node", ["e2e/contact-sheet.mjs"]);
process.exit(pw.status || sheet.status || 0);
