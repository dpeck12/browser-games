// Runs Stryker mutation testing on Merge Dock's economy code (stryker.config.json). The shim makes Stryker's
// Node version guard accept a prerelease Node. Results: test-results/mutation/merge-dock.json
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const shim = fileURLToPath(new URL("./stryker-node-shim.cjs", import.meta.url));
const r = spawnSync(process.execPath, ["node_modules/@stryker-mutator/core/bin/stryker.js", "run", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require ${JSON.stringify(shim)}`.trim() },
});
process.exit(r.status ?? 1);
