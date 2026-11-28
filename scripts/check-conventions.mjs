// Repo conventions that Biome cannot express. Run: npm run lint:conventions
//  1. No Math.random in sim code (games/*/src/sim, packages/physics, packages/ai): use Rng from @bg/core.
//     Play, render, audio and analytics files may use it (seeds, cosmetic jitter).
//  2. No portal SDK globals or script URLs outside packages/portal.
//  3. No raw hex colours: delegated to scripts/design/check-source.mjs.
//  4. Every Graphics `.arc(` has a `moveTo(` on the same line or one of the two lines above it. An arc with no current
//     point is joined to the origin by a stray line (#175; see packages/core/src/arc-origin.test.ts).
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const SDK = /\b(PokiSDK|window\.GamePix|YaGames|PlaygamaBridge|gdsdk|window\.CrazyGames|CrazyGames\.SDK|sdk\.crazygames\.com|game-cdn\.poki\.com|integration\.gamepix\.com|gamemonetize\.com\/sdk)\b/;

function* walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist" || e.name === "public") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.(ts|html)$/.test(e.name)) yield p;
  }
}

const problems = [];
for (const top of ["games", "packages"]) {
  for (const file of walk(join(root, top))) {
    const rel = relative(root, file).split(sep).join("/");
    const isTest = /\.test\.ts$/.test(rel);
    const isSim = /^games\/[^/]+\/src\/sim\//.test(rel) || /^packages\/(physics|ai)\/src\//.test(rel);
    const inPortal = rel.startsWith("packages/portal/");
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      const code = /^\s*(\*|\/\*)/.test(line) ? "" : line.replace(/\/\/.*$/, "");
      if (isSim && !isTest && /Math\.random\b/.test(code)) problems.push(`${rel}:${i + 1} Math.random in sim code (use Rng from @bg/core)`);
      if (!isTest && /\.arc\(/.test(code) && !/moveTo\(/.test(`${lines[i - 2] ?? ""}${lines[i - 1] ?? ""}${line}`)) problems.push(`${rel}:${i + 1} arc( with no moveTo( to its start point just before it (stray line from the origin)`);
      if (!inPortal && !isTest && SDK.test(code)) problems.push(`${rel}:${i + 1} portal SDK reference outside @bg/portal`);
    });
  }
}

const hex = spawnSync(process.execPath, [join(root, "scripts/design/check-source.mjs")], { encoding: "utf8" });
if (hex.status !== 0) problems.push(`check-source failed:\n${hex.stdout}${hex.stderr}`);

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} convention problem(s).`);
  process.exit(1);
}
console.log("Conventions OK.");
