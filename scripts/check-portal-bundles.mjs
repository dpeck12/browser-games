// Fails if any portal build contains the display-test hook (window.__bg, packages/core/src/test-hook.ts).
// Builds every game once per .env.<portal> file into a temp folder and searches the JavaScript.
// Usage: node scripts/check-portal-bundles.mjs [game ...]   (default: every game)
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const gamesDir = join(root, "games");
/** Strings that exist only in the hook. */
const MARKERS = ["sceneSerial", "screenFontSize"];

const only = process.argv.slice(2);
const games = readdirSync(gamesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(gamesDir, d.name, "vite.config.ts")))
  .map((d) => d.name)
  .filter((g) => only.length === 0 || only.includes(g));

const tmp = mkdtempSync(join(tmpdir(), "bg-portal-check-"));
const problems = [];
let builds = 0;

function jsFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...jsFiles(p));
    else if (/\.(m?js)$/.test(e.name)) out.push(p);
  }
  return out;
}

try {
  for (const game of games) {
    const dir = join(gamesDir, game);
    const modes = readdirSync(dir)
      .filter((f) => /^\.env\.[a-z0-9]+$/.test(f))
      .map((f) => f.slice(".env.".length));
    for (const mode of modes) {
      const outDir = join(tmp, `${game}-${mode}`);
      const r = spawnSync("npx", ["vite", "build", "--mode", mode, "--outDir", outDir, "--emptyOutDir", "--logLevel", "error"], {
        cwd: dir,
        shell: process.platform === "win32",
        encoding: "utf8",
      });
      builds++;
      if (r.status !== 0) {
        problems.push(`${game} (${mode}): build failed\n${(r.stderr || r.stdout || "").slice(0, 400)}`);
        continue;
      }
      for (const file of jsFiles(outDir)) {
        const text = readFileSync(file, "utf8");
        const hit = MARKERS.find((m) => text.includes(m));
        if (hit) {
          problems.push(`${game} (${mode}): portal build contains test-hook code ("${hit}") in ${file.slice(outDir.length + 1)}`);
          break;
        }
      }
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`Portal bundle check failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`Portal bundle check passed: ${builds} portal builds across ${games.length} games contain no test-hook code.`);
