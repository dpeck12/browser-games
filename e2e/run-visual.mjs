// Cross-platform wrapper: run the visual regression spec (VISUAL=1). Extra args pass to Playwright,
// e.g. npm run test:display:visual -- --update-snapshots
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// --update-snapshots is our own flag here: it sets VISUAL_UPDATE=1 for e2e/visual-compare.ts.
const args = process.argv.slice(2);
const update = args.includes("--update-snapshots");
const r = spawnSync("npx", ["playwright", "test", "e2e/visual.spec.ts", "--project=chromium", "--reporter=line", ...args.filter((a) => a !== "--update-snapshots")], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, VISUAL: "1", ...(update ? { VISUAL_UPDATE: "1" } : {}) },
});
process.exit(r.status ?? 1);
